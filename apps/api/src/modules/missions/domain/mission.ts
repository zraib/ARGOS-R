// ============================================================================
// ARGOS — cœur de domaine : la MISSION, boucle fermée d'un geste opérationnel
//
// COUCHE DOMAINE — la plus interne. Elle n'importe RIEN : ni NestJS, ni
// Drizzle, ni un DTO HTTP. Les règles métier ne peuvent pas dépendre d'un
// détail technique puisqu'elles n'ont aucun moyen de le nommer.
//
// POURQUOI UN SEUL OBJET POUR TROIS GESTES
// Engager une unité, demander un moyen et transférer une victime sont, du
// point de vue du commandement, la MÊME chose : une demande qui doit être
// acceptée, suivie de jalons, et tracée. Les modéliser séparément aurait
// triplé la machine d'états, les tests et les écrans. `kind` distingue le
// contexte, `payload` porte ce qui lui est propre — le cycle de vie, lui, est
// unique. C'est le principe du document de doctrine « La Boucle Fermée » :
// aucune action sans réponse.
//
// RÈGLE D'ACTEUR — distincte du RBAC
// Le RBAC dit qui a le droit de toucher aux missions ; le domaine dit qui a le
// droit de faire CE geste sur CETTE mission : seul le destinataire accepte ou
// refuse ; seule la fonction qui l'a émise, ou un niveau au-dessus, l'annule. Un
// compte habilité ne peut pas accepter à la place de l'unité destinataire —
// sinon la « poignée de main » ne prouve plus rien.
//
// UN ORDRE MILITAIRE NE SE REFUSE PAS (ADR 0046) : l'unité signale un
// empêchement avec son motif, et celui qui l'a affectée tranche. Une unité
// civile, ou de la Gendarmerie Royale à qui l'on demande, peut refuser.
// ============================================================================

import { commands } from "@/modules/missions/domain/chain";
import {
  MissionActorError,
  MissionTransitionError,
  MissionValidationError,
} from "@/modules/missions/domain/mission-errors";

/** Nature de la boucle. Le cycle de vie est le même pour les trois. */
export const MISSION_KINDS = ["order", "task", "resource_request"] as const;
export type MissionKind = (typeof MISSION_KINDS)[number];

/** États de la boucle. */
export const MISSION_STATES = [
  "issued",
  "accepted",
  "declined",
  "in_progress",
  "completed",
  "cancelled",
] as const;
export type MissionState = (typeof MISSION_STATES)[number];

/**
 * Jalons d'exécution. Volontairement génériques : « en route » vaut pour une
 * unité qui roule comme pour une ambulance qui transporte un blessé.
 */
export const MISSION_MILESTONES = ["en_route", "on_site", "handover"] as const;
export type MissionMilestoneKey = (typeof MISSION_MILESTONES)[number];

/**
 * Politique de transition : état courant → états atteignables. Table de
 * données plutôt que cascade de `if` — faire évoluer le cycle de vie se fait
 * ici, sans toucher au service ni aux adaptateurs (ouvert/fermé).
 */
const ALLOWED_TRANSITIONS: Readonly<Record<MissionState, readonly MissionState[]>> = {
  issued: ["accepted", "declined", "cancelled"],
  accepted: ["in_progress", "completed", "cancelled"],
  in_progress: ["completed", "cancelled"],
  declined: [],
  completed: [],
  cancelled: [],
};

/** États terminaux : plus aucune mutation n'est acceptée. */
const TERMINAL: readonly MissionState[] = ["declined", "completed", "cancelled"];

const MAX_LABEL = 200;
const MAX_REASON = 400;

/**
 * Partie prenante d'une mission. `entity` cantonne la boucle à une entité
 * précise (unité U2, hôpital H4…) et sert la portée ABAC : c'est ce champ qui
 * permet de dire « cette mission est pour VOUS » sans interroger l'annuaire.
 */
export interface Party {
  /** Rôle attendu du côté concerné (ex. « resp_unit », « pct_chef »). */
  role: string;
  /** Matricule, quand la partie est une personne nommée. */
  userId?: string;
  /** Entité concernée (identifiant d'unité, d'hôpital, d'abri, de morgue). */
  entity?: string;
}

