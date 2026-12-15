// ============================================================================
// lib/store/slices/damage.ts — relevé des dommages tenu par le serveur (ADR 0019)
//
// Tranche du magasin Zustand. Le serveur garde les fiches ; chaque geste
// (ouvrir, réévaluer, retirer) renvoie le relevé entier, qui remplace celui
// du magasin. Les autres postes l'apprennent par le flux temps réel
// (`damage`), qui relance `loadDamage`.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { NewDamageBody, ReassessDamageBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import type { DamageBoardView } from "@/lib/damage";

/** Pourquoi un geste n'a pas abouti. */
export type DamageFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type DamageResult = { ok: true } | { ok: false; reason: DamageFailure };

export interface DamageSlice {
  /** Le relevé servi par `/damage` ; `null` tant qu'il n'a pas été lu (ou si la lecture est refusée). */
  damageBoard: DamageBoardView | null;
  /** Où en est la lecture : `denied` quand le serveur la refuse, `error` quand il ne répond pas. */
  damageStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Relit le relevé — sans requête tant que les droits sont inconnus, ni pour un rôle qui ne le lit pas. */
  loadDamage: () => Promise<void>;
  /** Ouvre une fiche. */
  recordDamage: (body: NewDamageBody) => Promise<DamageResult>;
  /** Réévalue une fiche. */
  reassessDamage: (id: string, body: ReassessDamageBody) => Promise<DamageResult>;
  /** Retire une fiche (Super Administrateur). */
  deleteDamage: (id: string) => Promise<DamageResult>;
}

function failure(status: number | undefined): DamageFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 404) return "missing";
  if (status === 409) return "conflict";
  if (status === 400) return "invalid";
  return "network";
}

/**
 * Une lecture à la fois : le flux temps réel et l'écran peuvent la demander
 * ensemble. Une demande faite pendant une lecture en relance une à la fin.
 */
let enCours: Promise<void> | null = null;
let encore = false;
/**
 * Compte les gestes aboutis : une lecture partie AVANT un geste et revenue
 * après lui porte l'état d'avant ; elle est ignorée.
 */
let gestes = 0;

export const createDamageSlice: StateCreator<ArgosState, [], [], DamageSlice> = (set, get) => {
  /** Applique la réponse d'un geste : le relevé rendu remplace le précédent. */
  const apply = async (call: () => Promise<{ data?: DamageBoardView; response: Response }>): Promise<DamageResult> => {
    try {
      const res = await call();
      if (!res.data) {
        // Fiche retirée entre-temps par un autre poste : on relit.
        if (res.response.status === 404) void get().loadDamage();
        return { ok: false, reason: failure(res.response.status) };
      }
      gestes += 1;
      set({ damageBoard: res.data, damageStatus: "ready" });
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  };

  return {
    damageBoard: null,
    damageStatus: "idle",
    loadDamage: () => {
      const permissions = get().permissions;
      // Droits pas encore lus : on attend ; l'écran relance quand ils arrivent.
      if (permissions === null) return Promise.resolve();
      if (!mayRead(permissions, "damage:view")) {
        set({ damageBoard: null, damageStatus: "denied" });
        return Promise.resolve();
      }
      if (enCours) {
        encore = true;
        return enCours;
      }
      if (get().damageBoard === null) set({ damageStatus: "loading" });
      const avant = gestes;
      enCours = (async () => {
        try {
          const res = await api.getDamage();
          if (avant !== gestes) return;
          if (res.data) set({ damageBoard: res.data, damageStatus: "ready" });
          else if (res.response.status === 403) set({ damageBoard: null, damageStatus: "denied" });
          // Serveur muet : le dernier relevé lu reste affiché.
          else set((s) => ({ damageStatus: s.damageBoard ? "ready" : "error" }));
        } catch {
          set((s) => ({ damageStatus: s.damageBoard ? "ready" : "error" }));
        }
      })().finally(() => {
        enCours = null;
        if (encore) {
          encore = false;
          void get().loadDamage();
        }
      });
      return enCours;
    },
    recordDamage: (body) => apply(() => api.recordDamage(body)),
    reassessDamage: (id, body) => apply(() => api.reassessDamage(id, body)),
    deleteDamage: (id) => apply(() => api.deleteDamage(id)),
  };
};
