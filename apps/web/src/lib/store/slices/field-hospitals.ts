// ============================================================================
// lib/store/slices/field-hospitals.ts — les hôpitaux de campagne d'un
// établissement, tenus par le serveur (ADR 0027)
//
// Tranche du magasin Zustand. La fiche d'un établissement ouvre ses hôpitaux
// de campagne (`openFieldBoard`, puis `loadFieldBoard` dès que les droits
// sont connus) ; chaque geste renvoie la fiche, qui remplace celle du
// magasin, puis relit le réseau ouvert (`fieldHosps`, que montrent la carte,
// Hospinet et la capacité). Les autres postes l'apprennent par le flux temps
// réel (`fieldHospitals`), qui relit le réseau, et la fiche si elle est
// ouverte sur un établissement touché.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { FieldHospitalChangeBody, NewFieldHospitalBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import type { FieldBoardView } from "@/lib/field-hospitals";

/** Pourquoi un geste n'a pas abouti. */
export type FieldFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type FieldResult = { ok: true } | { ok: false; reason: FieldFailure; message?: string };
export type FieldBoardStatus = "idle" | "loading" | "ready" | "denied" | "error";

export interface FieldHospitalsSlice {
  /** L'établissement dont la fiche est ouverte ; `null` : aucun. */
  fieldBoardHospital: string | null;
  /** Ses hôpitaux de campagne ; `null` tant qu'ils n'ont pas été lus (ou si la lecture est refusée). */
  fieldBoard: FieldBoardView | null;
  fieldBoardStatus: FieldBoardStatus;
  /** Ouvre (ou ferme, `null`) la fiche d'un établissement ; la lecture part de `loadFieldBoard`. */
  openFieldBoard: (hospitalId: string | null) => void;
  loadFieldBoard: () => Promise<void>;
  /** Relit le réseau des hôpitaux de campagne ouverts. */
  reloadFieldNetwork: () => Promise<void>;
  deployField: (body: NewFieldHospitalBody) => Promise<FieldResult>;
  updateField: (fieldId: string, body: FieldHospitalChangeBody) => Promise<FieldResult>;
  removeField: (fieldId: string) => Promise<FieldResult>;
}

function failure(status: number | undefined): FieldFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 404) return "missing";
  if (status === 409) return "conflict";
  if (status === 400) return "invalid";
  return "network";
}

/** Le message du serveur (« Il reste 12 patients… »), s'il en donne un. */
function messageOf(error: unknown): string | undefined {
  const m = (error as { message?: unknown } | undefined)?.message;
  return typeof m === "string" ? m : undefined;
}

/**
 * Une lecture partie AVANT un geste, ou pour un autre établissement, et
 * revenue après porte un état dépassé : elle est ignorée.
 */
let tour = 0;

type Res<T> = { data?: T; error?: unknown; response: { status: number } };

export const createFieldHospitalsSlice: StateCreator<ArgosState, [], [], FieldHospitalsSlice> = (set, get) => {
  /** Un geste : la réponse remplace la fiche ; 404 ou 409 (changé ailleurs) font relire. */
  async function geste(call: (hospitalId: string) => Promise<Res<FieldBoardView>>): Promise<FieldResult> {
    const hospitalId = get().fieldBoardHospital;
    if (!hospitalId) return { ok: false, reason: "missing" };
    try {
      const res = await call(hospitalId);
      if (!res.data) {
        if (res.response.status === 404 || res.response.status === 409) void get().loadFieldBoard();
        return { ok: false, reason: failure(res.response.status), message: messageOf(res.error) };
      }
      tour += 1;
      if (get().fieldBoardHospital === hospitalId) set({ fieldBoard: res.data, fieldBoardStatus: "ready" });
      void get().reloadFieldNetwork();
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  }

  return {
    fieldBoardHospital: null,
    fieldBoard: null,
    fieldBoardStatus: "idle",
    openFieldBoard: (hospitalId) => {
      if (get().fieldBoardHospital === hospitalId) return;
      tour += 1;
      set({ fieldBoardHospital: hospitalId, fieldBoard: null, fieldBoardStatus: "idle" });
    },
    loadFieldBoard: async () => {
      const hospitalId = get().fieldBoardHospital;
      const permissions = get().permissions;
      if (!hospitalId || permissions === null) return;
      if (!mayRead(permissions, "hospinet:view")) {
        set({ fieldBoard: null, fieldBoardStatus: "denied" });
        return;
      }
      const mien = tour;
      if (get().fieldBoard === null) set({ fieldBoardStatus: "loading" });
      try {
        const res = await api.getFieldBoard(hospitalId);
        if (mien !== tour || get().fieldBoardHospital !== hospitalId) return;
        if (res.data) set({ fieldBoard: res.data, fieldBoardStatus: "ready" });
        else if (res.response.status === 403 || res.response.status === 404) set({ fieldBoard: null, fieldBoardStatus: "denied" });
        // Serveur muet : la dernière fiche lue reste affichée.
        else set({ fieldBoardStatus: get().fieldBoard ? "ready" : "error" });
      } catch {
        if (mien !== tour || get().fieldBoardHospital !== hospitalId) return;
        set({ fieldBoardStatus: get().fieldBoard ? "ready" : "error" });
      }
    },
    reloadFieldNetwork: async () => {
      const permissions = get().permissions;
      if (permissions !== null && !mayRead(permissions, "hospinet:view")) return;
      try {
        const res = await api.getFieldHospitals();
        if (res.data) set({ fieldHosps: res.data });
      } catch {
        // Serveur muet : le réseau lu reste affiché.
      }
    },
    deployField: (body) => geste((h) => api.deployFieldHospital(h, body)),
    updateField: (id, body) => geste((h) => api.updateFieldHospital(h, id, body)),
    removeField: (id) => geste((h) => api.removeFieldHospital(h, id)),
  };
};
