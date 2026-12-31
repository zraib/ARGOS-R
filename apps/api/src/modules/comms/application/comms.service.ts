// ============================================================================
// IRIS — cas d'usage du centre de communication (ADR 0052)
//
// Une seule question décide de tout : « à quel titre ce compte est-il dans ce
// canal ? ». La liste, le fil, l'envoi, la salle vocale, la pièce jointe et ce
// que le temps réel pousse y répondent par le même chemin (`access`). Un canal
// que le compte ne voit pas est introuvable, pas interdit.
// ============================================================================

import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  admits,
  dutyBasis,
  incidentOfChannel,
  operationChannels,
  standingNetworks,
  type Audience,
  type Basis,
  type ChannelKey,
  type ChannelKind,
  type DutyChannel,
  type Operation,
  type Seat,
} from "@/modules/comms/domain/channels";
import {
  answerInvitation,
  append,
  close,
  createPrivate,
  dropIncident,
  erase,
  findMessage,
  invite,
  leave,
  mark,
  openDirect,
  readText,
  remove,
  rename,
  requirePrivate,
  same,
  unreadOf,
  type ChannelEventType,
  type CommsState,
  type DirectChannel,
  type Message,
  type MessageAttachment,
  type PrivateChannel,
} from "@/modules/comms/domain/conversations";
import { acknowledge, flashTo, pendingFlashes, readFlash } from "@/modules/comms/domain/flash";
import type { Role } from "@/shared/permissions";
import { CommsForbiddenError, CommsInputError, CommsNotFoundError, CommsStateError } from "@/modules/comms/domain/errors";
import {
  COMMS_ATTACHMENTS,
  COMMS_CLOCK,
  COMMS_DIRECTORY,
  COMMS_EVENTS,
  COMMS_OPERATIONS,
  COMMS_STORE,
  type CommsAttachments,
  type CommsClock,
  type CommsDirectory,
  type CommsEvents,
  type CommsOperations,
  type CommsStore,
  type Person,
} from "@/modules/comms/ports/comms.ports";

/** Combien de messages un fil rend à la fois. */
const PAGE = 60;
const SEARCH_MAX = 40;

/** Un message tel qu'un compte le lit. */
export interface MessageView {
  id: number;
  at: string;
  author?: string;
  who: string;
  initials: string;
  txt: string;
  attachment?: MessageAttachment;
  sharedFrom?: string;
  event?: ChannelEventType;
  /** Message Flash : combien ont accusé, parmi ceux que ce compte peut nommer. Le détail a sa route. */
  flash?: FlashCount;
  /** Supprimé par son auteur. Le texte n'est rendu qu'au superadministrateur. */
  deletedAt?: string;
}

export interface FlashCount {
  acked: number;
  total: number;
  /** Ce compte doit encore l'accuser. */
  mine?: true;
}

/** Un message Flash qui attend l'accusé de ce compte. */
export interface FlashAlert {
  channel: ChannelView;
  message: MessageView;
  /** La fonction de l'auteur, si ce compte peut le joindre. */
  from?: Person;
}

/** Un destinataire d'un message Flash. `at` absent : on l'attend encore. */
export interface FlashRecipient extends Person {
  at?: string;
}

/** Le dernier message d'un canal, pour la liste. */
export interface LastMessage {
  id: number;
  at: string;
  author?: string;
  who: string;
  txt: string;
  attachment: boolean;
  deleted: boolean;
  event?: ChannelEventType;
  flash?: true;
}

export interface ChannelView {
  id: string;
  kind: ChannelKind;
  /** Ce qui nomme un canal de conduite. */
  key?: ChannelKey;
  /** Le nom donné à un canal privé. */
  name?: string;
  /** L'autre personne, dans une conversation directe. */
  person?: Person;
  audience: Audience;
  region?: string;
  incidentId?: string;
  incidentTitle?: string;
  zone?: string;
  /** Canal d'un PC ou d'une liaison : les fonctions qui s'y retrouvent. */
  roles?: Role[];
  /** Ceux qui tiennent ces fonctions, tels que ce compte les voit : le plan des transmissions les montre. */
  holders?: Person[];
  /** Qui tient un canal privé. */
  owner?: string;
  basis: Basis;
  /** Fermé : l'opération est close, le PC FAR terminé, ou le canal privé fermé. */
  closed: boolean;
  canWrite: boolean;
  /** Peut porter un message de ce canal dans le canal commun de l'incident. */
  canShare: boolean;
  unread: number;
  readUpTo: number;
  last?: LastMessage;
}

