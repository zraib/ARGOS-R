// ============================================================================
// lib/store/slices/roster.ts — la liste nominative et le parc de véhicules de
// l'unité ouverte, tenus par le serveur (ADR 0026)
//
// Tranche du magasin Zustand. La fiche d'une unité ouvre sa liste et son
// parc (`openRoster`, puis `loadRoster` dès que les droits sont connus) ;
// chaque geste renvoie la liste ou le parc, qui remplace
// celui du magasin. Les autres postes l'apprennent par le flux temps réel
// (`roster`, avec les unités touchées), qui relance `loadRoster` quand
// l'unité ouverte en fait partie.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { MemberChangeBody, NewMemberBody, NewVehicleBody, VehicleChangeBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import type { MembersView, VehiclesView } from "@/lib/roster";

/** Pourquoi un geste n'a pas abouti. */
export type RosterFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type RosterResult = { ok: true } | { ok: false; reason: RosterFailure };
export type RosterStatus = "idle" | "loading" | "ready" | "denied" | "error";

export interface RosterSlice {
  /** L'unité dont la fiche est ouverte ; `null` : aucune. */
  rosterUnit: string | null;
  /** Sa liste nominative ; `null` tant qu'elle n'a pas été lue (ou si la lecture est refusée). */
  unitMembers: MembersView | null;
  membersStatus: RosterStatus;
  /** Son parc de véhicules. */
  unitVehicles: VehiclesView | null;
  vehiclesStatus: RosterStatus;
  /** Ouvre (ou ferme, `null`) la liste et le parc d'une unité ; la lecture part de `loadRoster`. */
  openRoster: (unitId: string | null) => void;
  /** Relit la liste et le parc de l'unité ouverte (chacun seulement si le rôle le lit). */
  loadRoster: () => Promise<void>;
  addMember: (body: NewMemberBody) => Promise<RosterResult>;
  updateMember: (memberId: string, body: MemberChangeBody) => Promise<RosterResult>;
  removeMember: (memberId: string) => Promise<RosterResult>;
  addVehicle: (body: NewVehicleBody) => Promise<RosterResult>;
  updateVehicle: (vehicleId: string, body: VehicleChangeBody) => Promise<RosterResult>;
  removeVehicle: (vehicleId: string) => Promise<RosterResult>;
}

function failure(status: number | undefined): RosterFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 404) return "missing";
  if (status === 409) return "conflict";
  if (status === 400) return "invalid";
  return "network";
}

/**
 * Une lecture partie AVANT un geste, ou pour une autre unité, et revenue
 * après porte un état dépassé : elle est ignorée.
 */
let tour = 0;

type Res<T> = { data?: T; response: { status: number } };

export const createRosterSlice: StateCreator<ArgosState, [], [], RosterSlice> = (set, get) => {
  /** Lit l'une des deux listes de l'unité ouverte. */
  async function lire<T>(
    unitId: string,
    permission: "personnel:view" | "equipment:view",
    call: () => Promise<Res<T>>,
    apply: (view: T | null, status: RosterStatus) => void,
    current: () => T | null,
  ): Promise<void> {
    const permissions = get().permissions;
    if (permissions === null) return;
    if (!mayRead(permissions, permission)) {
      apply(null, "denied");
      return;
    }
    const mien = tour;
    if (current() === null) apply(null, "loading");
    try {
      const res = await call();
      if (mien !== tour || get().rosterUnit !== unitId) return;
      if (res.data) apply(res.data, "ready");
      else if (res.response.status === 403 || res.response.status === 404) apply(null, "denied");
      // Serveur muet : la dernière liste lue reste affichée.
      else apply(current(), current() ? "ready" : "error");
    } catch {
      if (mien !== tour || get().rosterUnit !== unitId) return;
      apply(current(), current() ? "ready" : "error");
    }
  }

  /** Un geste : la réponse remplace la liste ; 404 ou 409 (changé ailleurs) font relire. */
  async function geste<T>(call: (unitId: string) => Promise<Res<T>>, apply: (view: T) => void): Promise<RosterResult> {
    const unitId = get().rosterUnit;
    if (!unitId) return { ok: false, reason: "missing" };
    try {
      const res = await call(unitId);
      if (!res.data) {
        if (res.response.status === 404 || res.response.status === 409) void get().loadRoster();
        return { ok: false, reason: failure(res.response.status) };
      }
      tour += 1;
      if (get().rosterUnit === unitId) apply(res.data);
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  }

  const setMembers = (view: MembersView | null, status: RosterStatus) => set({ unitMembers: view, membersStatus: status });
  const setVehicles = (view: VehiclesView | null, status: RosterStatus) => set({ unitVehicles: view, vehiclesStatus: status });

  return {
    rosterUnit: null,
    unitMembers: null,
    membersStatus: "idle",
    unitVehicles: null,
    vehiclesStatus: "idle",
    openRoster: (unitId) => {
      if (get().rosterUnit === unitId) return;
      tour += 1;
      set({ rosterUnit: unitId, unitMembers: null, membersStatus: "idle", unitVehicles: null, vehiclesStatus: "idle" });
    },
    loadRoster: async () => {
      const unitId = get().rosterUnit;
      if (!unitId) return;
      await Promise.all([
        lire(unitId, "personnel:view", () => api.getUnitMembers(unitId), setMembers, () => get().unitMembers),
        lire(unitId, "equipment:view", () => api.getUnitVehicles(unitId), setVehicles, () => get().unitVehicles),
      ]);
    },
    addMember: (body) => geste((u) => api.addUnitMember(u, body), (v) => setMembers(v, "ready")),
    updateMember: (id, body) => geste((u) => api.updateUnitMember(u, id, body), (v) => setMembers(v, "ready")),
    removeMember: (id) => geste((u) => api.removeUnitMember(u, id), (v) => setMembers(v, "ready")),
    addVehicle: (body) => geste((u) => api.addUnitVehicle(u, body), (v) => setVehicles(v, "ready")),
    updateVehicle: (id, body) => geste((u) => api.updateUnitVehicle(u, id, body), (v) => setVehicles(v, "ready")),
    removeVehicle: (id) => geste((u) => api.removeUnitVehicle(u, id), (v) => setVehicles(v, "ready")),
  };
};