/** Jalon franchi, horodaté et attribué. */
export interface Milestone {
  key: MissionMilestoneKey;
  at: string;
  by: string;
}

/**
 * Ce qui empêche une unité d'exécuter un ordre, et l'issue. Sans issue,
 * l'empêchement attend : celui qui l'a affectée maintient l'ordre ou relève
 * l'unité (la mission est alors annulée) ; l'unité qui reprend l'exécution le
 * lève d'elle-même.
 */
export interface Impediment {
  reason: string;
  at: string;
  by: string;
  decision?: { verdict: ImpedimentVerdict | "lifted"; note?: string; at: string; by: string };
}

/** Maintenir l'ordre, avec une consigne ; ou relever l'unité. */
export const IMPEDIMENT_VERDICTS = ["maintained", "released"] as const;
export type ImpedimentVerdict = (typeof IMPEDIMENT_VERDICTS)[number];

/** L'arrivée d'une unité sur zone, confirmée par le PC tactique (réponse 58). */
export interface Arrival {
  at: string;
  by: string;
}

/**
 * Ce qu'une unité que personne ne tient dans IRIS dit à la radio (ADR 0096),
 * dans l'ordre : elle a reçu, elle part, elle est là, elle a fini.
 */
export const RADIO_STEPS = ["accepted", "en_route", "on_site", "completed"] as const;
export type RadioStep = (typeof RADIO_STEPS)[number];

/** Une réponse reçue par radio, et le poste qui l'a notée. */
export interface RadioReport {
  step: RadioStep;
  at: string;
  by: string;
}

/** Ce qu'un compte peut faire d'une mission, à l'instant : l'écran ne montre que cela. */
export const MISSION_GESTURES = ["accept", "decline", "impede", "milestone", "complete", "decide", "cancel", "confirm_arrival", "take", "relay"] as const;
export type MissionGesture = (typeof MISSION_GESTURES)[number];

/**
 * Charge utile propre au `kind`. Union discriminée : le compilateur refuse de
 * lire un champ d'ordre sur une demande.
 */
export type MissionPayload =
  /** Affectation d'une unité à un incident : émise par le COIA ou le PC FAR. */
  | { kind: "order"; unitId: string; note?: string; etaMin?: number }
  /** Mise en œuvre d'une unité DÉJÀ affectée : sa tâche et sa zone, données par le PC tactique. */
  | { kind: "task"; unitId: string; zone?: string; note?: string; etaMin?: number }
  | { kind: "resource_request"; capability: string; urgency: "low" | "medium" | "high"; note?: string };

/**
 * Forme sérialisable — le seul format qui traverse les frontières
 * (persistance, HTTP, événements).
 */
export interface MissionSnapshot {
  id: string;
  kind: MissionKind;
  /** Incident de rattachement : TOUTE mission est ancrée à un incident. */
  incidentId: string;
  label: string;
  from: Party;
  to: Party;
  state: MissionState;
  milestones: Milestone[];
  /** Motif — obligatoire au refus et à l'annulation. */
  reason?: string;
  payload: MissionPayload;
  /** Un ordre militaire : il ne se refuse pas, il se discute par un empêchement. */
  binding?: boolean;
  /** Les empêchements signalés, le dernier à la fin. */
  impediments?: Impediment[];
  /** Le PC tactique a vu l'unité arriver. */
  arrival?: Arrival;
  /** Les réponses de l'unité notées par un poste qui l'a eue à la radio. */
  radio?: RadioReport[];
  issuedAt: string;
  /**
   * Acceptation par le destinataire (ISO 8601) : avec l'émission et les
   * jalons, elle mesure les délais d'intervention. Absente tant que la
   * mission n'est pas acceptée, et sur les missions d'avant qu'on la note.
   */
  acceptedAt?: string;
  updatedAt: string;
  /** Fait partie du jeu de démonstration ; tombe au premier geste d'un opérateur. */
  seeded?: boolean;
}

/** Données nécessaires à l'émission d'une mission. */
export interface NewMissionProps {
  id: string;
  incidentId: string;
  label: string;
  from: Party;
  to: Party;
  payload: MissionPayload;
  binding?: boolean;
}

