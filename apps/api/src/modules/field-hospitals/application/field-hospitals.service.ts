// ============================================================================
// IRIS — cas d'usage des hôpitaux de campagne
//
// Lire le réseau des hôpitaux de campagne ouverts (carte, Hospinet, capacité,
// assistant) ; lire ceux d'un établissement, repliés compris, avec leur
// historique ; en déployer un ; le modifier (champs, occupation, état) ; le
// retirer.
//
// L'auteur d'un geste est le compte de la session (nom relu dans le registre
// des comptes), l'heure celle du serveur : rien de cela ne vient de la
// requête. Les droits et le cantonnement d'un Responsable Hôpital à SON
// établissement sont tenus par les gardes de la route ; ce que le compte peut
// faire est redit à l'écran (`canDeploy`, `canEdit`, `canRemove`).
//
// Tout se fait sans attente entre la vérification et l'écriture : deux
// déploiements simultanés du même nom ne passent pas tous les deux.
// ============================================================================
import { Inject, Injectable } from "@nestjs/common";
import type { FieldFacts } from "@/modules/domain/domain.service";
import type { CareSpecialty } from "@/modules/field-hospitals/domain/care-specialties";
import {
  FIELD_LIMITS,
  FieldConflictError,
  FieldNotFoundError,
  FieldValidationError,
  STANDALONE,
  compareFieldHospitals,
  deployFieldHospital,
  forgetIncident,
  readFieldInput,
  removeFieldHospital,
  updateFieldHospital,
  type FieldContext,
  type FieldHospitalRecord,
  type FieldInput,
  type FieldKind,
  type FieldLead,
  type FieldState,
} from "@/modules/field-hospitals/domain/field-hospital";
import {
  FIELD_CLOCK,
  FIELD_DIRECTORY,
  FIELD_EVENTS,
  FIELD_PARENTS,
  FIELD_STORE,
  type FieldClock,
  type FieldDirectory,
  type FieldEvents,
  type FieldParent,
  type FieldParents,
  type FieldStore,
} from "@/modules/field-hospitals/ports/field-hospitals.ports";

/** Un hôpital de campagne ouvert, tel que le réseau le montre (sans historique). */
export interface FieldHospital {
  id: string;
  /** Établissement de rattachement ; vide pour un hôpital de campagne autonome. */
  hid: string;
  nom: string;
  kind: FieldKind;
  cap: number;
  occ: number;
  /** Lits réservés pour des blessés en route ou prêts à partir (ADR 0048). */
  reserved: number;
  /** Articles de son stock à court : épuisés, ou sous leur seuil (ADR 0056). */
  short: number;
  statut: "op" | "partial";
  /** Position [longitude, latitude]. */
  ll: [number, number];
  /** Spécialités de soins assurées (ADR 0035). */
  specialties: CareSpecialty[];
  /** Directeur désigné (ADR 0035) ; absent tant que personne ne l'est. */
  lead?: FieldLead;
  /** L'opération servie (ADR 0049), quand ce compte la voit. */
  incidentId?: string;
  /** Il sert une opération que ce compte ne voit pas. */
  incidentElsewhere?: boolean;
  deployedAt: string;
  reportedAt: string;
}

/** Une fiche complète, telle que l'écran de gestion la reçoit : sans le marqueur de démonstration. */
export interface FieldHospitalView extends Omit<FieldHospitalRecord, "seeded"> {
  /** Lits réservés pour des blessés en route ou prêts à partir (ADR 0048). */
  reserved: number;
  /** Articles de son stock à court : épuisés, ou sous leur seuil (ADR 0056). */
  short: number;
  /** Il sert une opération que ce compte ne voit pas (ADR 0049). */
  incidentElsewhere?: boolean;
  /**
   * Ce compte tient la fiche : lits, occupation, position, spécialités. Faux
   * quand elle a son responsable et que ce n'est pas lui (ADR 0048) : les
   * autres la replient, la rouvrent ou lui désignent un directeur.
   */
  canKeep: boolean;
}

/** Ce que le compte peut faire sur les hôpitaux de campagne de cet établissement. */
export interface FieldRights {
  canDeploy: boolean;
  canEdit: boolean;
  canRemove: boolean;
}

/** Les hôpitaux de campagne d'un établissement — ou les autonomes (`hospitalId` vide). */
export interface FieldBoardView extends FieldRights {
  hospitalId: string;
  hospitalName: string;
  /** Proposés pour un nouveau déploiement : le réseau et la position de l'établissement. */
  defaultKind: FieldKind;
  defaultLl: [number, number];
  /** Ouverts d'abord, repliés ensuite ; puis par nom. */
  fieldHospitals: FieldHospitalView[];
}

