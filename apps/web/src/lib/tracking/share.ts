"use client";

import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { exerciseSeat } from "@/lib/exercise-seat";

// ============================================================================
// Partage de la position de CET appareil (ADR 0008 révisé, ADR 0067)
//
// Un geste suffit, pour tout compte : `openShare` ouvre le partage du compte au
// registre s'il ne l'a pas encore, puis la géolocalisation du navigateur
// l'alimente. L'état vit au niveau du module, pas d'un écran : changer de page
// n'interrompt pas l'envoi, et une page rechargée le reprend. « Arrêter », la
// déconnexion, une permission refusée ou un partage retiré du service
// l'arrêtent ; la position arrêtée quitte la carte, au lieu d'y vieillir.
//
// Cadence : une position part quand l'appareil a bougé d'au moins MOVE_M
// mètres, ou toutes les EVERY_MS au plus — assez pour suivre un déplacement,
// sans marteler le serveur à l'arrêt.
// ============================================================================

export const EVERY_MS = 20_000;
export const MOVE_M = 25;

export type ShareError = "unsupported" | "geo" | "send" | "archived" | null;

export interface ShareState {
  active: boolean;
  trackerId: string | null;
  /** Dernier envoi accepté par le serveur (ISO). */
  lastAt: string | null;
  sent: number;
  error: ShareError;
}

let state: ShareState = { active: false, trackerId: null, lastAt: null, sent: 0, error: null };
let watchId: number | null = null;
let lastSent: { at: number; ll: [number, number] } | null = null;
let sending = false;
const listeners = new Set<() => void>();

function set(patch: Partial<ShareState>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

/** Distance entre deux points en mètres (haversine) — assez pour un seuil de mouvement. */
export function metersBetween(a: [number, number], b: [number, number]): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Faut-il envoyer cette position ? Première fois, mouvement notable, ou délai écoulé. */
export function shouldSend(prev: { at: number; ll: [number, number] } | null, ll: [number, number], now: number): boolean {
  if (!prev) return true;
  if (now - prev.at >= EVERY_MS) return true;
  return metersBetween(prev.ll, ll) >= MOVE_M;
}

async function envoyer(pos: GeolocationPosition): Promise<void> {
  if (!state.trackerId || sending) return;
  const ll: [number, number] = [pos.coords.longitude, pos.coords.latitude];
  const now = Date.now();
  if (!shouldSend(lastSent, ll, now)) return;
  sending = true;
  try {
    const res = await api.sharePosition(state.trackerId, {
      ll,
      at: pos.timestamp > 0 ? Math.round(pos.timestamp) : now,
      accuracyM: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : undefined,
      speedKmh: pos.coords.speed !== null && Number.isFinite(pos.coords.speed) ? Math.max(0, pos.coords.speed * 3.6) : undefined,
      headingDeg: pos.coords.heading !== null && Number.isFinite(pos.coords.heading) ? pos.coords.heading : undefined,
      altitudeM: pos.coords.altitude !== null && Number.isFinite(pos.coords.altitude) ? pos.coords.altitude : undefined,
    });
    const code = res.response?.status;
    if (res.error || (code !== undefined && code >= 400)) {
      // 409 = partage archivé (ou boîtier) : inutile d'insister ; le reste se retente à la position suivante.
      if (code === 409) { stopSharing(); remember(null); set({ error: "archived" }); }
      else set({ error: "send" });
      return;
    }
    lastSent = { at: now, ll };
    set({ lastAt: new Date(now).toISOString(), sent: state.sent + 1, error: null });
  } finally {
    sending = false;
  }
}

/** Le partage en cours de cet onglet, un par monde : l'exercice et le réel ne se mélangent pas. */
const resumeKey = () => `iris_partage:${exerciseSeat()?.id ?? "reel"}`;
const remember = (account: string | null) => {
  try {
    if (account) sessionStorage.setItem(resumeKey(), account);
    else sessionStorage.removeItem(resumeKey());
  } catch {
    /* stockage refusé : le partage tient jusqu'au rechargement */
  }
};

/**
 * Partager ma position : ouvre le partage du compte au registre, puis envoie.
 * `false` si rien n'est parti ; le motif est dans `error`.
 */
export async function openShare(account: string): Promise<boolean> {
  // Sans HTTPS (hors `localhost`), le navigateur n'expose pas la position.
  if (typeof navigator === "undefined" || !("geolocation" in navigator) || !window.isSecureContext) {
    set({ active: false, error: "unsupported" });
    return false;
  }
  const res = await api.openMyTracker().catch(() => null);
  if (!res?.data) {
    set({ active: false, error: res?.response.status === 409 ? "archived" : "send" });
    return false;
  }
  stopSharing();
  lastSent = null;
  set({ active: true, trackerId: res.data.id, lastAt: null, sent: 0, error: null });
  remember(account);
  watchId = navigator.geolocation.watchPosition(
    (pos) => void envoyer(pos),
    (e) => {
      // Refusée par la personne : l'appareil ne la redonnera pas de lui-même.
      if (e.code === e.PERMISSION_DENIED) {
        stopSharing();
        remember(null);
      }
      set({ error: "geo" });
    },
    { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
  );
  return true;
}

/** Arrête l'envoi et retire la position de la carte ; `false` si le serveur n'a pas répondu. */
export async function closeShare(): Promise<boolean> {
  stopSharing();
  remember(null);
  set({ error: null, lastAt: null, sent: 0 });
  const res = await api.stopMyPosition().catch(() => null);
  return res?.response.ok === true;
}

/** Page rechargée : reprend le partage que ce compte avait en cours dans cet onglet. */
export function resumeShare(account: string): void {
  if (state.active) return;
  try {
    if (sessionStorage.getItem(resumeKey()) === account) void openShare(account);
  } catch {
    /* rien à reprendre */
  }
}

function stopSharing(): void {
  if (watchId !== null && typeof navigator !== "undefined" && "geolocation" in navigator) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  if (state.active) set({ active: false });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => state;

/** Cet onglet envoie-t-il sa position ? */
export const sharing = (): boolean => state.active;

/** L'état du partage, réactif — le même d'un écran à l'autre. */
export function useShare(): ShareState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
