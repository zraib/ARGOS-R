// ============================================================================
// IRIS — cas d'usage des salles vocales
//
// Les participants vivent EN MÉMOIRE, et c'est voulu : une participation est
// une liaison ouverte entre des navigateurs, pas un document. Un redémarrage
// de l'API coupe de toute façon les liaisons temps réel ; garder une liste de
// participants qui ne sont plus reliés à rien la ferait mentir.
// ============================================================================

import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import {
  VOICE_LIMITS,
  assertJoinable,
  assertSignalRoute,
  joinRoom,
  leaveEverywhere,
  leaveRoom,
  pruneRooms,
  readSession,
  readSignal,
  setMuted,
  type IceServer,
  type VoiceAccess,
  type VoiceParticipant,
  type VoiceRooms,
} from "@/modules/voice/domain/room";
import {
  VOICE_CHANNELS,
  VOICE_CLOCK,
  VOICE_CONFIG,
  VOICE_DIRECTORY,
  VOICE_EVENTS,
  VOICE_PRESENCE,
  type VoiceChannels,
  type VoiceClock,
  type VoiceConfig,
  type VoiceDirectory,
  type VoiceEvents,
  type VoicePresence,
} from "@/modules/voice/ports/voice.ports";

/** Le compte qui agit, et ce que chaque canal lui ouvre. */
export interface VoiceViewer {
  username: string;
  access(channelId: string): VoiceAccess | undefined;
}

/** Une salle et ses participants. */
export interface VoiceRoomView {
  channelId: string;
  participants: VoiceParticipant[];
}

/** Ce que `GET /comms/voice` sert : les salles où l'on parle en ce moment et qui y est, et de quoi s'y relier. */
export interface VoiceBoardView {
  rooms: VoiceRoomView[];
  /** Serveurs d'aide à la traversée du réseau (STUN/TURN) ; vide sur un réseau local. */
  iceServers: IceServer[];
  maxPerRoom: number;
}

/** Ce que rend l'entrée dans une salle : les présents (soi compris) et de quoi se relier à eux. */
export interface VoiceJoined extends VoiceRoomView {
  /** La session retenue, celle à laquelle les messages de mise en relation seront adressés. */
  session: string;
  iceServers: IceServer[];
  maxPerRoom: number;
}

/** Un message de mise en relation, tel que le poste l'envoie. */
export interface VoiceSignalInput {
  session: unknown;
  to: { matricule?: unknown; session?: unknown };
  description?: unknown;
  candidate?: unknown;
}

@Injectable()
export class VoiceService implements OnModuleDestroy {
  private rooms: VoiceRooms = {};

  /**
   * L'onglet qui tient la place de chaque participant (clé : matricule en
   * minuscules ; un compte n'a qu'une place). Gardé à part : la liste servie
   * aux autres n'a pas à le montrer.
   */
  private readonly holders = new Map<string, { session: string; tab: string }>();

  /** Participants dont l'onglet a perdu sa liaison, en sursis avant de quitter leur salle. */
  private readonly graces = new Map<string, () => void>();

  constructor(
    @Inject(VOICE_CHANNELS) private readonly channels: VoiceChannels,
    @Inject(VOICE_DIRECTORY) private readonly directory: VoiceDirectory,
    @Inject(VOICE_EVENTS) private readonly events: VoiceEvents,
    @Inject(VOICE_PRESENCE) private readonly presence: VoicePresence,
    @Inject(VOICE_CLOCK) private readonly clock: VoiceClock,
    @Inject(VOICE_CONFIG) private readonly config: VoiceConfig,
  ) {
    this.presence.onTabClosed((tab) => {
      for (const [key, holder] of this.holders) if (holder.tab === tab) this.armGrace(key, holder.session);
    });
  }

  /** Les salles occupées des canaux que ce compte lit. */
  board(viewer: VoiceViewer): VoiceBoardView {
    this.prune();
    return {
      rooms: Object.keys(this.rooms).filter((channelId) => viewer.access(channelId)).map((channelId) => this.view(channelId)),
      iceServers: this.config.iceServers,
      maxPerRoom: this.config.maxPerRoom,
    };
  }

