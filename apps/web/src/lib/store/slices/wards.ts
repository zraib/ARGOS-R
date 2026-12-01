// ============================================================================
// lib/store/slices/wards.ts — services de soins déclarés par établissement
//
// Tranche du magasin Zustand. Les lits par service viennent de
// `/hospitals/:id/wards` ; l'API n'a pas de lecture groupée, d'où une lecture
// par établissement, quatre à la fois, partagée entre les écrans qui la
// demandent en même temps (Hospinet, synthèse IA, affecteur).
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { ApiWard } from "@/lib/wards";

export interface WardsSlice {
  /** Services déclarés par établissement ; une entrée absente = pas encore lue (ou lecture refusée). */
  wardsByHosp: Record<string, ApiWard[]>;
  /** Relit les services des établissements donnés (tous ceux du magasin par défaut). */
  loadWards: (ids?: string[]) => Promise<void>;
}

const PARALLELE = 4;
let enCours: { cle: string; promesse: Promise<void> } | null = null;

export const createWardsSlice: StateCreator<ArgosState, [], [], WardsSlice> = (set, get) => ({
  wardsByHosp: {},
  loadWards: (ids) => {
    const liste = [...new Set(ids ?? get().hospitals.map((h) => h.id))];
    const cle = liste.join("|");
    if (enCours && enCours.cle === cle) return enCours.promesse;
    const promesse = (async () => {
      const lus: Record<string, ApiWard[]> = {};
      let i = 0;
      const ouvrier = async () => {
        while (i < liste.length) {
          const id = liste[i++];
          try {
            const res = await api.getWards(id);
            if (Array.isArray(res.data)) lus[id] = res.data;
          } catch {
            /* établissement hors périmètre ou API injoignable : l'entrée précédente reste */
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLELE, liste.length) }, ouvrier));
      if (Object.keys(lus).length > 0) set((s) => ({ wardsByHosp: { ...s.wardsByHosp, ...lus } }));
    })().finally(() => {
      if (enCours?.cle === cle) enCours = null;
    });
    enCours = { cle, promesse };
    return promesse;
  },
});