/**
 * UN hôpital de campagne, rattaché ou autonome : ce qu'ouvre son responsable
 * (ADR 0040), sans la liste des autres hôpitaux de campagne de l'établissement.
 */
export interface FieldRecordView {
  field: FieldHospitalView;
  /** Nom de l'établissement de rattachement ; vide pour un autonome. */
  hospitalName: string;
  canEdit: boolean;
  /** Retirer une fiche saisie par erreur. */
  canRemove: boolean;
}

/** Le compte qui lit ou agit, et ce qu'il peut faire sur CET établissement. */
export interface FieldReader extends FieldRights {
  username: string;
  /** Cet hôpital de campagne est-il tenu par ce compte ? */
  keeps: (fieldId: string) => boolean;
}

/** Un hôpital de campagne autonome se propose au réseau militaire, au centre du Royaume : le point se pose sur la carte. */
const STANDALONE_KIND: FieldKind = "mil_field";
const STANDALONE_LL: [number, number] = [-7.09, 31.79];

/** L'opération que sert un hôpital de campagne ouvert ; replié ou retiré, il n'en sert plus. */
const servedBy = (h: FieldHospitalRecord | undefined): string | undefined => (h && h.statut !== "closed" ? h.incidentId || undefined : undefined);

@Injectable()
export class FieldHospitalsService {
  private state: FieldState;
  /** Tenus par le registre des blessés, jamais enregistrés ici. */
  private reserved: ReadonlyMap<string, number> = new Map();
  /** Tenus par son stock, jamais enregistrés ici. */
  private short: ReadonlyMap<string, number> = new Map();
  private readonly removals: ((fieldId: string) => void)[] = [];

  constructor(
    @Inject(FIELD_STORE) private readonly store: FieldStore,
    @Inject(FIELD_DIRECTORY) private readonly directory: FieldDirectory,
    @Inject(FIELD_PARENTS) private readonly parents: FieldParents,
    @Inject(FIELD_EVENTS) private readonly events: FieldEvents,
    @Inject(FIELD_CLOCK) private readonly clock: FieldClock,
  ) {
    this.state = store.load();
  }

  /** Les hôpitaux de campagne ouverts de toute la station, par nom. */
  network(): FieldHospital[] {
    return this.state.hospitals
      .filter((h): h is FieldHospitalRecord & { statut: "op" | "partial" } => h.statut !== "closed")
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
      .map((h) => ({
        id: h.id,
        hid: h.hid,
        nom: h.nom,
        kind: h.kind,
        cap: h.cap,
        occ: h.occ,
        reserved: this.reserved.get(h.id) ?? 0,
        short: this.short.get(h.id) ?? 0,
        statut: h.statut,
        ll: h.ll,
        specialties: h.specialties,
        ...(h.lead ? { lead: h.lead } : {}),
        ...(h.incidentId ? { incidentId: h.incidentId } : {}),
        deployedAt: h.deployedAt,
        reportedAt: h.reportedAt,
      }));
  }

  /** Les hôpitaux de campagne qui ont un directeur désigné, repliés compris (ADR 0035). */
  leads(): { id: string; lead: FieldLead }[] {
    return this.state.hospitals.filter((h) => h.lead).map((h) => ({ id: h.id, lead: h.lead as FieldLead }));
  }

  /** Ce que le reste de la station doit savoir de chaque hôpital de campagne, repliés compris : où, de quel réseau, avec quelle charge. */
  facts(): FieldFacts[] {
    return this.state.hospitals.map(({ id, nom, hid, kind, ll, cap, occ, statut, incidentId }) => ({ id, nom, hid, kind, ll, cap, occ, open: statut !== "closed", ...(incidentId ? { incidentId } : {}) }));
  }

  /** Les hôpitaux de campagne qui servent une opération (ADR 0049). */
  serving(incidentId: string): string[] {
    return this.state.hospitals.filter((h) => h.incidentId === incidentId).map((h) => h.id);
  }

  /** Une opération supprimée : ceux qui la servaient restent, sans opération. */
  forgetIncident(incidentId: string): void {
    const hids = [...new Set(this.state.hospitals.filter((h) => h.incidentId === incidentId).map((h) => h.hid))];
    if (hids.length === 0) return;
    this.state = forgetIncident(this.state, incidentId);
    this.store.save(this.state);
    this.events.changed(hids);
  }

