import { BadRequestException, Inject, Injectable, NotFoundException, ForbiddenException, ConflictException } from "@nestjs/common";
import { SHARING_PEOPLE, TRACKED_MEANS, type SharingPeople, type TrackedMeans } from "@/modules/tracking/ports/tracked-means.port";
import { TRACKER_REGISTRY, type TrackerRegistry } from "@/modules/tracking/ports/tracker-registry.port";
import { IMEI_LENGTH, type AvlRecord } from "@/modules/tracking/codec8";
import { TrackedThing, Tracker, TrackerFix, TrackerPatch, TrackerTarget, appKey, SharedPosition, TrackerSource } from "@/modules/tracking/tracking.types";
import { maintainRefusal, type Side } from "@/shared/sides";

// ============================================================================
// ARGOS — cas d'usage du suivi de traceurs FMC920 (lot N-2)
//
// Assemble ce que le décodeur ne connaît pas : quel boîtier est déclaré, ce
// qu'il équipe, et ce qu'il advient d'une position reçue. Le décodeur reste
// une fonction pure d'octets ; ce service est le seul à décider.
//
// LA RÈGLE QUI GOUVERNE TOUT : un IMEI non déclaré n'est PAS admis. Ce n'est
// pas une commodité de tri, c'est la seule barrière d'un port TCP ouvert sur
// un réseau opérateur. Le protocole Teltonika ne porte ni secret ni
// certificat : l'IMEI est la seule identité présentée, et il est lisible sous
// le boîtier. Le registre est donc la liste blanche, et l'écouteur ne
// l'interroge pas pour informer — il l'interroge pour refuser.
// ============================================================================

/** Motif de refus d'une session, tel qu'il est journalisé. */
export type HandshakeVerdict =
  | { ok: true; tracker: Tracker }
  | { ok: false; reason: "inconnu" | "archivé" };

/** Celui qui tient le registre : son matricule, et les côtés dont il équipe les moyens. */
export interface TrackingActor {
  username: string;
  sides: readonly Side[];
}

@Injectable()
export class TrackingService {
  constructor(
    @Inject(TRACKER_REGISTRY) private readonly registry: TrackerRegistry,
    @Inject(TRACKED_MEANS) private readonly means: TrackedMeans,
    @Inject(SHARING_PEOPLE) private readonly people: SharingPeople,
  ) {}

  // --- registre -------------------------------------------------------------

  async list(includeArchived = false): Promise<Tracker[]> {
    const all = await this.registry.list();
    return includeArchived ? all : all.filter((t) => !t.archived);
  }

  async get(id: string): Promise<Tracker> {
    const t = await this.registry.findById(id);
    if (!t) throw new NotFoundException(`Traceur inconnu : ${id}`);
    return t;
  }

  async declare(input: {
    source?: TrackerSource;
    imei?: string;
    account?: string;
    label: string;
    target?: TrackerTarget | null;
    incidentId?: string | null;
    actor: TrackingActor;
  }): Promise<Tracker> {
    const source: TrackerSource = input.source ?? "device";
    let imei: string;
    let account: string | undefined;
    let id: string;
    if (source === "app") {
      // Partage par l'application : la clé tient la place de l'IMEI, un compte
      // n'a qu'un partage — deux partages du même compte diraient deux positions
      // pour une seule personne.
      account = (input.account ?? input.actor.username).trim().toLowerCase();
      if (!account) throw new BadRequestException("Le compte qui partage sa position est requis.");
      if (!this.people.find(account)) throw new BadRequestException(`Aucun compte ne porte ce matricule : ${account}.`);
      imei = appKey(account);
      id = `trk-app-${account}`;
      if (await this.registry.findByImei(imei)) throw new BadRequestException(`Ce compte partage déjà sa position : ${account}`);
    } else {
      imei = (input.imei ?? "").trim();
      // Contrôlé ici ET par le DTO : le DTO garde l'entrée HTTP, cette règle garde
      // le domaine — un futur import en masse n'aura pas de DTO devant lui.
      if (!new RegExp(`^\\d{${IMEI_LENGTH}}$`).test(imei)) {
        throw new BadRequestException(`L'IMEI doit compter ${IMEI_LENGTH} chiffres.`);
      }
      if (await this.registry.findByImei(imei)) {
        // Deux traceurs sous le même IMEI rendraient le rattachement ambigu à la
        // poignée de main : les positions d'un moyen iraient à l'autre.
        throw new BadRequestException(`IMEI déjà déclaré : ${imei}`);
      }
      id = `trk-${imei}`;
    }
    const target = input.target ?? null;
    const thing = target ? await this.equip(target, input.actor, id) : undefined;
    const side = thing?.side ?? (account ? this.people.find(account)?.side : undefined) ?? input.actor.sides[0];
    if (!input.actor.sides.includes(side)) throw new ForbiddenException(maintainRefusal(side));
    return this.registry.add({
      id,
      imei,
      source,
      ...(account ? { account } : {}),
      label: input.label.trim(),
      target,
      side,
      incidentId: input.incidentId ?? null,
      archived: false,
      createdBy: input.actor.username,
      createdAt: new Date().toISOString(),
      last: null,
      lastSeenAt: null,
      trail: [],
    });
  }

