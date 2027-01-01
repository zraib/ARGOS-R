// ============================================================================
// IRIS — cas d'usage du triage de masse et de l'évacuation des blessés
//
// Lire le tableau du triage, ouvrir, renommer, fermer ou retirer un point de
// tri, enregistrer une victime, la retrier, lui trouver un lit, la faire
// avancer dans son parcours, retirer une fiche. L'auteur de chaque geste est
// le compte de la session (nom relu dans le registre des comptes), l'heure est
// celle du serveur : rien de cela ne vient du corps de la requête.
//
// Qui tient quoi (ADR 0048) : l'équipe opérations du PC tactique et celle du
// PC FAR tiennent les points de leur opération ; le responsable d'un hôpital
// de campagne tient seul le tri de son entrée et les blessés qu'il soigne.
// L'établissement à qui l'on demande un lit répond lui-même. Le serveur dit
// pour chaque fiche les gestes que le compte peut faire ; l'écran les montre.
// ============================================================================

import { Inject, Injectable, type OnApplicationBootstrap } from "@nestjs/common";
import { rankBeds, type BedOption, type BedOrigin } from "@/modules/triage/domain/beds";
import {
  TRIAGE_LIMITS,
  TriageAccessError,
  TriageNotFoundError,
  TriageStateError,
  answerBed,
  askBed,
  cancelBed,
  changePoint,
  entrustVictim,
  inFieldHospital,
  mayAskBed,
  mayEntrust,
  moveVictim,
  movesOf,
  occupiedBeds,
  openPoint,
  recordVictim,
  removePoint,
  removeVictim,
  reservedBeds,
  triageCounts,
  type TriageCount,
  retriageVictim,
  triageNumber,
  type BedAnswer,
  type BedSiteKind,
  type NewPointInput,
  type NewVictimInput,
  type PointChange,
  type RetriageInput,
  type SiteRef,
  type TriageActor,
  type TriageColor,
  type TriageMove,
  type TriagePoint,
  type TriageStage,
  type TriageState,
  type TriageVictim,
} from "@/modules/triage/domain/triage";
import {
  TRIAGE_BEDS,
  TRIAGE_BODIES,
  TRIAGE_CLOCK,
  TRIAGE_DIRECTORY,
  TRIAGE_EVENTS,
  TRIAGE_INCIDENTS,
  TRIAGE_STORE,
  type BodyInput,
  type FieldSite,
  type TriageBeds,
  type TriageBodies,
  type TriageClock,
  type TriageDirectory,
  type TriageEvents,
  type TriageIncidents,
  type TriageStore,
} from "@/modules/triage/ports/triage.ports";

/** Un point de tri tel que l'écran le reçoit. */
export interface TriagePointView extends Omit<TriagePoint, "seeded"> {
  /** Le nom de l'incident servi, ou de l'hôpital de campagne dont il trie les arrivées. */
  serves?: string;
  /** Le compte tient ce point : il y enregistre des victimes, le renomme, le ferme. */
  canKeep: boolean;
}

/** Ce qu'un compte peut faire d'une fiche. */
export type TriageGesture = "retriage" | "ask_bed" | "cancel_bed" | "answer_bed" | "entrust" | TriageMove;

/** Une fiche telle que l'écran la reçoit. */
export interface TriageVictimView extends Omit<TriageVictim, "seeded"> {
  /** Où elle a été triée : le point lui-même peut être hors de la portée du lecteur. */
  pointName: string;
  incidentId?: string;
  gestures: TriageGesture[];
}

/** Ce que l'écran reçoit. */
export interface TriageBoardView {
  /** Les points de tri : ouverts d'abord, puis dans l'ordre de leur ouverture. */
  points: TriagePointView[];
  /**
   * Les fiches, dans l'ordre où elles demandent l'attention : sur site, en
   * évacuation, admises, laissées libres, confiées à une morgue ; puis rouge, jaune, vert, noir ;
   * puis la plus anciennement triée d'abord.
   */
  victims: TriageVictimView[];
  /** Ce que le compte peut servir en ouvrant un point ; vide, il n'en ouvre pas. */
  opensFor: TriagePlace[];
  /** Le compte peut retirer une fiche ou un point vide (`triage:delete`, Super Administrateur). */
  canDelete: boolean;
}