/** Normalise et valide un champ texte obligatoire. */
function requireText(value: string | undefined, field: string, max = 120): string {
  const v = (value ?? "").trim();
  if (v.length === 0) throw new MissionValidationError(`Le champ « ${field} » est obligatoire.`);
  if (v.length > max) throw new MissionValidationError(`Le champ « ${field} » dépasse ${max} caractères.`);
  return v;
}

/** Valeur d'une liste fermée, ou erreur de validation qui la nomme. */
function requireOneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) return value as T;
  throw new MissionValidationError(`Le champ « ${field} » doit valoir ${allowed.join(", ")}.`);
}

/** Texte facultatif, borné ; absent s'il est vide. */
function optionalText(value: string | undefined, field: string, max: number): string | undefined {
  const v = (value ?? "").trim();
  if (!v) return undefined;
  if (v.length > max) throw new MissionValidationError(`Le champ « ${field} » dépasse ${max} caractères.`);
  return v;
}

/**
 * Valide la charge utile SELON SA NATURE. La requête HTTP marque tous ces
 * champs facultatifs (une seule forme pour trois natures) : sans ce contrôle,
 * un ordre sans unité ou une demande sans urgence était enregistré, et
 * le contrat annonçait des champs toujours présents qui manquaient.
 */
function requirePayload(p: MissionPayload | undefined): MissionPayload {
  const kind = p?.kind;
  if (!kind || !MISSION_KINDS.includes(kind)) {
    throw new MissionValidationError(`Nature de mission inconnue : ${String(kind)}.`);
  }
  const raw = p as Partial<Record<string, unknown>>;
  const note = optionalText(raw.note as string | undefined, "note", 400);
  if (kind === "order" || kind === "task") {
    const etaMin = raw.etaMin;
    if (etaMin !== undefined && (typeof etaMin !== "number" || !Number.isInteger(etaMin) || etaMin < 0)) {
      throw new MissionValidationError("Le champ « etaMin » doit être un nombre entier de minutes.");
    }
    const zone = kind === "task" ? optionalText(raw.zone as string | undefined, "zone", 120) : undefined;
    return {
      kind,
      unitId: requireText(raw.unitId as string | undefined, "unité", 40),
      ...(zone ? { zone } : {}),
      ...(note ? { note } : {}),
      ...(etaMin !== undefined ? { etaMin: etaMin as number } : {}),
    };
  }
  return {
    kind,
    capability: requireText(raw.capability as string | undefined, "capacité", 40),
    urgency: requireOneOf(raw.urgency, ["low", "medium", "high"] as const, "urgence"),
    ...(note ? { note } : {}),
  };
}

/** Valide une partie prenante. */
function requireParty(p: Party | undefined, field: string): Party {
  if (!p) throw new MissionValidationError(`Le champ « ${field} » est obligatoire.`);
  return {
    role: requireText(p.role, `${field}.role`, 40),
    ...(p.userId?.trim() ? { userId: p.userId.trim() } : {}),
    ...(p.entity?.trim() ? { entity: p.entity.trim() } : {}),
  };
}

/**
 * Une partie DÉSIGNE-t-elle l'acteur qui agit ? Un acteur correspond s'il est
 * nommément la partie, ou s'il tient l'entité visée avec le bon rôle.
 * L'identité nominative prime : si la partie nomme quelqu'un, seul lui agit.
 */
function partyMatches(party: Party, actor: MissionActor): boolean {
  if (party.userId) return party.userId === actor.userId;
  if (party.entity) return party.entity === actor.entity && party.role === actor.role;
  return party.role === actor.role;
}

/** Acteur d'un geste, tel que le service le construit depuis la session. */
export interface MissionActor {
  userId: string;
  role: string;
  entity?: string;
}

/**
 * Agrégat « mission ». L'état est privé : il n'évolue que par les opérations
 * ci-dessous, qui refusent toute transition interdite et tout acteur non
 * habilité.
 */