export interface InvitationView {
  channelId: string;
  name: string;
  audience: Audience;
  by: Person;
  at: string;
  members: number;
}

/** Ce que `GET /comms` sert : les canaux où ce compte entre, et les invitations qui l'attendent. */
export interface CommsView {
  channels: ChannelView[];
  invitations: InvitationView[];
  /** Les messages Flash à accuser, du plus ancien au plus récent. */
  flashes: FlashAlert[];
}

export interface ChannelMember extends Person {
  basis: "member" | "invited";
}

/** Un canal ouvert : ses messages, ceux qui y sont, et jusqu'où ils ont lu. */
export interface ChannelThread {
  channel: ChannelView;
  /** Du plus ancien au plus récent. */
  messages: MessageView[];
  /** D'autres messages précèdent. */
  more: boolean;
  members: ChannelMember[];
  /** Matricule → dernier message lu. */
  read: Record<string, number>;
  /** Conversation directe : matricule → dernier message arrivé sur son poste. */
  delivered: Record<string, number>;
}

export interface MessageHit {
  channel: ChannelView;
  message: MessageView;
}

export interface SignalApplied {
  applied: boolean;
}

/** Ce qu'une salle vocale demande d'un canal. */
export interface CallAccess {
  canSpeak: boolean;
  closed: boolean;
}

/** Un canal trouvé, et le titre auquel le compte y est. */
type Found =
  | { type: "duty"; duty: DutyChannel; basis: Basis }
  | { type: "private"; channel: PrivateChannel; basis: Basis }
  | { type: "direct"; channel: DirectChannel; basis: Basis };

@Injectable()
export class CommsService {
  private state: CommsState;

  constructor(
    @Inject(COMMS_STORE) private readonly store: CommsStore,
    @Inject(COMMS_DIRECTORY) private readonly directory: CommsDirectory,
    @Inject(COMMS_OPERATIONS) private readonly operations: CommsOperations,
    @Inject(COMMS_ATTACHMENTS) private readonly attachments: CommsAttachments,
    @Inject(COMMS_EVENTS) private readonly events: CommsEvents,
    @Inject(COMMS_CLOCK) private readonly clock: CommsClock,
  ) {
    this.state = store.load();
  }

  // --- lire -------------------------------------------------------------------

  view(me: Seat): CommsView {
    const operations = this.operations.list();
    const titles = new Map(operations.map((o) => [o.id, o]));
    const found: Found[] = [
      ...this.duties(operations).flatMap((duty) => {
        const basis = dutyBasis(duty, me);
        return basis ? [{ type: "duty" as const, duty, basis }] : [];
      }),
      ...this.state.privates.flatMap((channel) => this.privateAccess(channel, me) ?? []),
      ...this.state.directs.flatMap((channel) => this.directAccess(channel, me) ?? []),
    ];
    return {
      // Un canal vide n'apprend rien à qui ne fait que le lire : au titre du commandement, du contrôle, ou d'une opération close.
      channels: found.filter((f) => (f.basis === "member" && !this.isClosed(f)) || this.messagesOf(this.idOf(f)).length > 0).map((f) => this.shown(f, me, titles)),
      invitations: this.state.privates.flatMap((c) => {
        const mine = c.invited.find((i) => same(i.matricule, me.username));
        return mine ? [{ channelId: c.id, name: c.name, audience: c.audience, by: this.person(mine.by), at: mine.at, members: c.members.length }] : [];
      }),
      flashes: this.flashesOf(me, operations),
    };
  }

  /** Le fil d'un canal : ses derniers messages, ou ceux qui précèdent `before`. */
  thread(me: Seat, channelId: string, before?: number): ChannelThread {
    const f = this.access(me, channelId);
    const all = this.messagesOf(channelId).filter((m) => before === undefined || m.id < before);
    const messages = all.slice(-PAGE).map((m) => this.read(m, me, f));
    const members = this.members(f, me);
    const known = new Set(members.map((m) => m.matricule.toLowerCase()));
    const marks = (source: CommsState["read"]) =>
      Object.fromEntries(Object.entries(source).flatMap(([who, by]) => (by[channelId] !== undefined && known.has(who) ? [[who, by[channelId]]] : [])));
    return {
      channel: this.shown(f, me), messages, more: all.length > messages.length, members,
      read: marks(this.state.read), delivered: f.type === "direct" ? marks(this.state.delivered) : {},
    };
  }