  async update(id: string, patch: Omit<TrackerPatch, "side">, actor: TrackingActor): Promise<Tracker> {
    const tracker = await this.get(id);
    const side = this.sideOf(tracker);
    if (!actor.sides.includes(side)) throw new ForbiddenException(maintainRefusal(side));
    // Remis en service, il ne doit pas doubler le traceur qui l'a remplacé.
    const target = patch.target !== undefined ? patch.target : tracker.archived && patch.archived === false ? tracker.target : null;
    const thing = target ? await this.equip(target, actor, id) : undefined;
    return this.registry.update(id, { ...patch, ...(thing ? { side: thing.side } : {}) });
  }

  /** Le moyen qu'on équipe : il existe, il est du côté de celui qui l'équipe, et rien ne le suit déjà. */
  private async equip(target: TrackerTarget, actor: TrackingActor, trackerId: string): Promise<TrackedThing> {
    const thing = this.means.find(target);
    if (!thing) throw new BadRequestException(`Ce moyen n'est dans aucun registre : ${target.id}.`);
    if (!actor.sides.includes(thing.side)) throw new ForbiddenException(maintainRefusal(thing.side));
    // Un véhicule ou une personne n'est qu'à un endroit ; une unité peut avoir plusieurs traceurs.
    if (target.kind === "vehicle" || target.kind === "personnel") {
      const other = (await this.registry.list()).find((t) => t.id !== trackerId && !t.archived && t.target?.kind === target.kind && t.target.id === target.id);
      if (other) throw new ConflictException(`${thing.label} est déjà suivi par « ${other.label} » : retirez-le d'abord.`);
    }
    return thing;
  }

  /** Le moyen équipé, tel que son registre le dit aujourd'hui. */
  thingOf(tracker: Tracker): TrackedThing | undefined {
    return tracker.target ? this.means.find(tracker.target) : undefined;
  }

  /** Le côté suit le moyen : un véhicule cédé à une unité civile devient civil, sa position aussi. */
  sideOf(tracker: Tracker): Side {
    return this.thingOf(tracker)?.side ?? tracker.side ?? "military";
  }

  // --- opérations -------------------------------------------------------------

  /** Les traceurs qu'on a rattachés à cette opération. */
  async attachedTo(incidentId: string, side?: Side): Promise<(Tracker & { side: Side })[]> {
    return (await this.registry.list())
      .filter((t) => t.incidentId === incidentId && !t.archived)
      .map((t) => ({ ...t, side: this.sideOf(t) }))
      .filter((t) => !side || t.side === side);
  }

  /** L'opération est finie : ses traceurs s'en détachent et restent en service. */
  async detachIncident(incidentId: string, side?: Side): Promise<number> {
    const all = (await this.registry.list()).filter((t) => t.incidentId === incidentId && (!side || this.sideOf(t) === side));
    for (const t of all) await this.registry.update(t.id, { incidentId: null });
    return all.length;
  }

  // --- ma position --------------------------------------------------------------

  /**
   * Le compte ouvre SON partage : dire où l'on est ne demande la permission de
   * personne. Le chef d'une unité dit où elle est. Un partage retiré du service
   * ne se rouvre pas d'ici : c'est une décision de ceux qui tiennent le registre.
   */
  async share(account: string): Promise<Tracker> {
    const mine = await this.mine(account);
    if (mine?.archived) throw new ConflictException("Votre partage a été retiré du service : demandez sa réactivation.");
    if (mine) return mine;
    const who = this.people.find(account);
    if (!who) throw new NotFoundException(`Compte inconnu : ${account}`);
    return this.declare({
      source: "app",
      account,
      label: who.name.slice(0, 60),
      target: who.target,
      incidentId: who.incidentId,
      actor: { username: account, sides: [who.side] },
    });
  }