export class Mission {
  private constructor(
    private readonly _id: string,
    private readonly _kind: MissionKind,
    private readonly _incidentId: string,
    private _label: string,
    private readonly _from: Party,
    private readonly _to: Party,
    private _state: MissionState,
    private _milestones: Milestone[],
    private _reason: string | undefined,
    private readonly _payload: MissionPayload,
    private readonly _issuedAt: string,
    private _updatedAt: string,
    private _acceptedAt: string | undefined,
    private readonly _binding: boolean,
    private readonly _impediments: Impediment[],
    private _arrival: Arrival | undefined,
    private readonly _radio: RadioReport[],
  ) {}

  /** Émet une nouvelle mission à l'état « émise ». */
  static issue(props: NewMissionProps, now: Date): Mission {
    const payload = requirePayload(props.payload);
    const at = now.toISOString();
    return new Mission(
      requireText(props.id, "identifiant", 32),
      payload.kind,
      requireText(props.incidentId, "incident"),
      requireText(props.label, "objet", MAX_LABEL),
      requireParty(props.from, "émetteur"),
      requireParty(props.to, "destinataire"),
      "issued",
      [],
      undefined,
      payload,
      at,
      at,
      undefined,
      props.binding === true && (payload.kind === "order" || payload.kind === "task"),
      [],
      undefined,
      [],
    );
  }

  /**
   * Reconstitue un agrégat depuis sa forme persistée. Les invariants ne sont
   * pas rejoués : la donnée stockée a déjà été validée à l'écriture, et un
   * rejeu rendrait l'historique irrécupérable après une évolution des règles.
   */
  static restore(s: MissionSnapshot): Mission {
    return new Mission(
      s.id, s.kind, s.incidentId, s.label, s.from, s.to, s.state,
      [...s.milestones], s.reason, s.payload, s.issuedAt, s.updatedAt, s.acceptedAt,
      s.binding === true, (s.impediments ?? []).map((i) => ({ ...i })), s.arrival, (s.radio ?? []).map((r) => ({ ...r })),
    );
  }

  get id(): string {
    return this._id;
  }

  get state(): MissionState {
    return this._state;
  }

  get incidentId(): string {
    return this._incidentId;
  }

  /** La boucle est-elle close (refusée, terminée ou annulée) ? */
  get isTerminal(): boolean {
    return TERMINAL.includes(this._state);
  }

  /** États atteignables depuis l'état courant (utile à l'IHM). */
  get nextStates(): readonly MissionState[] {
    return ALLOWED_TRANSITIONS[this._state];
  }

  /** L'acteur est-il le destinataire de la mission ? */
  isFor(actor: MissionActor): boolean {
    return partyMatches(this._to, actor);
  }

  /** L'acteur est-il l'émetteur de la mission ? */
  isFrom(actor: MissionActor): boolean {
    return partyMatches(this._from, actor);
  }

  /**
   * La boucle est-elle la sienne en propre : c'est lui qu'elle nomme, ou l'entité
   * qu'il tient ? Une fonction seule ne suffit pas : chaque région a son PC
   * opérationnel, et la boucle de l'un n'est pas celle de l'autre.
   */
  names(actor: MissionActor): boolean {
    return [this._from, this._to].some((p) => !!(p.userId || p.entity) && partyMatches(p, actor));
  }

  /** L'acteur tranche-t-il sur cette mission : il l'a émise, il en tient la fonction, ou il est au-dessus ? */
  answersTo(actor: MissionActor): boolean {
    return this.isFrom(actor) || (this.concernsUnit && commands(actor.role, this._from.role));
  }

  /** Affectation ou mise en œuvre : ce qui parle d'une unité. */
  private get concernsUnit(): boolean {
    return this._kind === "order" || this._kind === "task";
  }

  /** L'empêchement qui attend une décision, s'il y en a un. */
  get pendingImpediment(): Impediment | undefined {
    const last = this._impediments[this._impediments.length - 1];
    return last && !last.decision && !this.isTerminal ? last : undefined;
  }

  /** Ce que l'unité a maintenant à dire ; rien si la mission est close, ou si un empêchement attend qu'on tranche. */
  get nextAnswer(): RadioStep | undefined {
    if (this.isTerminal || !this.concernsUnit || this.pendingImpediment) return undefined;
    if (this._state === "issued") return "accepted";
    if (this._kind === "task") return "completed";
    const passed = (key: MissionMilestoneKey) => this._milestones.some((m) => m.key === key);
    if (passed("on_site")) return "completed";
    return passed("en_route") ? "on_site" : "en_route";
  }