  /** Cherche un texte dans tous les canaux que ce compte lit, du plus récent au plus ancien. */
  search(me: Seat, raw: string): MessageHit[] {
    const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const q = fold(raw.trim());
    if (q.length < 2) return [];
    const operations = this.operations.list();
    const hits: { channelId: string; message: Message }[] = [];
    for (const [channelId, list] of Object.entries(this.state.messages)) {
      const found = list.filter((m) => !m.event && (!m.deletedAt || me.role === "superadmin") && fold(`${m.txt} ${m.attachment?.name ?? ""} ${m.who}`).includes(q));
      if (found.length > 0 && this.find(me, channelId, operations)) hits.push(...found.map((message) => ({ channelId, message })));
    }
    return hits
      .sort((a, b) => b.message.id - a.message.id)
      .slice(0, SEARCH_MAX)
      .flatMap(({ channelId, message }) => {
        const f = this.find(me, channelId, operations);
        return f ? [{ channel: this.shown(f, me), message: this.read(message, me, f) }] : [];
      });
  }

  // --- écrire -----------------------------------------------------------------

  post(me: Seat, channelId: string, input: { txt: unknown; attachmentId?: string }): MessageView {
    const f = this.access(me, channelId);
    this.assertWrites(f);
    const attachment = input.attachmentId ? this.attachmentOf(me, input.attachmentId) : undefined;
    const txt = readText(input.txt, !!attachment);
    return this.read(this.publish(channelId, { ...this.signed(me.username), txt, ...(attachment ? { attachment } : {}) }, me), me, f);
  }

  // --- message Flash ----------------------------------------------------------------

  /** Un message que chacun, dans le canal, doit accuser. */
  flash(me: Seat, channelId: string, raw: unknown): MessageView {
    const f = this.access(me, channelId);
    this.assertWrites(f);
    const txt = readFlash(raw);
    const flash = flashTo(this.recipientsOf(f), me.username);
    const message = this.publish(channelId, { ...this.signed(me.username), txt, flash }, me);
    this.events.flash(flash.to, channelId, message.id);
    return this.read(message, me, f);
  }

  /** Accuser réception : le Flash ne m'attend plus, et ceux qui lisent le canal voient mon accusé. */
  acknowledge(me: Seat, channelId: string, messageId: number): CommsView {
    this.assertWrites(this.access(me, channelId));
    const before = this.state;
    this.commit(acknowledge(this.state, channelId, messageId, me.username, this.now()));
    if (this.state !== before) {
      const message = findMessage(this.state, channelId, messageId);
      for (const { seat, f } of this.readingSeats(channelId)) {
        if (this.names(seat, f, me.username)) this.events.acked([seat.username], channelId, messageId, me.username, this.flashCount(message, seat, f)?.acked ?? 0);
      }
      // Ses autres onglets lèvent l'alerte.
      this.events.flash([me.username], channelId, messageId);
    }
    return this.view(me);
  }

  /** Qui a accusé un Flash, et qui manque : ceux que ce compte peut nommer. */
  recipients(me: Seat, channelId: string, messageId: number): FlashRecipient[] {
    const f = this.access(me, channelId);
    const { flash } = findMessage(this.state, channelId, messageId);
    if (!flash) throw new CommsNotFoundError("Ce message n'est pas un Flash.");
    return flash.to.filter((who) => this.names(me, f, who)).map((who) => {
      const at = flash.acks[who.toLowerCase()];
      return { ...this.person(who), ...(at ? { at } : {}) };
    });
  }

  private flashesOf(me: Seat, operations: Operation[]): FlashAlert[] {
    return pendingFlashes(this.state, me.username).flatMap(({ channelId, message }) => {
      // Relevé de sa fonction depuis l'envoi, ou canal fermé : le Flash ne le concerne plus.
      const f = this.find(me, channelId, operations);
      if (!f || this.isClosed(f)) return [];
      const from = message.author ? this.directory.reachable(me, message.author) : undefined;
      return [{ channel: this.shown(f, me), message: this.read(message, me, f), ...(from ? { from } : {}) }];
    });
  }

