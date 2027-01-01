// ============================================================================
// IRIS — le tableau ORSEC : activation du plan, organisation, permanence et
// main courante des décisions
//
// Règles pures, sans NestJS ni stockage. Le niveau, le bilan et les moyens
// affichés sur le tableau ne sont PAS ici : ils viennent de leurs sources
// (niveau d'alerte, incidents, unités, hôpitaux, abris). Ce module tient ce
// que seuls les opérateurs peuvent dire : qui commande, qui est de
// permanence, ce qui a été décidé et quand le plan a été déclenché.
//
// La main courante est en AJOUT SEUL : une décision consignée ne se modifie
// ni ne s'efface. Une erreur se corrige par une nouvelle entrée, comme sur
// un registre papier. L'activation et la levée du plan s'y inscrivent
// d'elles-mêmes.
// ============================================================================

/** Qui agit : le compte de la session, jamais un nom saisi dans la requête. */
export interface OrsecActor {
  /** Matricule du compte. */
  username: string;
  /** Nom affiché au moment de l'acte (grade et nom). */
  name: string;
}

/**
 * L'échelon où se tient une fonction de l'organigramme (ADR 0084) : la chaîne
 * militaire, COIA, PC FAR, PC tactique, et la chaîne civile qui collabore,
 * Ministère de l'Intérieur, Wali, PC opérationnel.
 */
export const ORSEC_ECHELONS = ["coia", "far", "pct", "interieur", "wali", "pco"] as const;
export type OrsecEchelon = (typeof ORSEC_ECHELONS)[number];

/** Une fonction tenue par une personne (organigramme ou permanence). */
export interface OrsecPost {
  id: string;
  /** La fonction (« Directeur des opérations de secours »). */
  role: string;
  /** Qui la tient (« Gén. R. Alaoui »), en texte libre. */
  name: string;
  /** Où la placer dans la chaîne de commandement ; absent pour une fonction hors chaîne, et dans la permanence. */
  echelon?: OrsecEchelon;
}

/** Ce qu'un plan du registre inscrit de lui-même : son déclenchement, une action faite ou décochée, sa levée (ADR 0020, 0084). */
export type OrsecPlanEntryKind = "plan_activation" | "plan_stand_down" | "plan_action" | "plan_action_undone";

/** Nature d'une entrée de la main courante : une décision, le déclenchement ou la levée du plan ORSEC, ou ce que fait un plan du registre. */
export type OrsecEntryKind = "decision" | "activation" | "stand_down" | OrsecPlanEntryKind;
export const ORSEC_ENTRY_KINDS: readonly OrsecEntryKind[] = ["decision", "activation", "stand_down", "plan_activation", "plan_stand_down", "plan_action", "plan_action_undone"];

/** Une entrée de la main courante. */
export interface OrsecEntry {
  id: string;
  kind: OrsecEntryKind;
  /** Horodatage serveur (ISO 8601). */
  at: string;
  /** Matricule de l'auteur. */
  author: string;
  /** Nom de l'auteur au moment de l'entrée. */
  authorName: string;
  /**
   * Texte de la décision ; pour un plan du registre, sa référence et son nom
   * (« PL-9 · Plan Inondation ») ; vide pour le plan ORSEC (l'écran le nomme).
   */
  text: string;
}

/** Le plan est-il déclenché, depuis quand, par qui. */
export interface OrsecActivation {
  active: boolean;
  /** Dernier changement d'état (ISO 8601) ; absent si le plan n'a jamais été déclenché. */
  since?: string;
  by?: string;
  byName?: string;
}

/** L'état tenu par le module. */
export interface OrsecState {
  activation: OrsecActivation;
  organisation: OrsecPost[];
  duty: OrsecPost[];
  /** Main courante, de la plus ancienne à la plus récente. */
  journal: OrsecEntry[];
  /** Compteur des identifiants attribués (jamais réutilisés). */
  seq: number;
}

export const ORSEC_LIMITS = {
  /** Fonctions au plus dans l'organigramme comme dans la permanence. */
  posts: 30,
  roleChars: 120,
  nameChars: 120,
  decisionMinChars: 3,
  decisionChars: 1000,
  /** Entrées gardées dans la main courante ; les plus anciennes sortent au-delà. */
  journal: 2000,
} as const;

export function emptyOrsecState(): OrsecState {
  return { activation: { active: false }, organisation: [], duty: [], journal: [], seq: 0 };
}

/** Une saisie refusée : ce qui ne va pas, en une phrase. */
export class OrsecValidationError extends Error {}

/** Le geste n'a pas de sens dans l'état présent (déclencher un plan déjà déclenché). */
export class OrsecStateError extends Error {}

const isEchelon = (v: unknown): v is OrsecEchelon => (ORSEC_ECHELONS as readonly unknown[]).includes(v);

/** Espaces de tête et de queue retirés, blancs internes ramenés à un seul. */
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Valide et normalise une liste de fonctions. Les identifiants connus sont
 * gardés (une ligne modifiée reste la même ligne) ; une ligne nouvelle en
 * reçoit un.
 */