  /**
   * Qui note la réponse d'une unité sans compte : celui qui a donné l'ordre, sa
   * fonction, un niveau au-dessus, et le PC tactique qui l'emploie. Dire qu'une
   * AFFECTATION est finie rend l'unité : cela reste à qui l'a affectée.
   */
  private hears(actor: MissionActor, step: RadioStep, employs: boolean): boolean {
    return this.answersTo(actor) || (employs && !(this._kind === "order" && step === "completed"));
  }

  /**
   * Les gestes offerts à cet acteur. `reaches` : l'incident est dans sa portée ;
   * `silent` : aucun compte ne tient l'unité ;
   * `employs` : il met des unités en œuvre (PC tactique). Mêmes conditions que
   * les gestes eux-mêmes : l'écran ne propose rien que l'API refuserait.
   */
  gesturesFor(actor: MissionActor, { reaches, employs, silent = false }: { reaches: boolean; employs: boolean; silent?: boolean }): MissionGesture[] {
    if (this.isTerminal) return [];
    const out: MissionGesture[] = [];
    const running = this._state === "accepted" || this._state === "in_progress";
    if (this.isFor(actor)) {
      if (this._state === "issued") out.push("accept", ...(this._binding ? [] : ["decline" as const]));
      if (this.concernsUnit && (this._binding || running) && !this.pendingImpediment) out.push("impede");
      if (running) out.push("milestone", "complete");
    }
    if (this.isFrom(actor) || (reaches && this.answersTo(actor))) {
      if (this.pendingImpediment) out.push("decide");
      out.push("cancel");
      if (this._kind === "order") out.push("take");
    }
    if (reaches && employs && this._kind === "order" && running && !this._arrival) out.push("confirm_arrival");
    const answer = silent && reaches ? this.nextAnswer : undefined;
    // « Sur zone » : le PC tactique le dit en confirmant l'arrivée, il n'a pas deux boutons pour un fait.
    if (answer && this.hears(actor, answer, employs) && !(answer === "on_site" && employs)) out.push("relay");
    return out;
  }

  /** Le destinataire accuse réception et prend la mission à son compte. */
  accept(actor: MissionActor, now: Date): void {
    this.guardRecipient(actor, "accepter");
    this.moveTo("accepted", now);
    this.liftImpediment(actor, now);
    this._acceptedAt = now.toISOString();
  }

  /** Le destinataire refuse — le motif est obligatoire, c'est ce qui rend le refus exploitable. */
  decline(actor: MissionActor, reason: string, now: Date): void {
    this.guardRecipient(actor, "refuser");
    if (this._binding) {
      throw new MissionActorError(`Un ordre militaire ne se refuse pas : signalez un empêchement sur ${this._id}, celui qui a affecté l'unité tranchera.`);
    }
    this._reason = requireText(reason, "motif de refus", MAX_REASON);
    this.moveTo("declined", now);
  }

  /**
   * Le destinataire franchit un jalon. Le premier jalon fait passer la mission
   * en exécution : l'état découle du terrain, il n'est pas ressaisi à part.
   */
  reachMilestone(actor: MissionActor, key: MissionMilestoneKey, now: Date): void {
    this.guardRecipient(actor, "jalonner");
    if (!MISSION_MILESTONES.includes(key)) {
      throw new MissionValidationError(`Jalon inconnu : ${String(key)}.`);
    }
    if (this._state !== "accepted" && this._state !== "in_progress") {
      throw new MissionTransitionError(
        this._state,
        "in_progress",
        `Jalon impossible : la mission ${this._id} doit d'abord être acceptée.`,
      );
    }
    if (this._milestones.some((m) => m.key === key)) {
      throw new MissionValidationError(`Jalon « ${key} » déjà franchi sur la mission ${this._id}.`);
    }
    this._milestones.push({ key, at: now.toISOString(), by: actor.userId });
    if (this._state === "accepted") this._state = "in_progress";
    this.liftImpediment(actor, now);
    this.touch(now);
  }