  /**
   * Ce compte peut-il nommer celui-là dans ce canal ? Qui tient un moyen
   * militaire se tait avec lui pour un civil, sauf là où il est entré de lui-même.
   */
  private names(me: Seat, f: Found, matricule: string): boolean {
    return me.side !== "civil" || f.type !== "duty" || same(matricule, me.username) || !this.directory.personOf(matricule) || !!this.directory.reachable(me, matricule);
  }

  private flashCount({ flash, deletedAt }: Message, me: Seat, f: Found): FlashCount | undefined {
    if (!flash) return undefined;
    const to = flash.to.filter((who) => this.names(me, f, who));
    const acked = (who: string) => !!flash.acks[who.toLowerCase()];
    const mine = !deletedAt && !this.isClosed(f) && to.some((who) => same(who, me.username) && !acked(who));
    return { acked: to.filter(acked).length, total: to.length, ...(mine ? { mine } : {}) };
  }

  /** Porte un message d'un canal militaire dans le canal commun de l'incident : c'est le partage que la réponse 76 demande. */
  share(me: Seat, channelId: string, messageId: number): MessageView {
    const f = this.access(me, channelId);
    if (f.type !== "duty" || !this.shares(f, me)) throw new CommsForbiddenError("Le PC FAR et le COIA partagent un message avec les collaborateurs civils ; l'auteur aussi, pour le sien.");
    const m = findMessage(this.state, channelId, messageId);
    if (m.deletedAt || m.event) throw new CommsStateError("Ce message ne se partage pas.");
    if (!this.sharesAll(me) && !(m.author && same(m.author, me.username))) throw new CommsForbiddenError("On ne partage que ses propres messages.");
    const common = this.access(me, `i-${f.duty.incidentId!.toLowerCase()}-commun`);
    this.assertWrites(common);
    const shared = this.publish(this.idOf(common), {
      ...this.signed(me.username), txt: m.txt, sharedFrom: m.who, ...(m.attachment ? { attachment: m.attachment } : {}),
    }, me);
    return this.read(shared, me, common);
  }

  erase(me: Seat, channelId: string, messageId: number): MessageView {
    const f = this.access(me, channelId);
    const at = this.now();
    this.commit(erase(this.state, channelId, messageId, me.username, at));
    this.events.erased(this.readers(channelId), channelId, messageId, at);
    const gone = findMessage(this.state, channelId, messageId);
    if (gone.flash) this.events.flash(gone.flash.to, channelId, messageId);
    return this.read(gone, me, f);
  }

  /** Une ligne écrite par IRIS dans les canaux d'une opération : au canal militaire, ou au commun si elle ne dit rien des militaires. */
  report(incidentId: string, txt: string, audience: "military" | "joint"): void {
    const channelId = `i-${incidentId.toLowerCase()}-${audience === "joint" ? "commun" : "militaire"}`;
    this.publish(channelId, { who: "IRIS", initials: "IR", txt });
  }

  // --- accusés et frappe --------------------------------------------------------

  receipt(me: Seat, channelId: string, state: "delivered" | "read", upToId: number): SignalApplied {
    const f = this.access(me, channelId);
    const last = this.messagesOf(channelId).at(-1)?.id ?? 0;
    const upTo = Math.min(upToId, last);
    // Un superadministrateur lit sans que les autres le voient comme un des leurs.
    if (f.basis === "observer") return { applied: false };
    const read = state === "read" ? mark(this.state.read, me.username, channelId, upTo) : this.state.read;
    // Lire, c'est avoir reçu. Hors conversation directe, « remis » n'a pas de sens net.
    const delivered = f.type === "direct" ? mark(this.state.delivered, me.username, channelId, upTo) : this.state.delivered;
    if (read === this.state.read && delivered === this.state.delivered) return { applied: false };
    this.commit({ ...this.state, read, delivered });
    if (f.type !== "duty") this.events.receipt(this.others(f, me), channelId, me.username, state, upTo);
    return { applied: true };
  }

  typing(me: Seat, channelId: string): SignalApplied {
    const f = this.access(me, channelId);
    if (f.type === "duty" || f.basis !== "member") return { applied: false };
    this.events.typing(this.others(f, me), channelId, me.username, this.directory.signatureOf(me.username));
    return { applied: true };
  }

