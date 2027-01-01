// ============================================================================
// lib/store/slices/session.ts — session, jeton, rôle actif, drapeaux et matrice rôle→fonctionnalités
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import type {
  Lang,
  } from "@/lib/types";
import { api, getStoredToken, loadMyAccess, loadSessionContext } from "@/lib/api";
import { clearSeat, exerciseSeat } from "@/lib/exercise-seat";
import { closeShare, sharing } from "@/lib/tracking/share";
import type { Permissions } from "@/lib/permissions";
import { DEFAULT_FLAGS } from "@/lib/nav";
import { RESPONSIBILITY_OF_ROLE, isRole, type Role } from "@/lib/roles";
import { defaultRoleFeatures } from "@/lib/data/users";
import { loadLangResources } from "@/lib/i18n/loader";
import {
  THEME_KEY,
  LANG_KEY,
  AUTH_KEY,
  AI_MODEL_PREF_KEY,
  LEGACY_AI_SETTINGS_KEY,
  FLAGS_KEY,
  TOKEN_KEY,
  SESSION_USER_KEY,
  SESSION_ROLE_KEY,
  SOUNDS_KEY,
  DEFAULT_SOUNDS,
  loadAiLogFor,
  SessionUser,
  SessionInit,
  SoundPrefs,
  } from "@/lib/store/shared";

export interface SessionSlice {
  // --- session / coquille ---
  authed: boolean;
  /**
   * Vrai une fois la session de l'onglet relue (`hydratePrefs`). Avant, on ne
   * sait pas encore si quelqu'un est connecté : la coquille n'affiche ni
   * l'écran de connexion ni l'application.
   */
  prefsReady: boolean;
  /** rôle actif (pour les gardes UI) ; en multi-rôles, celui choisi à la connexion */
  role: Role;
  /** identité du compte connecté (null pour un login API/démo hors registre) */
  sessionUser: SessionUser | null;
  /** 1er login non finalisé : l'utilisateur doit poser son mot de passe */
  mustChangePassword: boolean;
  /** compte multi-rôles : l'utilisateur doit choisir un rôle pour la session */
  mustChooseRole: boolean;
  /** JWT courant (mode API) ; null en mode démo hors-ligne */
  token: string | null;
  /** true si la session provient de l'API (JWT réel), false en démo */
  apiConnected: boolean;
  /** feature flags par module (§6.15) */
  flags: Record<string, boolean>;
  // --- IAM : matrice rôle→fonctionnalités (chargée depuis l'API, pilote la nav) ---
  /** fonctionnalités (modules) autorisées par rôle — source de vérité : API */
  roleFeatures: Record<Role, Record<string, boolean>>;
  /**
   * Permissions effectives du rôle actif, telles que le serveur les résout
   * (`/iam/me`) ; `null` tant qu'elles ne sont pas lues. Le menu s'en sert pour
   * ne pas proposer un écran dont le serveur refuserait les données.
   */
  permissions: Permissions;
  // --- actions ---
  /** Ouvre la session depuis la réponse de l'API (/auth/login). */
  beginSession: (init: SessionInit) => void;
  setSession: (token: string, role: Role) => void;
  setFlags: (flags: Record<string, boolean>) => void;
  setRoleFeatures: (rf: Record<Role, Record<string, boolean>>) => void;
  /**
   * Relit au serveur les interrupteurs de module, la matrice rôle →
   * fonctionnalités et les permissions du rôle actif, et les applique. Lancée d'office à chaque ouverture de
   * session, restauration d'onglet et changement de rôle actif ; une lecture
   * qui échoue est retentée tant que la session reste ouverte.
   */
  refreshAccess: () => Promise<void>;
  /** Met à jour l'identité de session après édition du profil (nom, photo). */
  setProfile: (patch: { nom?: string; photo?: string | null }) => void;
  /** Ferme la session : le serveur est prévenu (le compte sort de la présence), puis le jeton est effacé. */
  logout: () => void;
  /** 1er login finalisé (mot de passe posé côté API) → compte actif. */
  completePasswordChange: () => void;
  skipPasswordChange: () => void;
  /** Rôle actif choisi, et l'entité tenue si le compte en a deux : nouveau jeton émis par l'API. */
  chooseRole: (token: string, role: Role, entity?: string) => void;
  /** Change de rôle, ou passe à l'autre entité du compte, SANS déconnexion (nouveau jeton). */
  switchRole: (role: Role, entity?: string) => Promise<boolean>;
  hydratePrefs: () => void;
  setFlag: (key: string, enabled: boolean) => void;
}