  /**
   * Entrer dans une salle. Le compte quitte toute autre participation (autre
   * salle, autre onglet). Canal inconnu 404, lu sans y participer 403, salle pleine ou canal fermé 409.
   * `tab` nomme l'onglet dont la liaison temps réel tient la place.
   */
  join(viewer: VoiceViewer, channelId: string, rawSession: unknown, rawTab: unknown): VoiceJoined {
    const session = readSession(rawSession);
    const tab = readSession(rawTab);
    this.prune();
    assertJoinable(viewer.access(channelId));
    const { name, initials } = this.directory.identityOf(viewer.username);
    const { rooms, changed } = joinRoom(
      this.rooms,
      channelId,
      { matricule: viewer.username, name, initials, session },
      this.clock.now().toISOString(),
      this.config.maxPerRoom,
    );
    this.commit(rooms, changed);
    const key = viewer.username.toLowerCase();
    // La nouvelle place remplace l'ancienne : un sursis en cours la visait.
    this.cancelGrace(key);
    this.holders.set(key, { session, tab });
    // Entré sans liaison temps réel ouverte : il ne recevrait aucun message de
    // mise en relation. S'il ne l'ouvre pas dans le délai, il sort.
    if (!this.presence.isTabOpen(tab)) this.armGrace(key, session);
    return { ...this.view(channelId), session, iceServers: this.config.iceServers, maxPerRoom: this.config.maxPerRoom };
  }

  /** Sortir d'une salle. Sans effet pour une session qui n'y est plus (remplacée par un autre onglet). */
  leave(viewer: Pick<VoiceViewer, "username">, channelId: string, rawSession: unknown): VoiceRoomView {
    const session = readSession(rawSession);
    const { rooms, changed } = leaveRoom(this.rooms, channelId, viewer.username, session);
    this.commit(rooms, changed ? [channelId] : []);
    const key = viewer.username.toLowerCase();
    if (this.holders.get(key)?.session === session) {
      this.holders.delete(key);
      this.cancelGrace(key);
    }
    return this.view(channelId);
  }

  /** Dire aux autres qu'on a coupé ou rouvert son micro. */
  mute(viewer: Pick<VoiceViewer, "username">, channelId: string, rawSession: unknown, muted: boolean): VoiceRoomView {
    const session = readSession(rawSession);
    const { rooms, changed } = setMuted(this.rooms, channelId, viewer.username, session, muted);
    this.commit(rooms, changed ? [channelId] : []);
    return this.view(channelId);
  }

  /**
   * Relayer un message de mise en relation à un autre participant de la même
   * salle, et à lui seul. Le serveur n'en lit que la forme.
   */
  signal(viewer: Pick<VoiceViewer, "username">, channelId: string, input: VoiceSignalInput): void {
    const session = readSession(input.session);
    const toSession = readSession(input.to?.session);
    const toMatricule = typeof input.to?.matricule === "string" ? input.to.matricule : "";
    const payload = readSignal({ description: input.description, candidate: input.candidate });
    const { from, to } = assertSignalRoute(this.rooms, channelId, { matricule: viewer.username, session }, { matricule: toMatricule, session: toSession });
    this.events.signal(to.matricule, {
      channelId,
      from: { matricule: from.matricule, session: from.session, name: from.name },
      toSession: to.session,
      ...payload,
    });
  }

  /**
   * Sursis d'un participant dont l'onglet a perdu sa liaison : une coupure
   * brève (réseau de campagne, mise en veille d'un instant) ne le fait pas
   * sortir ; passé le délai sans que CET onglet se relie, il quitte sa salle.
   * Un onglet fermé ou planté ne laisse donc pas de fantôme, même si le même
   * compte reste ouvert ailleurs.
   */
  private armGrace(key: string, session: string): void {
    if (this.graces.has(key)) return;
    const cancel = this.clock.after(VOICE_LIMITS.graceMs, () => {
      this.graces.delete(key);
      const holder = this.holders.get(key);
      // Sorti entre-temps, ou rentré depuis un autre onglet : rien à faire.
      if (!holder || holder.session !== session) return;
      if (this.presence.isTabOpen(holder.tab)) return;
      this.holders.delete(key);
      const { rooms, changed } = leaveEverywhere(this.rooms, key);
      this.commit(rooms, changed);
    });
    this.graces.set(key, cancel);
  }

  private cancelGrace(key: string): void {
    this.graces.get(key)?.();
    this.graces.delete(key);
  }

  /** Fait sortir ceux dont le canal a disparu ou s'est fermé, et ceux qu'on a retirés d'un canal privé. */
  private prune(): void {
    const { rooms, changed } = pruneRooms(this.rooms, (id, matricule) => this.channels.keeps(id, matricule));
    this.commit(rooms, changed);
  }

  private commit(rooms: VoiceRooms, changed: readonly string[]): void {
    this.rooms = rooms;
    for (const id of changed) this.events.roomChanged(id, this.rooms[id] ?? []);
  }

  private view(channelId: string): VoiceRoomView {
    return { channelId, participants: [...(this.rooms[channelId] ?? [])] };
  }

  onModuleDestroy(): void {
    for (const cancel of this.graces.values()) cancel();
    this.graces.clear();
  }
}