  // --- conversations directes et canaux privés ------------------------------------

  openDirect(me: Seat, matricule: string): ChannelView {
    const other = this.directory.reachable(me, matricule);
    if (!other) throw new CommsNotFoundError(`Compte introuvable : ${matricule}`);
    const { state, direct, created } = openDirect(this.state, me.username, other.matricule, this.now());
    if (created) {
      this.commit(state);
      this.events.channels(direct.pair, direct.id);
    }
    return this.shown({ type: "direct", channel: direct, basis: "member" }, me);
  }

  createPrivate(me: Seat, input: { name: string; joint: boolean; invite: readonly string[] }): ChannelView {
    const audience: Audience = input.joint ? "joint" : me.side;
    const invited = this.invitees(me, audience, input.invite);
    const { state, channel } = createPrivate(this.state, { id: `p-${randomUUID()}`, name: input.name, owner: me.username, audience, invite: invited, at: this.now() });
    this.commit(state);
    this.note(channel.id, "created", me.username);
    this.tellInvited(channel, invited, me);
    this.events.channels([me.username], channel.id);
    return this.shown({ type: "private", channel, basis: "member" }, me);
  }

  invite(me: Seat, id: string, matricules: readonly string[]): ChannelView {
    const c = this.privateOf(me, id);
    const { state, channel, invited } = invite(this.state, id, me.username, this.invitees(me, c.audience, matricules), this.now());
    this.commit(state);
    this.tellInvited(channel, invited, me);
    this.events.channels(channel.members, id);
    return this.shown({ type: "private", channel, basis: "member" }, me);
  }

  /** L'invité répond ; celui qui accepte reçoit le canal, celui qui décline n'en garde rien. */
  answer(me: Seat, id: string, accept: boolean): CommsView {
    const { state, channel } = answerInvitation(this.state, id, me.username, accept);
    this.commit(state);
    if (accept) this.note(id, "joined", me.username);
    this.events.channels([...channel.members, me.username], id);
    return this.view(me);
  }

  leave(me: Seat, id: string): CommsView {
    const { state, handedTo } = leave(this.state, id, me.username, this.now());
    // La ligne est écrite tant que le partant est membre : il la lit aussi.
    this.note(id, "left", me.username);
    this.commit({ ...state, messages: this.state.messages, lastId: this.state.lastId });
    if (handedTo) this.note(id, "handed", handedTo);
    this.events.channels([...requirePrivate(this.state, id).members, me.username], id);
    return this.view(me);
  }

  remove(me: Seat, id: string, matricule: string): ChannelView {
    this.privateOf(me, id);
    const { state, channel, wasMember } = remove(this.state, id, me.username, matricule);
    this.commit(state);
    if (wasMember) this.note(id, "removed", matricule);
    this.events.channels([...channel.members, matricule], id);
    return this.shown({ type: "private", channel, basis: "member" }, me);
  }

  rename(me: Seat, id: string, name: string): ChannelView {
    this.privateOf(me, id);
    const { state, channel } = rename(this.state, id, me.username, name);
    this.commit(state);
    this.note(id, "renamed", me.username, channel.name);
    this.events.channels([...channel.members, ...channel.invited.map((i) => i.matricule)], id);
    return this.shown({ type: "private", channel, basis: "member" }, me);
  }

  close(me: Seat, id: string): ChannelView {
    const before = this.privateOf(me, id);
    const { state, channel } = close(this.state, id, me.username, this.now());
    this.commit(state);
    this.note(id, "closed", me.username);
    this.events.channels([...channel.members, ...before.invited.map((i) => i.matricule)], id);
    return this.shown({ type: "private", channel, basis: "member" }, me);
  }

  // --- pour les autres modules ------------------------------------------------------

  /** Ce compte peut-il parler dans la salle vocale de ce canal ? `undefined` : le canal n'existe pas pour lui. */
  callAccess(me: Seat, channelId: string): CallAccess | undefined {
    const f = this.find(me, channelId);
    return f && { canSpeak: f.basis !== "observer", closed: this.isClosed(f) };
  }

  /** Ce compte garde-t-il sa place dans la salle vocale de ce canal ? Non s'il est fermé, ou s'il en a été retiré. */
  keeps(channelId: string, matricule: string): boolean {
    const priv = this.state.privates.find((p) => p.id === channelId);
    if (priv) return !priv.closedAt && priv.members.some((m) => same(m, matricule));
    if (this.state.directs.some((d) => d.id === channelId)) return true;
    const duty = this.duty(channelId, this.operations.list());
    return !!duty && !duty.closed;
  }