/**
 * Attente avant de relire ce que règle le serveur quand une lecture a échoué
 * (ms). Le dernier délai se répète : tant que la session est ouverte, les
 * valeurs par défaut du poste ne tiennent lieu de réponse que provisoirement.
 */
const ACCESS_RETRY_MS = [2_000, 5_000, 15_000, 30_000, 60_000];
let accessRetry: ReturnType<typeof setTimeout> | null = null;
/** Jeton de la dernière relecture lancée. */
let accessToken: string | null = null;

/** L'identité de session, gardée pour l'onglet : elle survit au rechargement. */
function kept(user: SessionUser): SessionUser {
  if (typeof window !== "undefined") sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
  return user;
}

/**
 * Lit les interrupteurs de module, la matrice rôle → fonctionnalités et les
 * permissions du rôle actif pour le jeton courant, et les applique. Ce qui n'a pas pu être lu garde sa valeur et
 * une nouvelle lecture est programmée.
 */
async function syncAccess(apply: (patch: (s: SessionSlice) => Partial<SessionSlice>) => void, attempt = 0): Promise<void> {
  if (accessRetry) clearTimeout(accessRetry);
  accessRetry = null;
  const token = getStoredToken();
  accessToken = token;
  if (!token) return;
  const [ctx, access] = await Promise.all([loadSessionContext(), loadMyAccess()]);
  // Session fermée ou rôle changé pendant la lecture : la réponse appartient à
  // un jeton qui n'est plus celui de l'onglet, la lecture du nouveau fait foi.
  if (getStoredToken() !== token) return;
  apply((s) => ({
    ...(ctx.flags ? { flags: ctx.flags } : {}),
    ...(ctx.roleFeatures ? { roleFeatures: ctx.roleFeatures } : {}),
    ...(access ? { permissions: access.permissions } : {}),
    // Ce que le compte tient, tel que le registre le dit aujourd'hui : une
    // réaffectation se voit au rechargement, sans se reconnecter.
    ...(access && s.sessionUser ? { sessionUser: kept({ ...s.sessionUser, assignments: access.assignments, held: access.held, grade: access.grade }) } : {}),
  }));
  if (ctx.flags && ctx.roleFeatures && access) return;
  if (accessRetry) clearTimeout(accessRetry);
  accessRetry = setTimeout(
    () => void syncAccess(apply, attempt + 1),
    ACCESS_RETRY_MS[Math.min(attempt, ACCESS_RETRY_MS.length - 1)],
  );
}

