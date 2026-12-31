"use client";

// Client API ARGOS (contract-first). Le jeton porteur est lu dans sessionStorage
// (posé à la connexion). Base réglable via NEXT_PUBLIC_API_URL.
// Les types viennent de l'OpenAPI (copie de packages/api-client, tenue par
// `npm run contract:sync`) ; le client est écrit dans lib/api-client.
import createClient from "openapi-fetch";
import type { FeatureFlags, MyEntity } from "@/lib/types";
import { exerciseSeat, leaveSeat, lossOf, passIsFresh, realToken, takeSeat, worldBase } from "@/lib/exercise-seat";
import { createArgosClient, type ArgosRole, type ModuleFeature, type paths } from "@/lib/api-client";
import { toApiFeature, toWebFeatureSet, toWebRoleFeatures, type WebFeature } from "@/lib/data/users";
import type { Permissions } from "@/lib/permissions";
import type { Assignments, Role } from "@/lib/roles";

/**
 * Base de l'API. `NEXT_PUBLIC_API_URL` prime toujours ; sinon on vise le port
 * 3005 sur L'HÔTE QUI A SERVI LA PAGE. Figée à 127.0.0.1, la base désignait
 * l'appareil du LECTEUR : depuis un téléphone du réseau local, chaque appel
 * partait vers le téléphone lui-même — d'où « API injoignable » alors que le
 * serveur tournait. (Côté serveur/SSR, repli local — le navigateur recalcule.)
 *
 * `same-origin` : l'API est servie sous l'origine de la page (déploiement
 * derrière le reverse proxy, `/api/...`). La base est alors vide et les
 * chemins du client — qui portent déjà `/api` — sont relatifs : l'image web
 * ne connaît pas l'adresse de la station, et n'a pas à la connaître.
 */
function apiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured === "same-origin") return "";
  if (configured) return configured;
  return typeof window !== "undefined" ? `http://${window.location.hostname}:3005` : "http://127.0.0.1:3005";
}
const STATION_BASE = apiBase();
/** Dans un exercice, les mêmes routes, servies par le monde de l'exercice (ADR 0060). */
export const API_BASE = worldBase(STATION_BASE);
export const TOKEN_KEY = "argos_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(TOKEN_KEY);
}

/** La langue affichée, telle que la page la déclare : celle où le serveur dit pourquoi il refuse (ADR 0079). */
export const screenLang = (): string => (typeof document === "undefined" ? "" : document.documentElement.lang) || "fr";

// Purge de session sur 401 (jeton expiré/invalide) — évite de rester bloqué sur
// une coquille vide : on efface la session et on revient à l'écran de connexion.
let unauthorizedHandled = false;
export function handleUnauthorized() {
  // Dans un exercice, c'est la porte qui dit si l'on y est encore : voir `exerciseLost`.
  if (typeof window === "undefined" || unauthorizedHandled || exerciseSeat()) return;
  unauthorizedHandled = true;
  for (const k of ["argos_auth", TOKEN_KEY, "argos_session_user", "argos_session_role"]) {
    sessionStorage.removeItem(k);
  }
  window.location.assign("/");
}

/**
 * Le réel, quel que soit le monde de l'onglet : entrer dans un exercice, y
 * rentrer, savoir ce qui arrive au réel pendant qu'on s'exerce.
 */
export const station = createArgosClient({
  baseUrl: STATION_BASE,
  getToken: () => (exerciseSeat() ? realToken() : getStoredToken()),
  getLang: screenLang,
});

let leaving = false;
/** Sort de l'exercice et reprend le réel, à l'accueil. */
export function returnToReal(why: "left" | "closed" | "lost"): void {
  if (leaving || !exerciseSeat()) return;
  leaving = true;
  leaveSeat(why);
  window.location.assign("/");
}

let regaining: Promise<void> | null = null;
/**
 * L'exercice n'ouvre plus : fermé, ou la station a redémarré et les jetons
 * d'avant ne valent plus. On y rentre une fois, sans rien demander ; si la
 * station dit non, retour au réel.
 */
export async function exerciseLost(res: Response): Promise<void> {
  const seat = exerciseSeat();
  if (!seat || leaving || !(await lossOf(res))) return;
  regaining ??= (async () => {
    const again = passIsFresh(seat) ? null : await station.enterExercise(seat.id).catch(() => null);
    if (again?.data) {
      takeSeat(again.data.exercise, again.data.access_token);
      window.location.reload();
      return;
    }
    const board = await station.getExercises().catch(() => null);
    returnToReal(board?.data && board.data.open?.id !== seat.id ? "closed" : "lost");
  })();
  await regaining;
}

const client = createArgosClient({
  baseUrl: API_BASE,
  getToken: getStoredToken,
  getLang: screenLang,
  onUnauthorized: handleUnauthorized,
  onRefused: (res) => void exerciseLost(res),
});

/**
 * Les routes du contrat, sans intermédiaire : pour les deux appels dont
 * l'en-tête ou le corps se composent ici (fermeture de session, changement de
 * mot de passe avec le mot de passe actuel).
 */
const direct = createClient<paths>({ baseUrl: API_BASE });
const bearer = (token: string | null): Record<string, string> => ({ "Accept-Language": screenLang(), ...(token ? { Authorization: `Bearer ${token}` } : {}) });

/**
 * Le client d'API des écrans. Trois ajustements par rapport aux liaisons
 * générées, tous à cette frontière :
 *  - la matrice rôle → fonctionnalités entre et sort avec les clés du poste
 *    (`equip`, `hospitals`), la traduction vers les noms du serveur
 *    (`equipment`, `hospinet`) se fait ici et nulle part ailleurs ;
 *  - `changePassword` porte le mot de passe actuel quand l'écran le fournit ;
 *  - `logout` ferme la session côté serveur.
 */