  /** Le destinataire clôt la mission. */
  complete(actor: MissionActor, now: Date): void {
    this.guardRecipient(actor, "terminer");
    this.moveTo("completed", now);
  }

  /**
   * Le destinataire signale ce qui l'empêche d'exécuter. L'ordre tient tant que
   * celui qui l'a donné n'a pas tranché.
   */
  impede(actor: MissionActor, reason: string, now: Date): void {
    this.guardRecipient(actor, "signaler un empêchement sur");
    if (!this.concernsUnit) throw new MissionValidationError("Un empêchement se signale sur un ordre donné à une unité.");
    const said = requireText(reason, "motif de l'empêchement", MAX_REASON);
    this.guardOpen("issued");
    if (this.pendingImpediment) throw new MissionTransitionError(this._state, this._state, `Un empêchement attend déjà une décision sur ${this._id}.`);
    this._impediments.push({ reason: said, at: now.toISOString(), by: actor.userId });
    this.touch(now);
  }

  /** Celui qui a affecté l'unité tranche : l'ordre tient, avec une consigne, ou l'unité est relevée. */
  decide(actor: MissionActor, verdict: ImpedimentVerdict, note: string | undefined, now: Date): void {
    this.guardCommander(actor, "trancher");
    this.guardOpen("issued");
    const waiting = this.pendingImpediment;
    if (!waiting) throw new MissionTransitionError(this._state, this._state, `Aucun empêchement n'attend de décision sur ${this._id}.`);
    if (!IMPEDIMENT_VERDICTS.includes(verdict)) throw new MissionValidationError(`Décision inconnue : ${String(verdict)}.`);
    const said = verdict === "maintained" ? requireText(note, "consigne", MAX_REASON) : optionalText(note, "note", MAX_REASON);
    waiting.decision = { verdict, ...(said ? { note: said } : {}), at: now.toISOString(), by: actor.userId };
    if (verdict === "released") {
      this._reason = said ?? waiting.reason;
      this.moveTo("cancelled", now);
      return;
    }
    this.touch(now);
  }

  /**
   * Un poste note ce que l'unité lui a dit à la radio. L'étape est nommée : deux
   * postes qui notent la même réponse n'en font pas avancer deux.
   */
  relay(actor: MissionActor, step: RadioStep, employs: boolean, now: Date): void {
    if (!RADIO_STEPS.includes(step)) throw new MissionValidationError(`Réponse inconnue : ${String(step)}.`);
    if (!this.hears(actor, step, employs)) throw new MissionActorError(`Seul celui qui a émis la mission ${this._id}, ou un niveau au-dessus, peut noter cette réponse.`);
    this.guardOpen(step === "accepted" || step === "completed" ? step : "in_progress");
    if (this.nextAnswer !== step) throw new MissionTransitionError(this._state, this._state, `Cette réponse n'est plus attendue sur ${this._id}.`);
    const at = now.toISOString();
    this._radio.push({ step, at, by: actor.userId });
    if (step === "accepted") {
      this._acceptedAt = at;
      return this.moveTo("accepted", now);
    }
    if (step === "completed") return this.moveTo("completed", now);
    this._milestones.push({ key: step, at, by: actor.userId });
    this._state = "in_progress";
    this.touch(now);
  }

  /** Le PC tactique confirme l'arrivée : l'unité est sur zone, qu'elle l'ait dit ou non. */
  confirmArrival(by: string, now: Date): void {
    if (this._kind !== "order") throw new MissionValidationError("Seule l'arrivée d'une unité affectée se confirme.");
    if (this._state !== "accepted" && this._state !== "in_progress") {
      throw new MissionTransitionError(this._state, "in_progress", `Arrivée impossible à confirmer : l'unité n'a pas encore accusé réception de ${this._id}.`);
    }
    if (this._arrival) throw new MissionTransitionError(this._state, this._state, `L'arrivée est déjà confirmée sur ${this._id}.`);
    this._arrival = { at: now.toISOString(), by };
    if (!this._milestones.some((m) => m.key === "on_site")) this._milestones.push({ key: "on_site", at: now.toISOString(), by });
    this._state = "in_progress";
    this.touch(now);
  }

