// ============================================================================
// IRIS — où est cet onglet : dans le réel, ou dans un exercice (ADR 0060)
//
// Un exercice est un monde à part, que l'API sert sous `/api/exercise-world`
// avec un jeton qui ne vaut que là. L'onglet y entre en mettant sa session
// réelle de côté, et la reprend telle quelle en sortant. Tout vit dans
// `sessionStorage` : deux onglets peuvent être l'un dans le réel, l'autre dans
// l'exercice. Entrer et sortir rechargent la page : aucune donnée d'un monde
// ne reste en mémoire dans l'autre.
// ============================================================================

/** L'exercice où l'onglet est entré. */
export interface ExerciseSeat {
  id: string;
  name: string;
  /** Première entrée de l'onglet (ISO 8601) : au-delà, les alertes du réel sont « arrivées pendant l'exercice ». */
  since: string;
  /** Dernier jeton demandé (ISO 8601). */
  passAt: string;
  /** Le scénario que l'exercice joue (ADR 0108) : le bandeau y mène. */
  scenario?: { id: string; name: string } | null;
}

/** Pourquoi on est revenu au réel : dit une fois, après le rechargement. */
export type ReturnReason = "left" | "closed" | "lost";
export interface ReturnNote {
  why: ReturnReason;
  name: string;
}

const SEAT = "iris_exercice";
const REAL = "iris_reel";
const NOTE = "iris_retour";
/** Les clés de session de l'onglet, mises de côté ensemble. */
export const SESSION_KEYS = ["argos_auth", "argos_token", "argos_session_user", "argos_session_role"] as const;

/** Sous quel préfixe l'API sert l'exercice. */
export const EXERCISE_PREFIX = "/api/exercise-world";
/** Refusé si vite après être entré, on ne le serait pas moins la fois d'après : on n'insiste pas. */
const RETRY_MS = 10_000;

const store = (): Storage | null => (typeof window === "undefined" ? null : window.sessionStorage);

function read<T>(key: string): T | null {
  try {
    const raw = store()?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** L'exercice de l'onglet ; `null` dans le réel. */
export const exerciseSeat = (): ExerciseSeat | null => read<ExerciseSeat>(SEAT);

/** La base des appels : celle de la station, ou la porte de l'exercice. */
export const worldBase = (station: string): string => (exerciseSeat() ? `${station}${EXERCISE_PREFIX}` : station);

/** Le jeton du réel, gardé de côté pendant l'exercice. */
export const realToken = (): string | null => read<Record<string, string>>(REAL)?.argos_token ?? null;

/** Met la session réelle de côté et prend place dans l'exercice. L'appelant recharge la page. */
export function takeSeat(x: { id: string; name: string; scenario?: { id: string; name: string } | null }, token: string, now = new Date()): void {
  const s = store();
  if (!s) return;
  const at = now.toISOString();
  const seated = exerciseSeat();
  if (!seated) s.setItem(REAL, JSON.stringify(Object.fromEntries(SESSION_KEYS.flatMap((k) => (s.getItem(k) === null ? [] : [[k, s.getItem(k)]])))));
  const scenario = x.scenario ? { id: x.scenario.id, name: x.scenario.name } : null;
  s.setItem(SEAT, JSON.stringify({ id: x.id, name: x.name, since: seated?.since ?? at, passAt: at, scenario } satisfies ExerciseSeat));
  s.setItem("argos_token", token);
}

/** Vient-on de recevoir un jeton ? Alors en redemander un ne servirait à rien. */
export const passIsFresh = (seat: ExerciseSeat, now = new Date()): boolean => now.getTime() - new Date(seat.passAt).getTime() < RETRY_MS;

/** Quitte l'exercice et reprend la session réelle, telle qu'on l'avait laissée. L'appelant recharge la page. */
export function leaveSeat(why: ReturnReason): void {
  const s = store();
  const seat = exerciseSeat();
  if (!s || !seat) return;
  const real = read<Record<string, string>>(REAL) ?? {};
  for (const k of SESSION_KEYS) {
    if (real[k] === undefined) s.removeItem(k);
    else s.setItem(k, real[k]);
  }
  s.removeItem(SEAT);
  s.removeItem(REAL);
  s.setItem(NOTE, JSON.stringify({ why, name: seat.name } satisfies ReturnNote));
}

/** Oublie l'exercice et la session réelle : on se déconnecte des deux. */
export function clearSeat(): void {
  const s = store();
  for (const k of [SEAT, REAL, NOTE, ...SESSION_KEYS]) s?.removeItem(k);
}

/** Pourquoi on vient de revenir ; lu une seule fois. */
export function takeReturnNote(): ReturnNote | null {
  const note = read<ReturnNote>(NOTE);
  store()?.removeItem(NOTE);
  return note;
}

/** Ce que la porte de l'exercice répond quand on n'y est plus. */
export type ExerciseLoss = "exercise_closed" | "exercise_pass";

export async function lossOf(res: Response): Promise<ExerciseLoss | null> {
  if (res.status !== 401 && res.status !== 503) return null;
  try {
    const { code } = (await res.clone().json()) as { code?: string };
    if (code === "exercise_closed" || code === "exercise_pass") return code;
  } catch {
    // Pas de corps lisible : ce n'est pas la porte qui parle.
  }
  // Un 401 de l'exercice lui-même : le jeton a vécu.
  return res.status === 401 ? "exercise_pass" : null;
}