  board(hid: string, reader: FieldReader): FieldBoardView {
    const parent = this.parent(hid);
    return {
      hospitalId: parent.id,
      hospitalName: parent.name,
      defaultKind: parent.fieldKind,
      defaultLl: parent.ll,
      fieldHospitals: this.state.hospitals.filter((h) => h.hid === parent.id).sort(compareFieldHospitals).map((h) => this.card(h, reader)),
      canDeploy: reader.canDeploy,
      canEdit: reader.canEdit,
      canRemove: reader.canRemove,
    };
  }

  deploy(hid: string, input: FieldInput, reader: FieldReader): FieldBoardView {
    const parent = this.parent(hid);
    const fields = readFieldInput(input);
    const { state } = deployFieldHospital(this.state, parent.id, fields, { ...this.context(reader), defaultKind: parent.fieldKind });
    this.commit(state, parent.id, reader.username);
    return this.board(hid, reader);
  }

  update(hid: string, fieldId: string, input: FieldInput, reader: FieldReader): FieldBoardView {
    this.parent(hid);
    this.fieldOf(hid, fieldId);
    const fields = readFieldInput(input);
    if (Object.keys(fields).length === 0) throw new FieldValidationError("Rien à modifier.");
    if (fields.statut === "closed") this.assertExpectsNobody(fieldId);
    const before = this.state;
    const { state } = updateFieldHospital(this.state, fieldId, fields, this.context(reader));
    if (state !== before) this.commit(state, hid, reader.username);
    return this.board(hid, reader);
  }

  remove(hid: string, fieldId: string, reader: FieldReader): FieldBoardView {
    this.parent(hid);
    this.fieldOf(hid, fieldId);
    this.assertExpectsNobody(fieldId);
    this.commit(removeFieldHospital(this.state, fieldId), hid, reader.username);
    for (const forget of this.removals) forget(fieldId);
    return this.board(hid, reader);
  }

  // --- autonomes : sans établissement de rattachement (ADR 0034) ---------------------

  /** Les hôpitaux de campagne autonomes, repliés compris. */
  standaloneBoard(reader: FieldReader): FieldBoardView {
    return {
      hospitalId: STANDALONE,
      hospitalName: "",
      defaultKind: STANDALONE_KIND,
      defaultLl: STANDALONE_LL,
      fieldHospitals: this.state.hospitals.filter((h) => h.hid === STANDALONE).sort(compareFieldHospitals).map((h) => this.card(h, reader)),
      canDeploy: reader.canDeploy,
      canEdit: reader.canEdit,
      canRemove: reader.canRemove,
    };
  }

  deployStandalone(input: FieldInput, reader: FieldReader): FieldBoardView {
    const fields = readFieldInput(input);
    const { state } = deployFieldHospital(this.state, STANDALONE, fields, { ...this.context(reader), defaultKind: STANDALONE_KIND });
    this.commit(state, STANDALONE, reader.username);
    return this.standaloneBoard(reader);
  }

  updateStandalone(fieldId: string, input: FieldInput, reader: FieldReader): FieldBoardView {
    this.fieldOf(STANDALONE, fieldId);
    const fields = readFieldInput(input);
    if (Object.keys(fields).length === 0) throw new FieldValidationError("Rien à modifier.");
    if (fields.statut === "closed") this.assertExpectsNobody(fieldId);
    const before = this.state;
    const { state } = updateFieldHospital(this.state, fieldId, fields, this.context(reader));
    if (state !== before) this.commit(state, STANDALONE, reader.username);
    return this.standaloneBoard(reader);
  }

  removeStandalone(fieldId: string, reader: FieldReader): FieldBoardView {
    this.fieldOf(STANDALONE, fieldId);
    this.assertExpectsNobody(fieldId);
    this.commit(removeFieldHospital(this.state, fieldId), STANDALONE, reader.username);
    for (const forget of this.removals) forget(fieldId);
    return this.standaloneBoard(reader);
  }

  // --- une seule fiche, pour son responsable (ADR 0040) ------------------------------

  record(fieldId: string, reader: FieldReader): FieldRecordView {
    const h = this.state.hospitals.find((x) => x.id === fieldId);
    if (!h) throw new FieldNotFoundError(`Hôpital de campagne ${fieldId} introuvable.`);
    return {
      field: this.card(h, reader),
      hospitalName: h.hid === STANDALONE ? "" : (this.parents.find(h.hid)?.name ?? ""),
      canEdit: reader.canEdit,
      canRemove: reader.canRemove,
    };
  }

  /** L'établissement de rattachement ; vide pour un autonome ou une fiche inconnue. */
  parentIdOf(fieldId: string): string {
    return this.state.hospitals.find((x) => x.id === fieldId)?.hid ?? STANDALONE;
  }