  /** Les comptes connectés qui lisent ce canal : à eux seuls part ce qui s'y passe. */
  readers(channelId: string): string[] {
    return this.readingSeats(channelId).map(({ seat }) => seat.username);
  }

  private readingSeats(channelId: string): { seat: Seat; f: Found }[] {
    const operations = this.operations.list();
    return this.directory.online().flatMap((seat) => {
      const f = this.find(seat, channelId, operations);
      return f ? [{ seat, f }] : [];
    });
  }

  /** Ce compte peut-il ouvrir ce fichier ? Celui qui l'a versé, et ceux qui lisent un canal où il est joint. */
  opensAttachment(me: Seat, attachmentId: string): boolean {
    const att = this.attachments.find(attachmentId);
    if (!att) return false;
    if (same(att.by, me.username)) return true;
    const operations = this.operations.list();
    return Object.entries(this.state.messages).some(
      ([channelId, list]) =>
        list.some((m) => m.attachment?.id === attachmentId && (!m.deletedAt || me.role === "superadmin")) && !!this.find(me, channelId, operations),
    );
  }

  forgetIncident(incidentId: string): void {
    this.commit(dropIncident(this.state, incidentId));
  }

  // --- qui est où ---------------------------------------------------------------------

  private duties(operations: readonly Operation[]): DutyChannel[] {
    return [...this.networks(), ...operations.flatMap(operationChannels)];
  }

  private networks(): DutyChannel[] {
    return standingNetworks([...new Set(this.directory.seats().flatMap((s) => (s.region ? [s.region] : [])))].sort((a, b) => a.localeCompare(b, "fr")));
  }

  private duty(channelId: string, operations: readonly Operation[]): DutyChannel | undefined {
    const incidentId = incidentOfChannel(channelId);
    const among = incidentId ? operations.filter((o) => o.id === incidentId).flatMap(operationChannels) : this.networks();
    return among.find((d) => d.id === channelId);
  }

  private access(me: Seat, channelId: string): Found {
    const f = this.find(me, channelId);
    if (!f) throw new CommsNotFoundError("Canal introuvable.");
    return f;
  }

  private find(me: Seat, channelId: string, operations = this.operations.list()): Found | undefined {
    const priv = this.state.privates.find((p) => p.id === channelId);
    if (priv) return this.privateAccess(priv, me);
    const direct = this.state.directs.find((d) => d.id === channelId);
    if (direct) return this.directAccess(direct, me);
    const duty = this.duty(channelId, operations);
    const basis = duty && dutyBasis(duty, me);
    return duty && basis ? { type: "duty", duty, basis } : undefined;
  }

  private privateAccess(channel: PrivateChannel, me: Seat): Found | undefined {
    if (channel.members.some((m) => same(m, me.username))) return { type: "private", channel, basis: "member" };
    return me.role === "superadmin" ? { type: "private", channel, basis: "observer" } : undefined;
  }

  private directAccess(channel: DirectChannel, me: Seat): Found | undefined {
    if (channel.pair.some((m) => same(m, me.username))) return { type: "direct", channel, basis: "member" };
    return me.role === "superadmin" ? { type: "direct", channel, basis: "observer" } : undefined;
  }

  private members(f: Found, me: Seat): ChannelMember[] {
    if (f.type === "direct") return f.channel.pair.map((m) => ({ ...this.person(m), basis: "member" }));
    if (f.type === "private") {
      return [
        ...f.channel.members.map((m): ChannelMember => ({ ...this.person(m), basis: "member" })),
        ...f.channel.invited.map((i): ChannelMember => ({ ...this.person(i.matricule), basis: "invited" })),
      ];
    }
    return this.holders(f.duty, me).map((p) => ({ ...p, basis: "member" }));
  }

  /** Ceux qui sont dans un canal par leur fonction. */
  private holders(duty: DutyChannel, me: Seat): Person[] {
    const seen = new Map<string, Person>();
    for (const s of this.directory.seats()) {
      if (seen.has(s.username.toLowerCase()) || dutyBasis(duty, s) !== "member") continue;
      const person = this.directory.personOf(s.username);
      // Qui tient une unité militaire se tait avec elle pour un compte civil.
      if (person && (same(s.username, me.username) || this.directory.reachable(me, s.username))) seen.set(s.username.toLowerCase(), { ...person, role: s.role, side: s.side });
    }
    return [...seen.values()];
  }