export function normalisePosts(
  input: readonly { id?: string; role: string; name: string; echelon?: string }[],
  known: readonly OrsecPost[],
  nextId: () => string,
): OrsecPost[] {
  if (input.length > ORSEC_LIMITS.posts) throw new OrsecValidationError(`${ORSEC_LIMITS.posts} fonctions au plus.`);
  const ids = new Set(known.map((p) => p.id));
  const seen = new Set<string>();
  return input.map((p, i) => {
    const role = clean(p.role ?? "");
    const name = clean(p.name ?? "");
    if (!role || !name) throw new OrsecValidationError(`Ligne ${i + 1} : la fonction et le nom sont requis.`);
    if (role.length > ORSEC_LIMITS.roleChars || name.length > ORSEC_LIMITS.nameChars) {
      throw new OrsecValidationError(`Ligne ${i + 1} : ${ORSEC_LIMITS.roleChars} caractères au plus par champ.`);
    }
    if (p.echelon !== undefined && !isEchelon(p.echelon)) throw new OrsecValidationError(`Ligne ${i + 1} : échelon inconnu.`);
    const keep = p.id && ids.has(p.id) && !seen.has(p.id) ? p.id : nextId();
    seen.add(keep);
    return { id: keep, role, name, ...(p.echelon ? { echelon: p.echelon } : {}) };
  });
}

/** Valide le texte d'une décision. */
export function decisionText(input: string): string {
  const text = (input ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < ORSEC_LIMITS.decisionMinChars) throw new OrsecValidationError("La décision est trop courte.");
  if (text.length > ORSEC_LIMITS.decisionChars) throw new OrsecValidationError(`${ORSEC_LIMITS.decisionChars} caractères au plus.`);
  return text;
}

/** Ajoute une entrée, en gardant la main courante dans sa limite. */
export function appendEntry(journal: readonly OrsecEntry[], entry: OrsecEntry): OrsecEntry[] {
  const next = [...journal, entry];
  return next.length > ORSEC_LIMITS.journal ? next.slice(next.length - ORSEC_LIMITS.journal) : next;
}

/** Déclenche ou lève le plan : l'état change, et la main courante le dit. */
export function setActivation(state: OrsecState, active: boolean, actor: OrsecActor, at: string, id: string): OrsecState {
  if (state.activation.active === active) {
    throw new OrsecStateError(active ? "Le plan ORSEC est déjà déclenché." : "Le plan ORSEC n'est pas déclenché.");
  }
  const entry: OrsecEntry = { id, kind: active ? "activation" : "stand_down", at, author: actor.username, authorName: actor.name, text: "" };
  return {
    ...state,
    activation: { active, since: at, by: actor.username, byName: actor.name },
    journal: appendEntry(state.journal, entry),
  };
}

/**
 * Inscrit ce que fait un plan du registre. Le texte est la référence et le nom
 * du plan, suivis de l'action quand c'en est une.
 */
export function planEntry(state: OrsecState, kind: OrsecPlanEntryKind, label: string, actor: OrsecActor, at: string, id: string): OrsecState {
  const text = clean(label).slice(0, ORSEC_LIMITS.decisionChars);
  if (!text) throw new OrsecValidationError("Le plan doit être nommé.");
  const entry: OrsecEntry = { id, kind, at, author: actor.username, authorName: actor.name, text };
  return { ...state, journal: appendEntry(state.journal, entry) };
}

/** Relit un état enregistré : ce qui est illisible est écarté, jamais inventé. */
export function restoreOrsecState(raw: unknown): OrsecState {
  const base = emptyOrsecState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<OrsecState>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const posts = (v: unknown): OrsecPost[] =>
    Array.isArray(v)
      ? v
          .filter((p): p is OrsecPost => !!p && typeof p === "object" && typeof (p as OrsecPost).id === "string")
          .map((p) => ({ id: p.id, role: str(p.role), name: str(p.name), ...(isEchelon(p.echelon) ? { echelon: p.echelon } : {}) }))
          .filter((p) => p.role && p.name)
      : [];
  const kinds = ORSEC_ENTRY_KINDS;
  const journal: OrsecEntry[] = Array.isArray(r.journal)
    ? r.journal
        .filter((e): e is OrsecEntry => !!e && typeof e === "object" && typeof e.id === "string" && kinds.includes(e.kind) && typeof e.at === "string")
        .map((e) => ({ id: e.id, kind: e.kind, at: e.at, author: str(e.author), authorName: str(e.authorName), text: str(e.text) }))
    : [];
  const a = (r.activation ?? {}) as Partial<OrsecActivation>;
  const activation: OrsecActivation = {
    active: a.active === true,
    ...(typeof a.since === "string" ? { since: a.since } : {}),
    ...(typeof a.by === "string" ? { by: a.by } : {}),
    ...(typeof a.byName === "string" ? { byName: a.byName } : {}),
  };
  const organisation = posts(r.organisation);
  const duty = posts(r.duty);
  // Le compteur ne repart jamais sous un identifiant déjà attribué.
  const used = [...organisation, ...duty, ...journal].map((x) => Number(/^O-(\d+)$/.exec(x.id)?.[1] ?? 0));
  const saved = typeof r.seq === "number" && Number.isFinite(r.seq) && r.seq >= 0 ? Math.floor(r.seq) : 0;
  return { activation, organisation, duty, journal, seq: Math.max(saved, ...used) };
}