  /** Celui qui l'a émise, sa fonction ou un niveau au-dessus annule — motif obligatoire, comme pour un refus. */
  cancel(actor: MissionActor, reason: string, now: Date): void {
    this.guardCommander(actor, "l'annuler");
    this._reason = requireText(reason, "motif d'annulation", MAX_REASON);
    this.moveTo("cancelled", now);
  }

  /**
   * Annulation par le système (suppression de l'incident porteur, par
   * exemple). Contourne la règle d'acteur — pas la machine d'états : une
   * mission déjà close le reste.
   */
  cancelBySystem(reason: string, now: Date): void {
    this._reason = requireText(reason, "motif d'annulation", MAX_REASON);
    this.moveTo("cancelled", now);
  }

  /** L'opération est close (ADR 0061) : l'unité arrivée a fait sa mission, celle qui ne l'est pas n'a plus à venir. */
  relieve(reason: string, now: Date): "completed" | "cancelled" {
    const arrived = !!this._arrival || this._milestones.some((m) => m.key === "on_site");
    this._reason = requireText(reason, "motif de la relève", MAX_REASON);
    const to = arrived && this._state !== "issued" ? "completed" : "cancelled";
    this.moveTo(to, now);
    return to;
  }

  /** Forme sérialisable — seul format qui franchit les frontières du domaine. */
  snapshot(): MissionSnapshot {
    return {
      id: this._id,
      kind: this._kind,
      incidentId: this._incidentId,
      label: this._label,
      from: this._from,
      to: this._to,
      state: this._state,
      milestones: [...this._milestones],
      ...(this._reason ? { reason: this._reason } : {}),
      payload: this._payload,
      issuedAt: this._issuedAt,
      ...(this._acceptedAt ? { acceptedAt: this._acceptedAt } : {}),
      ...(this._binding ? { binding: true } : {}),
      ...(this._impediments.length > 0 ? { impediments: this._impediments.map((i) => ({ ...i })) } : {}),
      ...(this._arrival ? { arrival: { ...this._arrival } } : {}),
      ...(this._radio.length > 0 ? { radio: this._radio.map((r) => ({ ...r })) } : {}),
      updatedAt: this._updatedAt,
    };
  }

  /** Applique une transition en vérifiant la politique. */
  private moveTo(next: MissionState, now: Date): void {
    if (this.isTerminal) {
      throw new MissionTransitionError(
        this._state,
        next,
        `La mission ${this._id} est close ; elle n'est plus modifiable.`,
      );
    }
    if (!ALLOWED_TRANSITIONS[this._state].includes(next)) {
      throw new MissionTransitionError(this._state, next);
    }
    this._state = next;
    this.touch(now);
  }

  private guardRecipient(actor: MissionActor, geste: string): void {
    if (!this.isFor(actor)) {
      throw new MissionActorError(
        `Seul le destinataire peut ${geste} la mission ${this._id}.`,
      );
    }
  }

  private guardCommander(actor: MissionActor, geste: string): void {
    if (!this.answersTo(actor)) {
      throw new MissionActorError(`Seul celui qui a émis la mission ${this._id}, ou un niveau au-dessus, peut ${geste}.`);
    }
  }

  /** L'unité reprend l'exécution : son empêchement n'attend plus de décision. */
  private liftImpediment(actor: MissionActor, now: Date): void {
    const waiting = this.pendingImpediment;
    if (waiting) waiting.decision = { verdict: "lifted", at: now.toISOString(), by: actor.userId };
  }

  /** Une mission close n'attend plus rien de personne. */
  private guardOpen(next: MissionState): void {
    if (this.isTerminal) throw new MissionTransitionError(this._state, next, `La mission ${this._id} est close ; elle n'est plus modifiable.`);
  }

  private touch(now: Date): void {
    this._updatedAt = now.toISOString();
  }
}

/** Garde de type : la valeur est-elle un état connu ? */
export function isMissionState(v: unknown): v is MissionState {
  return typeof v === "string" && (MISSION_STATES as readonly string[]).includes(v);
}

/** Garde de type : la valeur est-elle une nature connue ? */
export function isMissionKind(v: unknown): v is MissionKind {
  return typeof v === "string" && (MISSION_KINDS as readonly string[]).includes(v);
}