  /** Ceux qui doivent accuser un Flash : tous ceux du canal, ceux que l'auteur ne peut nommer compris. */
  private recipientsOf(f: Found): string[] {
    if (f.type === "direct") return [...f.channel.pair];
    if (f.type === "private") return [...f.channel.members];
    // L'administration lit les canaux d'une opération sans y tenir de fonction : elle n'accuse rien.
    const serves = this.directory.seats().filter((s) => s.role !== "admin" && s.role !== "superadmin" && dutyBasis(f.duty, s) === "member");
    return [...new Set(serves.map((s) => s.username))];
  }

  /** Les autres, dans une conversation directe ou un canal privé. */
  private others(f: Exclude<Found, { type: "duty" }>, me: Seat): string[] {
    const all = f.type === "direct" ? f.channel.pair : f.channel.members;
    return all.filter((m) => !same(m, me.username));
  }

  private privateOf(me: Seat, id: string): PrivateChannel {
    const f = this.access(me, id);
    if (f.type !== "private") throw new CommsInputError("Seul un canal privé se compose : on entre dans les autres par sa fonction.");
    return f.channel;
  }

  /** Les comptes qu'on peut inviter : visibles de celui qui invite, et admis par le canal. */
  private invitees(me: Seat, audience: Audience, matricules: readonly string[]): string[] {
    return matricules.map((m) => {
      const person = this.directory.reachable(me, m);
      if (!person) throw new CommsNotFoundError(`Compte introuvable : ${m}`);
      if (!admits(audience, person.side)) throw new CommsInputError(`${person.nom} est un collaborateur civil : ouvrez le canal aux civils pour l'inviter.`);
      if (audience === "civil" && person.side === "military") throw new CommsInputError(`${person.nom} est militaire : ouvrez le canal aux militaires pour l'inviter.`);
      return person.matricule;
    });
  }

  private tellInvited(channel: PrivateChannel, invited: readonly string[], me: Seat): void {
    if (invited.length === 0) return;
    this.events.invited(invited, channel.id, channel.name, this.directory.signatureOf(me.username));
    this.events.channels(invited, channel.id);
  }

  // --- rendre ------------------------------------------------------------------------

  private idOf(f: Found): string {
    return f.type === "duty" ? f.duty.id : f.channel.id;
  }

  private isClosed(f: Found): boolean {
    return f.type === "duty" ? f.duty.closed : f.type === "private" ? !!f.channel.closedAt : false;
  }

  private assertWrites(f: Found): void {
    if (f.basis === "observer") throw new CommsForbiddenError("Vous lisez cet échange sans y participer.");
    if (this.isClosed(f)) throw new CommsStateError("Ce canal est fermé : il se lit, on n'y écrit plus.");
  }

  /** Le COIA, l'état-major et le PC FAR partagent tout message d'un canal militaire ; les autres, les leurs. */
  private sharesAll(me: Seat): boolean {
    return ["coia", "strategic", "far_chef", "far_operations"].includes(me.role);
  }

  private shares(f: Found, me: Seat): boolean {
    return f.type === "duty" && f.duty.audience === "military" && !!f.duty.incidentId && !f.duty.closed && f.basis !== "observer" && me.reaches(f.duty.incidentId);
  }