export const api = {
  ...client,
  /** La matrice que tient le serveur, écrite avec les clés du poste — lisible par tout compte connecté. */
  getRoleFeatures: async () => {
    const res = await client.getRoleFeatures();
    return { ...res, data: res.data ? toWebRoleFeatures(res.data) : undefined };
  },
  /**
   * Ouvre ou ferme un module à un rôle. `feature` est la clé du poste ; le nom
   * du serveur part dans la requête. La ligne rendue est celle du rôle, avec
   * les clés du poste.
   */
  setRoleFeature: async (role: ArgosRole, feature: WebFeature | ModuleFeature, enabled: boolean) => {
    const res = await client.setRoleFeature(role, toApiFeature(feature), enabled);
    return { ...res, data: res.data ? toWebFeatureSet(role, res.data) : undefined };
  },
  /**
   * Change le mot de passe du compte connecté. `currentPassword` est exigé par
   * le serveur dès que le compte a déjà posé le sien ; au premier login (code
   * provisoire) il s'omet. Un refus porte son motif : voir `passwordRefusal`.
   */
  changePassword: async (newPassword: string, currentPassword?: string) => {
    const res = await direct.POST("/api/auth/change-password", {
      headers: bearer(getStoredToken()),
      body: currentPassword ? { newPassword, currentPassword } : { newPassword },
    });
    if (res.response.status === 401) handleUnauthorized();
    return res;
  },
  /**
   * Ferme la session côté serveur : le compte sort de la présence. Le jeton est
   * lu à l'appel — l'appelant peut l'effacer aussitôt après — et `keepalive`
   * laisse partir la requête même si la page se ferme. Un jeton déjà expiré
   * est refusé sans autre effet : il n'y a plus de session à fermer.
   */
  logout: () => direct.POST("/api/auth/logout", { headers: bearer(getStoredToken()), keepalive: true }),
  /** Dans un exercice, la session réelle attend de côté : se déconnecter la ferme aussi. */
  logoutReal: () => createClient<paths>({ baseUrl: STATION_BASE }).POST("/api/auth/logout", { headers: bearer(realToken()), keepalive: true }),
};

/** Motif d'un refus de `api.changePassword`, tel que le serveur le nomme. */
export type PasswordRefusal = "current_password_invalid" | "password_unchanged";

/**
 * Lit le motif dans le corps d'un refus de `api.changePassword` (`res.error`) :
 * mot de passe actuel absent ou faux, ou nouveau mot de passe identique au
 * secret en cours. `null` pour tout autre refus (trop court, trop d'essais).
 */
export function passwordRefusal(error: unknown): PasswordRefusal | null {
  if (typeof error !== "object" || error === null || !("code" in error)) return null;
  const { code } = error;
  return code === "current_password_invalid" || code === "password_unchanged" ? code : null;
}

export type FlagsMap = FeatureFlags;
export type RoleFeaturesMap = Record<Role, Record<string, boolean>>;
export interface SessionContext {
  flags?: FlagsMap;
  roleFeatures?: RoleFeaturesMap;
}

let contextRead: { token: string | null; result: Promise<SessionContext> } | null = null;

/**
 * Lit ce que le serveur règle pour la session : interrupteurs de module et
 * matrice rôle → fonctionnalités (clés du poste). Les deux lectures sont
 * ouvertes à tout compte connecté. Une lecture qui échoue (serveur muet,
 * refus) laisse son champ absent : l'appelant garde la valeur qu'il a et sait
 * qu'elle reste à relire. Des appels simultanés pour le même jeton partagent
 * la même lecture.
 */
export function loadSessionContext(): Promise<SessionContext> {
  const token = getStoredToken();
  if (contextRead?.token === token) return contextRead.result;
  const read = {
    token,
    result: Promise.all([
      api.getFlags().then((r) => r.data, () => undefined),
      api.getRoleFeatures().then((r) => r.data, () => undefined),
    ]).then(([flags, roleFeatures]): SessionContext => ({
      ...(flags ? { flags } : {}),
      ...(roleFeatures ? { roleFeatures } : {}),
    })),
  };
  contextRead = read;
  void read.result.finally(() => {
    if (contextRead === read) contextRead = null;
  });
  return read.result;
}

/** Ce que le compte peut faire, et ce qu'il tient. */
export interface MyAccess {
  permissions: Permissions;
  /** La portée du moment : l'entité où la session est passée y prend la clé de sa nature. */
  assignments?: Assignments;
  held: MyEntity[];
  /** Le grade et l'arme, qui se lisent devant le nom. */
  grade?: string;
}

let accessRead: { token: string; result: Promise<MyAccess | null> } | null = null;

/**
 * Le compte de la session (`/iam/me`), lu une fois par jeton : changer de rôle
 * ou d'entité émet un nouveau jeton, donc une nouvelle lecture. `null` sans
 * session ou quand le serveur n'a pas répondu — l'appel suivant relit.
 */
export function loadMyAccess(): Promise<MyAccess | null> {
  const token = getStoredToken();
  if (!token) return Promise.resolve(null);
  if (accessRead?.token === token) return accessRead.result;
  const read = {
    token,
    result: api.me().then(
      ({ data }): MyAccess | null => (data?.permissions ? { permissions: data.permissions, ...(data.scope ? { assignments: data.scope } : {}), held: data.held ?? [], grade: data.grade } : null),
      () => null,
    ),
  };
  accessRead = read;
  void read.result.then((access) => {
    if (access === null && accessRead === read) accessRead = null;
  });
  return read.result;
}

/** Permissions du rôle actif, de la même lecture. */
export const loadMyPermissions = (): Promise<Permissions> => loadMyAccess().then((a) => a?.permissions ?? null);