export const createSessionSlice: StateCreator<ArgosState, [], [], SessionSlice> = (set, get) => ({
  authed: false,
  prefsReady: false,
  // Démo : la session est Super Admin pour permettre la configuration de la
  // plateforme. En production, le rôle provient des claims OIDC (Keycloak).
  role: "superadmin",
  sessionUser: null,
  mustChangePassword: false,
  mustChooseRole: false,
  token: null,
  apiConnected: false,
  flags: DEFAULT_FLAGS,
  roleFeatures: defaultRoleFeatures(),
  permissions: null,
  // Ouvre la session à partir de la réponse de l'API (/auth/login). La persistance
  // se limite au jeton + à l'identité de session (aucune donnée de domaine locale).
  beginSession: (init) => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(AUTH_KEY, "1");
      sessionStorage.setItem(TOKEN_KEY, init.token);
      sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(init.sessionUser));
      sessionStorage.setItem(SESSION_ROLE_KEY, init.role);
    }
    set({
      authed: true,
      apiConnected: true,
      token: init.token,
      permissions: null,
      role: init.role,
      sessionUser: init.sessionUser,
      mustChangePassword: init.mustChangePassword,
      mustChooseRole: init.mustChooseRole,
      // Une session neuve arrive sur le globe vu de l'espace, fenêtre des
      // sections ouverte.
      launcherOpen: true,
      homeLanded: false,
      homeCamera: null,
      // Séparateur inter-comptes : CHAQUE utilisateur voit SON historique
      // Copilot (et personne d'autre). Si le compte n'a pas encore utilisé
      // le Copilot → [], c'est un chat NEUF, pas l'historique du précédent.
      aiLog: loadAiLogFor(init.sessionUser?.matricule),
    });
    void get().refreshAccess();
  },
  setSession: (token, role) => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(AUTH_KEY, "1");
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(SESSION_ROLE_KEY, role);
    }
    // Onglet restauré : la relecture de ce jeton est déjà partie
    // (`hydratePrefs`), ses permissions sont lues ou en route — elles restent.
    // Un autre jeton porte peut-être un autre rôle : les siennes sont à relire.
    const autreJeton = accessToken !== token;
    // Pas de sessionUser précisée ici : on charge l'historique du compte déjà
    // en mémoire (ou demo) pour préserver la continuité du chat en cours.
    set({
      authed: true,
      apiConnected: true,
      token,
      role,
      mustChangePassword: false,
      mustChooseRole: false,
      aiLog: loadAiLogFor(get().sessionUser?.matricule),
      ...(autreJeton ? { permissions: null } : {}),
    });
    if (autreJeton) void get().refreshAccess();
  },
  setFlags: (flags) => set({ flags }),
  setRoleFeatures: (rf) => set({ roleFeatures: rf }),
  refreshAccess: () => syncAccess(set),
  setProfile: (patch) =>
    set((s) => {
      if (!s.sessionUser) return {};
      const sessionUser: SessionUser = {
        ...s.sessionUser,
        ...(patch.nom !== undefined ? { nom: patch.nom } : {}),
        ...(patch.photo !== undefined ? { photo: patch.photo ?? undefined } : {}),
      };
      return { sessionUser: kept(sessionUser) };
    }),
  logout: () => {
    // Le serveur est prévenu tant que le jeton existe : l'appel le lit en
    // partant, avant l'effacement qui suit. Il n'est pas attendu — un serveur
    // muet ou un jeton expiré ne retiennent pas la fermeture de l'onglet.
    // La position partagée quitte la carte avec le compte.
    if (getStoredToken() && sharing()) void closeShare();
    if (getStoredToken()) void api.logout().catch(() => {});
    // Depuis un exercice, on quitte les deux mondes ; la page repart de zéro dans le réel.
    if (get().exercise) {
      void api.logoutReal().catch(() => {});
      clearSeat();
      window.location.assign("/");
      return;
    }
    if (typeof window !== "undefined") {
      sessionStorage.removeItem(AUTH_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(SESSION_USER_KEY);
      sessionStorage.removeItem(SESSION_ROLE_KEY);
    }
    // Lors d'une déconnexion : le Copilot revient à un historique NEUF.
    // L'historique du compte qui s'en va reste préservé dans sa clé dédiée
    // (ré-hydraté au prochain login du même compte).
    set({
      authed: false,
      apiConnected: false,
      token: null,
      permissions: null,
      sessionUser: null,
      mustChangePassword: false,
      mustChooseRole: false,
      aiLog: [],
      // Les données du compte qui s'en va ne restent pas à l'écran du suivant.
      quakes: [],
      quakesFeed: "idle",
      quakeAlert: null,
      quakeSelected: null,
      orsecBoard: null,
      orsecStatus: "idle",
      damageBoard: null,
      damageStatus: "idle",
      plansRegister: null,
      plansStatus: "idle",
      triageBoard: null,
      triageStatus: "idle",
      icsBoard: null,
      icsStatus: "idle",
      signalsBoard: null, pointsBoard: null, releasesBoard: null, releasesFailed: false,
      followedId: null,
      sketchesBoard: null, sketchDraft: null, sketchHabits: { color: "blue", audience: "side", incidentId: "" }, tracingsBoard: null, tracingsFailed: false, tracingDraft: null, tracingArmed: false, tracingFor: null, trackers: [],
      exercisesBoard: null, exercisesFailed: false,
      commandWindow: null,
      alertChange: null,
    });
    get().resetDomain();
  },
  // 1er login finalisé côté API (POST /auth/change-password) → compte actif.
  completePasswordChange: () => set({ mustChangePassword: false }),
  skipPasswordChange: () => set({ mustChangePassword: false }),
  chooseRole: (token, role, entity) => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(SESSION_ROLE_KEY, role);
    }
    // Les permissions du rôle quitté ne valent pas pour le nouveau : inconnues
    // jusqu'à leur relecture.
    // Le tableau ORSEC, le relevé des dommages, le registre des plans, le
    // triage et les formulaires ICS portent les droits (et la portée) du rôle
    // quitté : ils sont relus avec ceux du nouveau.
    // L'entité où l'on passe s'affiche tout de suite ; le serveur la redit à la relecture.
    const user = get().sessionUser;
    const next = user?.held?.find((h) => h.role === role && (!entity || h.id === entity));
    const kind = RESPONSIBILITY_OF_ROLE[role];
    set({
      ...(user && next && kind ? { sessionUser: kept({ ...user, assignments: { ...user.assignments, [kind]: next.id } }) } : {}),
      myRequests: null,
      token, role, mustChooseRole: false, permissions: null,
      orsecBoard: null, orsecStatus: "idle", damageBoard: null, damageStatus: "idle",
      plansRegister: null, plansStatus: "idle", triageBoard: null, triageStatus: "idle",
      icsBoard: null, icsStatus: "idle", signalsBoard: null, pointsBoard: null, releasesBoard: null, releasesFailed: false,
      sketchesBoard: null, sketchDraft: null, sketchHabits: { color: "blue", audience: "side", incidentId: "" }, tracingsBoard: null, tracingsFailed: false, tracingDraft: null, tracingArmed: false, tracingFor: null, trackers: [], commandWindow: null,
    });
    // Les canaux et les fils sont ceux de la fonction quittée.
    get().resetComms();
    set({ chatOpen: [] });
    void get().refreshAccess();
  },
  // Rôle actif choisi (compte multi-rôles) : l'API a émis un nouveau jeton.
  // Changement de rôle À CHAUD : l'API ré-émet un jeton portant le rôle choisi
  // (POST /auth/select-role), puis le contexte (flags, fonctionnalités par
  // rôle) est rechargé — aucune déconnexion nécessaire.
  switchRole: async (role, entity) => {
    try {
      const res = await api.selectRole(role, entity);
      const token = res.data?.access_token;
      if (!token) return false;
      get().chooseRole(token, role, entity);
      // Le flux temps réel est ouvert au nom du rôle quitté : il se rouvre avec
      // le nouveau, sans quoi ses canaux et ses alertes resteraient les anciens.
      const live = get().rtStatus !== "closed";
      get().rtDisconnect();
      if (live) get().rtConnect();
      // `chooseRole` a lancé la relecture ; celle-ci partage la même lecture et
      // rend la main une fois les réglages du nouveau rôle appliqués.
      await get().refreshAccess();
      // Les listes sont celles que lit le nouveau rôle, pour sa nouvelle entité.
      void get().loadDomain();
      return true;
    } catch {
      return false;
    }
  },
  hydratePrefs: () => {
    if (typeof window === "undefined") return;
    const theme = localStorage.getItem(THEME_KEY);
    const dark = (theme || "dark") !== "light";
    const storedLang = localStorage.getItem(LANG_KEY) as Lang | null;
    // Le français est dans le paquet ; l'anglais et l'arabe se chargent à la
    // demande. L'interface n'apparaît qu'une fois la langue du poste arrivée :
    // sinon elle s'afficherait d'abord en français, de gauche à droite.
    const langueACharger = storedLang === "en" || storedLang === "ar" ? storedLang : null;
    // La session survit au rafraîchissement/navigation dans l'onglet (porte de démo ; pas un jeton).
    // Un onglet resté ouvert depuis avant l'organisation ORSEC (ADR 0040) porte
    // un rôle qui n'existe plus : son jeton n'ouvre plus rien, on redemande la connexion.
    const rawRole = sessionStorage.getItem(SESSION_ROLE_KEY);
    const authed = sessionStorage.getItem(AUTH_KEY) === "1" && (rawRole === null || isRole(rawRole));
    // Modèle préféré du compte pour le Copilot. Les réglages de l'ancien
    // emplacement (adresse du runtime, consigne) sont effacés : ce sont
    // désormais ceux de la station, tenus par l'API.
    const aiModelPref = localStorage.getItem(AI_MODEL_PREF_KEY) ?? "";
    localStorage.removeItem(LEGACY_AI_SETTINGS_KEY);
    // Interrupteurs réglés sur ce poste : ils ne valent que sans session
    // serveur. Avec un jeton, le serveur fait foi — les valeurs par défaut
    // tiennent jusqu'à sa réponse (relecture lancée en fin de fonction).
    let flags = DEFAULT_FLAGS;
    if (!getStoredToken()) {
      try {
        const raw = localStorage.getItem(FLAGS_KEY);
        if (raw) flags = { ...DEFAULT_FLAGS, ...JSON.parse(raw) };
      } catch {
        /* flags illisibles → défauts */
      }
    }
    // Préférences sonores du poste : tout activé tant que rien n'a été coupé.
    let sounds: SoundPrefs = DEFAULT_SOUNDS;
    try {
      const raw = localStorage.getItem(SOUNDS_KEY);
      if (raw) sounds = { ...DEFAULT_SOUNDS, ...JSON.parse(raw) };
    } catch {
      /* préférences illisibles → défauts */
    }
    document.documentElement.classList.toggle("dark", dark);
    // Restaure l'identité de session depuis sessionStorage (jeton + profil).
    // Les fonctionnalités par rôle et les flags sont relus à l'API en fin de
    // fonction, si l'onglet porte un jeton.
    const storedRole = isRole(rawRole) ? rawRole : null;
    let sessionUser: SessionUser | null = null;
    try {
      const raw = sessionStorage.getItem(SESSION_USER_KEY);
      if (raw && authed) sessionUser = JSON.parse(raw) as SessionUser;
    } catch {
      /* profil illisible → sera rechargé via /iam/me */
    }
    // Historique Copilot du COMPTE CONNECTÉ uniquement (isolation inter-comptes).
    // Au F5 on retrouve SON chat, personne d'autre. Si nouveau compte : [].
    const aiLog = loadAiLogFor(sessionUser?.matricule);
    set((s) => ({
      dark,
      exercise: exerciseSeat(),
      authed,
      prefsReady: langueACharger === null,
      aiModelPref,
      flags,
      sounds,
      sessionUser,
      role: storedRole ?? s.role,
      aiLog,
    }));
    if (langueACharger) {
      void loadLangResources(langueACharger)
        .then((res) => set({ lang: langueACharger, dict: res.dict, modulesDict: res.modules }))
        // Dictionnaire injoignable : on ouvre quand même, en français.
        .catch(() => {})
        .finally(() => set({ prefsReady: true }));
    }
    void get().refreshAccess();
  },
  setFlag: (key, enabled) =>
    set((s) => {
      const flags = { ...s.flags, [key]: enabled };
      if (typeof window !== "undefined") localStorage.setItem(FLAGS_KEY, JSON.stringify(flags));
      return { flags };
    }),
});