  updateRecord(fieldId: string, input: FieldInput, reader: FieldReader): FieldRecordView {
    const { field } = this.record(fieldId, reader);
    if (field.hid === STANDALONE) this.updateStandalone(fieldId, input, reader);
    else this.update(field.hid, fieldId, input, reader);
    return this.record(fieldId, reader);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = FIELD_LIMITS;

  // --- les lits, vus du registre des blessés (ADR 0048) --------------------------------

  setReserved(counts: ReadonlyMap<string, number>): void {
    const changed = this.state.hospitals.filter((h) => (counts.get(h.id) ?? 0) !== (this.reserved.get(h.id) ?? 0));
    this.reserved = counts;
    if (changed.length > 0) this.events.changed([...new Set(changed.map((h) => h.hid))]);
  }

  /** Des blessés arrivent ou repartent : l'occupation suit, sans valoir déclaration. */
  shift(id: string, delta: number): void {
    const h = this.state.hospitals.find((x) => x.id === id);
    if (!h) return;
    const occ = Math.min(h.cap, Math.max(0, h.occ + delta));
    this.commit({ ...this.state, hospitals: this.state.hospitals.map((x) => (x.id === id ? { ...h, occ, updatedAt: this.clock.now().toISOString() } : x)) }, h.hid);
  }

  // --- le stock, tenu par son module (ADR 0056) ---------------------------------------

  /** Ouvert, replié, ou inconnu. */
  openOf(fieldId: string): boolean | undefined {
    const h = this.state.hospitals.find((x) => x.id === fieldId);
    return h && h.statut !== "closed";
  }

  /** Quand il a été déployé. */
  deployedAtOf(fieldId: string): string | undefined {
    return this.state.hospitals.find((x) => x.id === fieldId)?.deployedAt;
  }

  /** Le stock d'un hôpital de campagne a changé : les postes qui le regardent relisent sa fiche. */
  setShort(counts: ReadonlyMap<string, number>, fieldId: string | null): void {
    this.short = counts;
    if (fieldId) this.events.changed([this.parentIdOf(fieldId)]);
  }

  /** Ce qui dépend d'une fiche part avec elle. */
  onRemoval(forget: (fieldId: string) => void): void {
    this.removals.push(forget);
  }

  // --- interne ---------------------------------------------------------------------

  private card({ seeded: _seeded, ...h }: FieldHospitalRecord, reader: FieldReader): FieldHospitalView {
    return { ...h, reserved: this.reserved.get(h.id) ?? 0, short: this.short.get(h.id) ?? 0, canKeep: reader.canEdit && reader.keeps(h.id) };
  }

  /** On ne replie pas, et on ne retire pas, un hôpital de campagne qui attend des blessés. */
  private assertExpectsNobody(id: string): void {
    const n = this.reserved.get(id) ?? 0;
    if (n > 0) throw new FieldConflictError(`${n} lit${n > 1 ? "s" : ""} y ${n > 1 ? "sont réservés" : "est réservé"} pour des blessés : rendez-les d'abord.`);
  }

  private parent(hid: string): FieldParent {
    const parent = this.parents.find(hid);
    if (!parent) throw new FieldNotFoundError(`Établissement ${hid} introuvable.`);
    return parent;
  }

  /** La fiche doit être rattachée à l'établissement de la route : sinon, pour ce chemin, elle n'existe pas. */
  private fieldOf(hid: string, fieldId: string): FieldHospitalRecord {
    const h = this.state.hospitals.find((x) => x.id === fieldId && x.hid === hid);
    if (!h) throw new FieldNotFoundError(hid === STANDALONE ? `Hôpital de campagne autonome ${fieldId} introuvable.` : `Hôpital de campagne ${fieldId} introuvable pour l'établissement ${hid}.`);
    return h;
  }

  private context(reader: FieldReader): FieldContext {
    return {
      at: this.clock.now().toISOString(),
      actor: { username: reader.username, name: this.directory.nameOf(reader.username) || reader.username },
    };
  }

  private commit(state: FieldState, hid: string, by = ""): void {
    const before = this.state.hospitals;
    this.state = state;
    this.store.save(state);
    this.events.changed([hid]);
    const now = new Map(state.hospitals.map((h) => [h.id, h]));
    const known = new Map(before.map((h) => [h.id, h]));
    for (const id of new Set([...known.keys(), ...now.keys()])) {
      const [was, is] = [servedBy(known.get(id)), servedBy(now.get(id))];
      if (was !== is) this.events.served({ id, name: (now.get(id) ?? known.get(id))!.nom }, was, is, by);
    }
  }
}