  private shown(f: Found, me: Seat, titles?: ReadonlyMap<string, Operation>): ChannelView {
    const id = this.idOf(f);
    const last = this.messagesOf(id).at(-1);
    const closed = this.isClosed(f);
    const common = {
      id, basis: f.basis, closed, canWrite: !closed && f.basis !== "observer", canShare: this.shares(f, me),
      unread: f.basis === "observer" ? 0 : unreadOf(this.state, me.username, id),
      readUpTo: this.state.read[me.username.toLowerCase()]?.[id] ?? 0,
      ...(last ? { last: this.summary(last, me) } : {}),
    };
    if (f.type === "direct") {
      const other = f.channel.pair.find((m) => !same(m, me.username)) ?? f.channel.pair[0];
      // Un superadministrateur qui n'en est pas lit les deux noms.
      const name = f.basis === "observer" ? f.channel.pair.map((m) => this.directory.signatureOf(m)).join(" · ") : undefined;
      return { ...common, kind: "direct", audience: "joint", person: this.person(other), ...(name ? { name } : {}) };
    }
    if (f.type === "private") return { ...common, kind: "private", name: f.channel.name, audience: f.channel.audience, owner: f.channel.owner };
    const { duty } = f;
    const titre = duty.incidentId ? (titles?.get(duty.incidentId) ?? this.operations.list().find((o) => o.id === duty.incidentId))?.titre : undefined;
    return {
      ...common, kind: duty.kind, key: duty.key, audience: duty.audience,
      ...(duty.region ? { region: duty.region } : {}), ...(duty.incidentId ? { incidentId: duty.incidentId } : {}),
      ...(titre ? { incidentTitle: titre } : {}), ...(duty.zone ? { zone: duty.zone } : {}),
      ...(duty.roles ? { roles: [...duty.roles], holders: this.holders(duty, me) } : {}),
    };
  }

  /** Un message tel que ce compte le lit : supprimé, son texte ne reste que pour le superadministrateur. */
  private read(message: Message, me: Seat, f: Found): MessageView {
    const { seeded: _seeded, flash: _flash, ...bare } = message;
    const flash = this.flashCount(message, me, f);
    const m: MessageView = { ...bare, ...(flash ? { flash } : {}) };
    if (!m.deletedAt || me.role === "superadmin") return m;
    const { attachment: _file, sharedFrom: _from, ...rest } = m;
    return { ...rest, txt: "" };
  }

  private summary(m: Message, me: Seat): LastMessage {
    const deleted = !!m.deletedAt;
    return {
      id: m.id, at: m.at, who: m.who, txt: deleted && me.role !== "superadmin" ? "" : m.txt.slice(0, 140), attachment: !!m.attachment && !deleted, deleted,
      ...(m.author ? { author: m.author } : {}), ...(m.event ? { event: m.event } : {}), ...(m.flash ? { flash: true as const } : {}),
    };
  }

  private person(matricule: string): Person {
    // Un compte retiré du registre garde sa place dans l'échange, sous son matricule.
    return this.directory.personOf(matricule) ?? { matricule, nom: matricule, initials: this.directory.initialsOf(matricule), role: "", side: "military" };
  }

  private messagesOf(channelId: string): Message[] {
    return this.state.messages[channelId] ?? [];
  }

  private attachmentOf(me: Seat, id: string): MessageAttachment {
    const found = this.attachments.find(id);
    // On ne joint que ce qu'on a versé : l'identifiant d'un fichier vu ailleurs n'ouvre rien.
    if (!found || !same(found.by, me.username)) throw new CommsNotFoundError("Fichier introuvable : versez-le d'abord.");
    const { by: _by, ...attachment } = found;
    return attachment;
  }

  private signed(matricule: string): Pick<Message, "author" | "who" | "initials"> {
    return { author: matricule, who: this.directory.signatureOf(matricule), initials: this.directory.initialsOf(matricule) };
  }

  private publish(channelId: string, draft: Omit<Message, "id" | "at">, me?: Seat): Message {
    const { state, message } = append(this.state, channelId, { ...draft, at: this.now() });
    // Celui qui écrit a lu ce qui précède.
    this.commit(me ? { ...state, read: mark(state.read, me.username, channelId, message.id) } : state);
    const seats = this.readingSeats(channelId);
    // Les accusés d'un Flash se comptent différemment pour chacun ; un message ordinaire est le même pour tous.
    if (message.flash) for (const { seat, f } of seats) this.events.message([seat.username], channelId, this.read(message, seat, f));
    else if (seats[0]) this.events.message(seats.map(({ seat }) => seat.username), channelId, this.read(message, seats[0].seat, seats[0].f));
    return message;
  }

  /** Une ligne d'événement dans un canal privé : qui est entré, parti, l'a renommé. */
  private note(channelId: string, event: ChannelEventType, matricule: string, txt = ""): void {
    this.publish(channelId, { ...this.signed(matricule), txt, event });
  }

  private commit(state: CommsState): void {
    if (state === this.state) return;
    this.state = state;
    this.store.save(state);
  }

  private now(): string {
    return this.clock.now().toISOString();
  }
}