  /** Le compte arrête de partager : sa dernière position quitte la carte avec lui. */
  async stopSharing(account: string): Promise<void> {
    const mine = await this.mine(account);
    if (mine) await this.registry.forget(mine.id);
  }

  async remove(id: string): Promise<void> {
    await this.get(id);
    return this.registry.remove(id);
  }

  /** Le partage de position du compte `account`, s'il en a déclaré un (archivé compris). */
  async mine(account: string): Promise<Tracker | null> {
    return this.registry.findByImei(appKey(account));
  }

  /**
   * Verse une position partagée par l'application. Seul le compte du partage
   * peut le faire, et seulement sur un partage actif : c'est ce qui rend
   * l'entrée HTTP acceptable là où l'ingestion des boîtiers reste TCP — un
   * compte ne peut dire que SA propre position, jamais celle d'un moyen.
   */
  async sharePosition(id: string, account: string, pos: SharedPosition): Promise<Tracker> {
    const tracker = await this.get(id);
    if (tracker.source !== "app") throw new ConflictException("Ce traceur est un boîtier : ses positions n'entrent que par le réseau.");
    if (tracker.account !== account.trim().toLowerCase()) throw new ForbiddenException("Seul le compte qui partage sa position peut la verser.");
    if (tracker.archived) throw new ConflictException("Partage archivé : réactivez-le avant de partager.");
    const [lng, lat] = pos.ll;
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new BadRequestException("Position hors du globe.");
    const now = Date.now();
    const at = pos.at !== undefined && pos.at > 0 && pos.at <= now + 60_000 ? pos.at : now;
    const fix: TrackerFix = {
      at,
      ll: [lng, lat],
      speedKmh: Math.max(0, Math.round(pos.speedKmh ?? 0)),
      headingDeg: Math.round(((pos.headingDeg ?? 0) % 360 + 360) % 360),
      altitudeM: Math.round(pos.altitudeM ?? 0),
      // Un téléphone ne dit pas ses satellites : sa précision tient lieu de qualité.
      satellites: pos.accuracyM !== undefined && pos.accuracyM <= 50 ? 1 : 0,
      priority: "low",
    };
    await this.registry.appendFix(id, fix);
    await this.registry.touch(id, new Date(now).toISOString());
    return this.get(id);
  }

  // --- ingestion ------------------------------------------------------------

  /**
   * Décide si un boîtier est admis à parler.
   *
   * Appelé par l'écouteur TCP à la poignée de main, AVANT tout décodage : un
   * boîtier refusé ne doit pas pouvoir faire travailler le décodeur, ne
   * serait-ce que pour ne pas offrir de surface à qui sonde le port.
   */
  async handshake(imei: string): Promise<HandshakeVerdict> {
    const tracker = await this.registry.findByImei(imei);
    if (!tracker) return { ok: false, reason: "inconnu" };
    // Un traceur archivé est un boîtier retiré du service — volé, réformé,
    // rendu. Il cesse d'être admis, sinon l'archivage ne protégerait de rien.
    if (tracker.archived) return { ok: false, reason: "archivé" };
    return { ok: true, tracker };
  }

  /**
   * Verse les enregistrements d'un paquet et rend le nombre ACCEPTÉ.
   *
   * Ce nombre part dans l'accusé de réception : le boîtier efface de son tampon
   * ce qui a été accusé. Compter juste n'est donc pas cosmétique — sous-compter
   * fait retransmettre en boucle, sur-compter perd des positions à jamais.
   *
   * Les enregistrements SANS FIX sont acceptés (ils sont bien reçus, et le
   * boîtier doit pouvoir les effacer) mais ne sont pas versés à la trace : le
   * 0,0 d'un boîtier sans satellite n'est pas une position.
   */
  async ingest(trackerId: string, records: AvlRecord[]): Promise<number> {
    const maintenant = new Date().toISOString();
    for (const r of records) {
      if (!r.fix) continue;
      const fix: TrackerFix = {
        at: r.timestamp,
        ll: r.ll,
        speedKmh: r.speedKmh,
        headingDeg: r.headingDeg,
        altitudeM: r.altitudeM,
        satellites: r.satellites,
        priority: r.priority,
      };
      await this.registry.appendFix(trackerId, fix);
    }
    // Le contact est noté même sans un seul fix : un boîtier qui émet depuis un
    // sous-sol est vivant, et le faire passer pour muet enverrait chercher une
    // panne qui n'existe pas.
    await this.registry.touch(trackerId, maintenant);
    return records.length;
  }
}
