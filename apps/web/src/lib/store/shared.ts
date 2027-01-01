// ============================================================================
// lib/store/shared.ts — ce que les tranches du magasin ont en commun
//
// Types de session et d'interface, clés de persistance, journal IA par
// utilisateur, garde de priorité opérateur. Aucune tranche n'importe une autre
// tranche : elles ne partagent que ce fichier et le type ArgosState.
// ============================================================================

import { exerciseSeat } from "@/lib/exercise-seat";
import { type StreamHandle } from "@/lib/realtime/stream";
import type { AiAnswerStats, AiCrossBlock, AiHospitalRow, AiIncidentRow, AiIntent, AiSuggestion, AiTopEquip, AiUnitResult } from "@/lib/ai/copilot/answer";
import type { Assignments, Role } from "@/lib/roles";
import type { Mission, MyEntity } from "@/lib/types";


export const THEME_KEY = "kanban_rdia_theme";

export const LANG_KEY = "argos_lang";

export const AUTH_KEY = "argos_auth";

/** Modèle préféré du compte pour le Copilot (le serveur décide s'il le retient). */
export const AI_MODEL_PREF_KEY = "argos_ai_model";

/**
 * Ancien emplacement des réglages du modèle sur le poste (adresse du runtime,
 * modèle, consigne) : effacé au démarrage, ces réglages sont désormais ceux de
 * la station, tenus par l'API.
 */
export const LEGACY_AI_SETTINGS_KEY = "argos_ai_settings";

export const FLAGS_KEY = "argos_flags";

export const TOKEN_KEY = "argos_token";

export const SESSION_USER_KEY = "argos_session_user";

export const SESSION_ROLE_KEY = "argos_session_role";

/** Préférences sonores de CE poste (localStorage) : un opérateur en salle de veille coupe ce qu'il veut. */
export const SOUNDS_KEY = "argos_sounds";

/**
 * Deux signatures, deux réglages : le « pop » d'un message reçu, et le signal
 * des autres notifications (alertes adressées, séismes). Coupés séparément —
 * un poste qui suit une conversation soutenue garde les alertes.
 */
export interface SoundPrefs {
  messages: boolean;
  alerts: boolean;
}

export const DEFAULT_SOUNDS: SoundPrefs = { messages: true, alerts: true };

/**
 * Historique Copilot · ségrégé PAR UTILISATEUR.
 *
 * Chaque compte possède son propre journal ; personne ne voit les échanges
 * d'un autre. La clé porte le matricule du compte connecté pour garantir
 * l'isolation inter-comptes (§ RGPD/journalisation audit).
 *
 * - Persistance : localStorage (survit F5 et fermeture de l'onglet)
 * - Format clé : argos_ai_log_<matricule>
 * - Compte « démo » / hors session : argos_ai_log_demo
 * - Dans un exercice, un journal à part (ADR 0060) : argos_ai_log_ex-1_<matricule>
 */
export const AI_LOG_PREFIX = "argos_ai_log_";

export function aiLogKey(matricule: string | null | undefined): string {
  const seat = exerciseSeat();
  return `${AI_LOG_PREFIX}${seat ? `${seat.id.toLowerCase()}_` : ""}${matricule ?? "demo"}`;
}

export function loadAiLogFor(userId: string | null | undefined): AiMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(aiLogKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AiMessage[]) : [];
  } catch {
    return [];
  }
}

export function saveAiLogFor(userId: string | null | undefined, log: AiMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(aiLogKey(userId), JSON.stringify(log));
  } catch {
    /* quota exceeded : on ignore */
  }
}

export function clearAiLogFor(userId: string | null | undefined): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(aiLogKey(userId));
  } catch {
    /* */
  }
}

/** Rôle de la session (aligné sur l'API/Keycloak). En production : claim OIDC (§4.3). Défini dans lib/roles. */
export type { Role };

/** Identité de la session courante (pour l'affichage coquille + sélecteur de rôle). */
export interface SessionUser {
  matricule: string;
  nom: string;
  /** Le grade et l'arme, qui se lisent devant le nom. */
  grade?: string;
  roles: Role[];
  /**
   * Entités affectées (portée ABAC), servies par l'API à la connexion.
   * Sert UNIQUEMENT à orienter l'interface vers la bonne responsabilité ; le
   * cantonnement réel est appliqué par l'API (ScopeGuard).
   */
  assignments?: Assignments;
  /** Toutes les entités du compte, nommées ; celle du moment est dans `assignments` (ADR 0058). */
  held?: MyEntity[];
  /** Photo de profil (data URL) ; initiales en repli */
  photo?: string;
}