/** Un incident ouvert, ou l'hôpital de campagne du compte. */
export interface TriagePlace {
  kind: "incident" | "field_hospital";
  id: string;
  nom: string;
}

/** Le compte qui lit ou agit : ses droits, sa portée, l'établissement dont il répond. */
export interface TriageReader {
  username: string;
  canRecord: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  /** Compte civil : il ne sait pas qu'un blessé est militaire. */
  civil: boolean;
  /** L'hôpital ou l'hôpital de campagne dont le compte répond. */
  site?: { kind: BedSiteKind; id: string };
  reaches(incidentId: string): boolean;
  sees(kind: BedSiteKind | "morgue", id: string): boolean;
  /** Son côté conduit cette opération : un civil trie tant qu'aucun PC FAR ne le fait (ADR 0063). */
  leads(incidentId: string): boolean;
}

/** Ce qu'un civil lit à la place d'un établissement militaire qui ne lui est pas partagé. */
const HIDDEN_SITE = "Hôpital militaire";
const HIDDEN_MORGUE = "Morgue militaire";
const HIDDEN_ENTRY = "Entrée d'un hôpital militaire";

const STAGE_ORDER: Record<TriageStage, number> = { site: 0, evacuating: 1, hospital: 2, released: 3, morgue: 4 };
const COLOR_ORDER: Record<TriageColor, number> = { red: 0, yellow: 1, green: 2, black: 3 };

/** Au-delà, une liste d'établissements n'aide plus à choisir. */
const OPTIONS = 12;

const pointId = (n: number) => `TP-${n}`;
const victimId = (n: number) => `TV-${n}`;
const isSite = (a: Pick<SiteRef, "kind" | "id"> | undefined, b: Pick<SiteRef, "kind" | "id"> | undefined) => !!a && !!b && a.kind === b.kind && a.id === b.id;

@Injectable()
export class TriageService implements OnApplicationBootstrap {
  private state: TriageState;
  /** Le temps d'une lecture : un tableau relit les mêmes hôpitaux de campagne à chaque fiche. */
  private fields?: Map<string, FieldSite | undefined>;

  constructor(
    @Inject(TRIAGE_STORE) private readonly store: TriageStore,
    @Inject(TRIAGE_DIRECTORY) private readonly directory: TriageDirectory,
    @Inject(TRIAGE_INCIDENTS) private readonly incidents: TriageIncidents,
    @Inject(TRIAGE_BEDS) private readonly beds: TriageBeds,
    @Inject(TRIAGE_BODIES) private readonly bodies: TriageBodies,
    @Inject(TRIAGE_EVENTS) private readonly events: TriageEvents,
    @Inject(TRIAGE_CLOCK) private readonly clock: TriageClock,
  ) {
    this.state = store.load();
  }

  onApplicationBootstrap(): void {
    this.beds.setReserved(reservedBeds(this.state));
    this.incidents.count(this.counts());
  }

  // --- lire ------------------------------------------------------------------

  view(reader: TriageReader): TriageBoardView {
    this.fields = new Map();
    try {
      return this.board(reader);
    } finally {
      this.fields = undefined;
    }
  }

  /** Le tri d'une opération, tel que ce lecteur le voit : sans geste, pour qui compose un tableau de l'opération. */
  ofIncident(incidentId: string, reader: Pick<TriageReader, "civil" | "sees">): Pick<TriageBoardView, "points" | "victims"> {
    const { points, victims } = this.view({
      ...reader,
      username: "",
      canRecord: false,
      canUpdate: false,
      canDelete: false,
      reaches: (id) => id === incidentId,
      leads: () => false,
    });
    return { points: points.filter((p) => p.incidentId === incidentId), victims: victims.filter((v) => v.incidentId === incidentId) };
  }