/** Charge utile d'ouverture de session (réponse de /auth/login résolue par l'API). */
export interface SessionInit {
  token: string;
  role: Role;
  sessionUser: SessionUser;
  mustChangePassword: boolean;
  mustChooseRole: boolean;
}

export interface LayerState {
  units: boolean;
  /** Postes d'opération posés sur la carte (PC, cellules, abris, parcs). */
  posts: boolean;
  /** Réseau hospitalier militaire (service de santé militaire). */
  hospitals: boolean;
  /** Réseau hospitalier public civil (CHU / CHR / CHP / locaux). */
  hospitalsCiv: boolean;
  incidents: boolean;
  /** Opérations closes : éteinte à l'ouverture, elles ont quitté la conduite. */
  closedOps: boolean;
  vehicles: boolean;
  field: boolean;
  /** Aéronefs inscrits au suivi (bombardiers d'eau, hélicoptères…). */
  aircraft: boolean;
  /** Ordres en cours : liens unité → incident des ordres en cours. */
  missions: boolean;
  /** Le registre des abris (Abris), chacun à sa position. */
  shelters: boolean;
  /** Sites mortuaires fixes et morgues mobiles déployées. */
  morgues: boolean;
  /** Périmètres, barrages et itinéraires tracés par la conduite (ADR 0057). */
  tracings: boolean;
  /** Croquis (ADR 0088). */
  sketches: boolean;
  /** Les bâtiments et ouvrages touchés (ADR 0092). */
  damage: boolean;
  /** Ce qu'un traceur ou un téléphone suit au sol, à sa dernière position (ADR 0067). */
  trackers: boolean;
}

/**
 * Une unité engagée : la mission « ordre » ouverte qui la porte (ADR 0007),
 * relue sur `/missions` — l'état fait foi côté serveur, pas dans le navigateur.
 */
export interface Engagement {
  /** Identifiant de la mission « ordre ». */
  id: string;
  unitId: string;
  incidentId: string;
  /** Libellé de l'ordre (unité — motif). */
  reason: string;
  state: "issued" | "accepted" | "in_progress";
  /** Temps de trajet estimé à l'émission, en minutes. */
  etaMin?: number;
  /** Instant d'émission (ISO). */
  at: string;
  /** La mission « ordre » qui la porte ; absente tant que l'émission n'est pas confirmée. */
  mission?: Mission;
}

/** Entrée du journal de l'assistant IA (audit : chaque échange est tracé, §6.17). */
export interface AiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
  /** origine de la rédaction : « déterministe » ou l'id du fournisseur LLM */
  provider?: string;
  /** true si réponse = Couche 1 (regex/ARGOS data) ET Couche 2 a échoué (erreur LLM) */
  deterministic?: boolean;
  /** Si couche 2 a échoué : cause courte lisible (sans JSON brut) */
  llmError?: string;
  /** requête Couche 1 réellement exécutée (transparence) */
  layer1?: string;
  /** Intention détectée par la Couche 1 (si connue) — sert au déclenchement
   *  d'actions comme « Télécharger PDF » sur les synthèses de situation. */
  intent?: AiIntent;
  units?: AiUnitResult[];
  /** Données structurées renvoyées par la Couche 1 (tableaux sous le markdown */
  incidents?: AiIncidentRow[];
  hospitals?: AiHospitalRow[];
  quakes?: { id: string; region: string; mag: number; depth: number; time: string }[];
  equipment?: AiTopEquip[];
  stats?: AiAnswerStats;
  cross?: AiCrossBlock;
  suggestions?: (string | AiSuggestion)[];
  /** true si cible cette réponse est un refus d'injection détecté côté frontend */
  refused?: boolean;
}

/** Minuteur du toast courant — hors de l'état, réaffecté par la tranche `ui`. */
export const toastTimerRef: { current: ReturnType<typeof setTimeout> | undefined } = { current: undefined };

/**
 * Durée d'affichage d'un toast, en millisecondes : le temps de le lire. Quatre
 * secondes pour une confirmation courte, davantage pour une phrase qui explique
 * un refus et ce qu'il faut faire, douze secondes au plus.
 */
export function toastDuration(msg: string): number {
  return Math.min(12000, Math.max(4000, 1500 + msg.length * 65));
}

/**
 * Poignée du flux temps réel — DEHORS de l'état.
 *
 * Elle porte un `AbortController` et des minuteurs : la ranger dans le store la
 * ferait comparer à chaque rendu et sérialiser à la persistance, pour un objet
 * qui n'a rien à voir avec ce que l'écran affiche.
 */
export const rtHandleRef: { current: StreamHandle | null } = { current: null };