  private board(reader: TriageReader): TriageBoardView {
    const points = this.state.points.map((p) => this.placed(p)).filter((p) => this.readsPoint(p, reader));
    const seen = new Set(points.map((p) => p.id));
    const hidden = new Set(reader.civil ? this.beds.sites().filter((x) => !reader.sees(x.kind, x.id)).map((x) => x.nom) : []);
    return {
      points: points
        .map((p) => this.pointView(p, reader))
        .sort((a, b) => Number(b.open) - Number(a.open) || triageNumber(a.id) - triageNumber(b.id)),
      victims: this.state.victims
        .filter((v) => seen.has(v.pointId) || this.awaits(v, reader))
        .map((v) => this.victimView(v, reader, hidden))
        .sort(
          (a, b) =>
            STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage] ||
            COLOR_ORDER[a.color] - COLOR_ORDER[b.color] ||
            a.triagedAt.localeCompare(b.triagedAt) ||
            triageNumber(a.id) - triageNumber(b.id),
        ),
      opensFor: this.placesOf(reader),
      canDelete: reader.canDelete,
    };
  }

  /** Toutes les fiches, pour les indicateurs de la station. */
  all(): readonly TriageVictim[] {
    return this.state.victims;
  }

  /**
   * Ce que le tri d'une opération attend encore : les blessés sur place, point
   * par point, les corps qu'aucune morgue n'a reçus, et ceux qui font route. L'entrée d'un hôpital de campagne n'en
   * est pas : ses blessés sont à sa porte, et il reste ouvert.
   */
  pending(incidentId: string): { points: { point: TriagePoint; waiting: number; bodies: number }[]; evacuating: number } {
    const points = this.state.points.filter((p) => p.incidentId === incidentId && !p.fieldHospitalId);
    const mine = this.state.victims.filter((v) => points.some((p) => p.id === v.pointId));
    const here = (point: TriagePoint, dead: boolean) => mine.filter((v) => v.pointId === point.id && v.stage === "site" && (v.color === "black") === dead).length;
    return {
      points: points.map((point) => ({ point, waiting: here(point, false), bodies: here(point, true) })).filter((p) => p.point.open || p.waiting + p.bodies > 0),
      evacuating: mine.filter((v) => v.stage === "evacuating").length,
    };
  }

  /** L'opération est close : ses points de tri ferment (ADR 0061). */
  closeIncident(incidentId: string): void {
    const open = this.pending(incidentId).points.filter((p) => p.point.open);
    if (open.length > 0) this.commit(open.reduce((state, { point }) => changePoint(state, point.id, { open: false }, this.at()), this.state));
  }

  /** Les établissements où envoyer cette victime, le plus indiqué d'abord. */
  optionsFor(id: string, reader: TriageReader): BedOption[] {
    const v = this.victimOf(id);
    this.assertMay(v, "ask_bed", reader);
    return this.ranked(v, reader).slice(0, OPTIONS);
  }

  // --- points de tri ------------------------------------------------------------

  openPoint(input: NewPointInput, reader: TriageReader): TriageBoardView {
    const places = this.placesOf(reader);
    // Un seul choix possible : il n'y a pas à le dire.
    const only = places.length === 1 && !input.incidentId && !input.fieldHospitalId ? places[0] : undefined;
    const asked = only
      ? { name: input.name, ...(only.kind === "incident" ? { incidentId: only.id } : { fieldHospitalId: only.id }) }
      : input;
    for (const [kind, placeId] of [["incident", asked.incidentId], ["field_hospital", asked.fieldHospitalId]] as const) {
      if (placeId && !places.some((p) => p.kind === kind && p.id === placeId)) throw new TriageAccessError("Vous n'ouvrez un point de tri que pour votre opération ou votre hôpital de campagne.");
    }
    // L'entrée garde l'opération du jour de son ouverture : l'hôpital peut en changer, ses blessés d'hier non.
    const serves = this.field(asked.fieldHospitalId)?.incidentId;
    const next = openPoint(this.state, { ...asked, ...(serves ? { incidentId: serves } : {}) }, this.actor(reader), this.at(), pointId(this.state.pointSeq + 1));
    this.commit({ ...next, pointSeq: this.state.pointSeq + 1 });
    return this.view(reader);
  }

  changePoint(id: string, change: PointChange, reader: TriageReader): TriageBoardView {
    const point = this.point(id);
    if (point) this.assertKeeps(point, reader);
    const next = changePoint(this.state, id, change, this.at());
    // Rien n'a changé : rien à inscrire ni à diffuser.
    if (next !== this.state) this.commit(next);
    return this.view(reader);
  }

  removePoint(id: string, reader: TriageReader): TriageBoardView {
    this.commit(removePoint(this.state, id));
    return this.view(reader);
  }

  // --- victimes --------------------------------------------------------------------

  record(input: NewVictimInput, reader: TriageReader): TriageBoardView {
    const point = this.point(input.pointId);
    if (point) this.assertKeeps(point, reader);
    const next = recordVictim(this.state, input, this.actor(reader), this.at(), victimId(this.state.victimSeq + 1));
    this.commit({ ...next, victimSeq: this.state.victimSeq + 1 });
    return this.view(reader);
  }

  retriage(id: string, input: RetriageInput, reader: TriageReader): TriageBoardView {
    const v = this.victimOf(id);
    this.assertKeepsVictim(v, reader);
    const next = retriageVictim(this.state, id, input, this.actor(reader), this.at());
    this.commit(next);
    if (v.bed && !this.victimOf(id).bed) this.tell("withdrawn", v, reader);
    return this.view(reader);
  }

  askBed(id: string, to: { kind: BedSiteKind; id: string }, reader: TriageReader): TriageBoardView {
    const v = this.victimOf(id);
    this.assertMay(v, "ask_bed", reader);
    const site = reader.sees(to.kind, to.id) ? this.beds.site(to.kind, to.id) : undefined;
    if (!site) throw new TriageNotFoundError(`Établissement introuvable, ou qui n'a pas déclaré ses lits : ${to.id}.`);
    this.commit(askBed(this.state, id, site, this.actor(reader), this.at()));
    if (v.bed) this.tell("withdrawn", v, reader);
    this.tell("asked", this.victimOf(id), reader);
    return this.view(reader);
  }

  answerBed(id: string, answer: BedAnswer, reader: TriageReader): TriageBoardView {
    const v = this.victimOf(id);
    this.assertMay(v, "answer_bed", reader);
    const bed = v.bed!;
    const free = this.beds.site(bed.kind, bed.id)?.free ?? 0;
    this.commit(answerBed(this.state, id, { kind: bed.kind, id: bed.id, nom: bed.nom, free }, answer, this.actor(reader), this.at()));
    if (answer.accept) this.tell("accepted", v, reader);
    else {
      const after = this.victimOf(id);
      this.tell("refused", v, reader, { reason: after.refusals?.at(-1)?.reason, next: this.ranked(after).find((o) => o.refused === undefined)?.nom });
    }
    return this.view(reader);
  }

  cancelBed(id: string, reader: TriageReader): TriageBoardView {
    const v = this.victimOf(id);
    this.assertKeepsVictim(v, reader);
    this.commit(cancelBed(this.state, id, this.actor(reader), this.at()));
    this.tell("withdrawn", v, reader);
    return this.view(reader);
  }

  move(id: string, move: string, reader: TriageReader): TriageBoardView {
    const v = this.victimOf(id);
    // L'établissement qui attend la victime confirme son arrivée ; le reste revient à qui la tient.
    if (!(move === "arrive" && this.awaits(v, reader))) this.assertKeepsVictim(v, reader);
    const entry = this.atEntry(v) ? this.beds.site("field_hospital", this.pointOf(v)!.fieldHospitalId!) : undefined;
    this.commit(moveVictim(this.state, id, move, entry, this.actor(reader), this.at()));
    if (move === "depart") this.tell("departed", v, reader);
    if (move === "return" || move === "release") this.tell("withdrawn", v, reader);
    return this.view(reader);
  }

  /** Le corps part vers une morgue : le dossier s'ouvre là-bas, le décès compte au bilan, le lit se libère (ADR 0070). */
  entrust(id: string, input: BodyInput, reader: TriageReader): TriageBoardView {
    const v = this.victimOf(id);
    this.assertMay(v, "entrust", reader);
    const point = this.pointOf(v);
    const site = v.stage === "hospital" ? v.admitted : undefined;
    // Rien ne part vers la morgue si la fiche ne peut pas suivre.
    entrustVictim(this.state, id, { id: input.mid, nom: input.mid, recordId: "" }, this.actor(reader), this.at());
    const body = this.bodies.entrust(
      { ...input, tag: v.tag, ...(point?.incidentId ? { incidentId: point.incidentId } : {}), ...(v.military ? { military: true } : {}) },
      { ...(site ? { site } : {}), label: site?.nom ?? point?.name ?? v.destination },
      reader,
    );
    this.commit(entrustVictim(this.state, id, body, this.actor(reader), this.at()));
    this.tell("withdrawn", v, reader);
    return this.view(reader);
  }

  removeVictim(id: string, reader: TriageReader): TriageBoardView {
    const v = this.state.victims.find((x) => x.id === id);
    this.commit(removeVictim(this.state, id));
    if (v) this.tell("withdrawn", v, reader);
    return this.view(reader);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = TRIAGE_LIMITS;

  // --- qui lit, qui tient --------------------------------------------------------------

  private field(id: string | undefined): FieldSite | undefined {
    if (!id) return undefined;
    if (!this.fields) return this.beds.field(id);
    if (!this.fields.has(id)) this.fields.set(id, this.beds.field(id));
    return this.fields.get(id);
  }

  private pointOf(v: TriageVictim): TriagePoint | undefined {
    return this.point(v.pointId);
  }

  private point(id: string): TriagePoint | undefined {
    const p = this.state.points.find((x) => x.id === id);
    return p && this.placed(p);
  }

  /** L'entrée d'un hôpital de campagne trie pour l'opération qu'il sert, tant qu'elle n'en a pas reçu une à son ouverture. */
  private placed(p: TriagePoint): TriagePoint {
    const incidentId = p.incidentId ?? this.field(p.fieldHospitalId)?.incidentId;
    return incidentId && incidentId !== p.incidentId ? { ...p, incidentId } : p;
  }

  /** Son point trie les arrivées d'un hôpital de campagne ouvert : elle peut y être admise. */
  private atEntry(v: TriageVictim): boolean {
    return this.field(this.pointOf(v)?.fieldHospitalId)?.open === true;
  }

  private readsPoint(p: TriagePoint, reader: TriageReader): boolean {
    if (reader.canDelete) return true;
    if (p.incidentId && reader.reaches(p.incidentId)) return true;
    if (!p.fieldHospitalId) return !p.incidentId;
    const field = this.field(p.fieldHospitalId);
    if (reader.site) return isSite(reader.site, { kind: "field_hospital", id: p.fieldHospitalId }) || (reader.site.kind === "hospital" && reader.site.id === field?.parentId);
    return !p.incidentId && reader.sees("field_hospital", p.fieldHospitalId);
  }

  /** Un hôpital de campagne qui a son responsable est tenu par lui seul (réponse 67) ; un civil ne tient jamais celui des militaires. */
  private keepsField(id: string, reader: TriageReader): boolean {
    if (reader.site) return isSite(reader.site, { kind: "field_hospital", id });
    const field = this.field(id);
    if (field?.answers) return false;
    return !reader.civil || (reader.sees("field_hospital", id) && (!field?.incidentId || reader.leads(field.incidentId)));
  }

  private keeps(p: TriagePoint, reader: TriageReader): boolean {
    if (!reader.canUpdate) return false;
    if (reader.canDelete) return true;
    if (p.fieldHospitalId) return this.keepsField(p.fieldHospitalId, reader);
    return !reader.site && this.readsPoint(p, reader) && (!p.incidentId || reader.leads(p.incidentId));
  }

  private keepsVictim(v: TriageVictim, reader: TriageReader): boolean {
    if (!reader.canUpdate) return false;
    if (reader.canDelete) return true;
    if (v.admitted) return v.admitted.kind === "field_hospital" && this.keepsField(v.admitted.id, reader);
    const point = this.pointOf(v);
    return !!point && this.keeps(point, reader);
  }

  /** L'établissement du compte est celui à qui le lit est demandé, ou qui l'a réservé. */
  private awaits(v: TriageVictim, reader: TriageReader): boolean {
    return isSite(reader.site, v.bed) || (v.stage === "hospital" && isSite(reader.site, v.admitted));
  }

  private gesturesOf(v: TriageVictim, reader: TriageReader): TriageGesture[] {
    const out: TriageGesture[] = [];
    if (v.bed?.state === "asked" && (isSite(reader.site, v.bed) || reader.canDelete)) out.push("answer_bed");
    if (this.keepsVictim(v, reader)) {
      out.push(...movesOf(v, this.atEntry(v)));
      if (mayAskBed(v)) out.push("ask_bed");
      if (v.bed && v.stage !== "evacuating") out.push("cancel_bed");
      if (v.stage === "site" || v.stage === "evacuating" || inFieldHospital(v)) out.push("retriage");
    } else if (this.awaits(v, reader) && v.bed?.state === "reserved" && v.stage === "evacuating") out.push("arrive");
    if (mayEntrust(v) && (this.keepsVictim(v, reader) || (v.stage === "hospital" && isSite(reader.site, v.admitted)))) out.push("entrust");
    return out;
  }

  private placesOf(reader: TriageReader): TriagePlace[] {
    if (!reader.canRecord) return [];
    if (reader.site) {
      const field = reader.site.kind === "field_hospital" ? this.field(reader.site.id) : undefined;
      return field?.open ? [{ kind: "field_hospital", id: field.id, nom: field.nom }] : [];
    }
    return this.incidents
      .open()
      .filter((i) => reader.canDelete || (reader.reaches(i.id) && reader.leads(i.id)))
      .map((i) => ({ kind: "incident" as const, id: i.id, nom: i.titre }));
  }

  private assertKeeps(p: TriagePoint, reader: TriageReader): void {
    if (this.keeps(p, reader)) return;
    if (!this.readsPoint(p, reader)) throw new TriageNotFoundError(`Point de tri ${p.id} introuvable.`);
    if (p.fieldHospitalId) throw new TriageAccessError("Le tri de cet hôpital de campagne est tenu par son responsable.");
    if (p.incidentId && !reader.leads(p.incidentId)) throw new TriageAccessError("Le PC FAR tient le tri de cette opération.");
    throw new TriageAccessError("Ce point de tri n'est pas celui de votre opération.");
  }

  private assertKeepsVictim(v: TriageVictim, reader: TriageReader): void {
    if (this.keepsVictim(v, reader)) return;
    const point = this.pointOf(v);
    if (point && !this.readsPoint(point, reader) && !this.awaits(v, reader)) throw new TriageNotFoundError(`Fiche ${v.id} introuvable.`);
    if (v.stage === "hospital" && v.admitted?.kind !== "field_hospital") throw new TriageStateError("La victime est admise : l'hôpital la prend en charge.");
    throw new TriageAccessError("Cette victime est tenue par une autre équipe.");
  }

  private assertMay(v: TriageVictim, gesture: "ask_bed" | "answer_bed" | "entrust", reader: TriageReader): void {
    if (this.gesturesOf(v, reader).includes(gesture)) return;
    if (gesture === "entrust") {
      if (!isSite(reader.site, v.admitted)) this.assertKeepsVictim(v, reader);
      entrustVictim(this.state, v.id, { id: "", nom: "", recordId: "" }, this.actor(reader), this.at());
      throw new TriageAccessError("Cette victime est tenue par une autre équipe.");
    }
    if (gesture === "ask_bed") {
      this.assertKeepsVictim(v, reader);
      throw new TriageStateError(v.color === "black" ? "Un décès constaté ne s'évacue pas vers un hôpital." : "Cette victime a quitté le dispositif.");
    }
    if (this.awaits(v, reader)) throw new TriageStateError("Cette demande n'attend plus de réponse.");
    this.assertVisible(v, reader);
    throw new TriageAccessError("C'est à l'établissement sollicité de répondre.");
  }

  private assertVisible(v: TriageVictim, reader: TriageReader): void {
    const point = this.pointOf(v);
    if (point && !this.readsPoint(point, reader)) throw new TriageNotFoundError(`Fiche ${v.id} introuvable.`);
  }

  // --- vues --------------------------------------------------------------------------

  private pointView({ seeded: _seeded, ...p }: TriagePoint, reader: TriageReader): TriagePointView {
    const hidden = this.isHiddenEntry(p, reader);
    const { fieldHospitalId, ...open } = p;
    const field = hidden ? undefined : this.field(fieldHospitalId);
    const serves = field?.nom ?? (p.incidentId ? this.incidents.titleOf(p.incidentId) : undefined);
    return { ...(hidden ? open : p), name: this.nameFor(p, reader), ...(serves ? { serves } : {}), canKeep: this.keeps(p, reader) };
  }

  /** L'entrée d'un hôpital de campagne militaire, lue par un civil : ses victimes comptent dans l'opération, l'hôpital reste tu. */
  private isHiddenEntry(p: TriagePoint, reader: TriageReader): boolean {
    return !!p.fieldHospitalId && !reader.sees("field_hospital", p.fieldHospitalId);
  }

  private nameFor(p: TriagePoint, reader: TriageReader): string {
    return this.isHiddenEntry(p, reader) ? HIDDEN_ENTRY : p.name;
  }

  private victimView(v: TriageVictim, reader: TriageReader, hidden: ReadonlySet<string>): TriageVictimView {
    const { seeded: _seeded, military, bed, admitted, refusals, body, ...card } = v;
    const point = this.pointOf(v);
    // Un compte civil suit la victime ; l'établissement militaire qui la reçoit n'a pour lui ni nom ni numéro.
    const unseen = !!body && !reader.sees("morgue", body.id);
    const said = (nom: string): string => (unseen && nom === body.nom ? HIDDEN_MORGUE : hidden.has(nom) ? HIDDEN_SITE : nom);
    const told = <T extends SiteRef>(site: T): T => (reader.sees(site.kind, site.id) ? site : { ...site, id: "", nom: HIDDEN_SITE });
    return {
      ...card,
      destination: said(v.destination),
      ...(military && !reader.civil ? { military } : {}),
      ...(bed ? { bed: told(bed) } : {}),
      ...(admitted ? { admitted: told(admitted) } : {}),
      ...(body ? { body: unseen ? { id: "", nom: HIDDEN_MORGUE, recordId: "" } : body } : {}),
      ...(refusals ? { refusals: refusals.map(told) } : {}),
      history: v.history.map((e) => ({ ...e, ...(e.destination ? { destination: said(e.destination) } : {}) })),
      pointName: point ? this.nameFor(point, reader) : "",
      ...(point?.incidentId ? { incidentId: point.incidentId } : {}),
      gestures: this.gesturesOf(v, reader),
    };
  }

  // --- interne ---------------------------------------------------------------------------

  private ranked(v: TriageVictim, reader?: TriageReader): BedOption[] {
    const point = this.pointOf(v);
    const field = this.field(v.admitted?.kind === "field_hospital" ? v.admitted.id : point?.fieldHospitalId);
    const ll = field?.ll ?? (point?.incidentId ? this.incidents.positionOf(point.incidentId) : undefined);
    const origin: BedOrigin = { ...(ll ? { ll } : {}), ...(field?.parentId ? { parentId: field.parentId } : {}) };
    return rankBeds(v, origin, this.beds.sites().filter((s) => !reader || reader.sees(s.kind, s.id)));
  }

  private victimOf(id: string): TriageVictim {
    const v = this.state.victims.find((x) => x.id === id);
    if (!v) throw new TriageNotFoundError(`Fiche ${id} introuvable.`);
    return v;
  }

  private tell(step: "asked" | "accepted" | "refused" | "withdrawn" | "departed", v: TriageVictim, reader: TriageReader, more: { reason?: string; next?: string } = {}): void {
    if (v.bed) this.events.bed({ step, victim: v, bed: v.bed, actor: this.actor(reader), ...more });
  }

  private actor(reader: TriageReader): TriageActor {
    return { username: reader.username, name: this.directory.nameOf(reader.username) || reader.username };
  }

  private at(): string {
    return this.clock.now().toISOString();
  }

  private counts(): Map<string, TriageCount> {
    const served = new Map(this.state.points.map((p) => [p.id, this.placed(p).incidentId]));
    return triageCounts(this.state, (pointId) => served.get(pointId));
  }

  /** Les lits et les bilans suivent les fiches : on ne tient pas deux comptes. */
  private commit(next: TriageState): void {
    const [before, after] = [occupiedBeds(this.state), occupiedBeds(next)];
    this.state = next;
    this.store.save(next);
    this.beds.setReserved(reservedBeds(next));
    this.incidents.count(this.counts());
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      const delta = (after.get(key) ?? 0) - (before.get(key) ?? 0);
      const [kind, id] = key.split(":") as [BedSiteKind, string];
      if (delta !== 0) this.beds.shift(kind, id, delta);
    }
    this.events.changed();
  }
}
