// ============================================================================
// lib/store/slices/roster.ts — la liste nominative et le parc de véhicules de
// l'entité ouverte, tenus par le serveur (ADR 0026, 0032)
//
// Tranche du magasin Zustand. La fiche d'une unité, d'un hôpital, d'un abri
// ou d'un site mortuaire ouvre sa liste et son parc (`openRoster`, puis
// `loadRoster` dès que les droits sont connus) ; chaque geste renvoie la liste
// ou le parc, qui remplace celui du magasin. Les autres postes l'apprennent
// par le flux temps réel (`roster`, avec les entités touchées), qui relance
// `loadRoster` quand l'entité ouverte en fait partie.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { MemberChangeBody, NewMemberBody, NewVehicleBody, VehicleChangeBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import type { HolderKind, MembersView, VehiclesView } from "@/lib/roster";

/** Pourquoi un geste n'a pas abouti. */
export type RosterFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type RosterResult = { ok: true } | { ok: false; reason: RosterFailure; message?: string };
export type RosterStatus = "idle" | "loading" | "ready" | "denied" | "error";

/** Une entité de la station. */
export interface HolderKey {
  kind: HolderKind;
  id: string;
}

/** Le module de la matrice qui garde la liste et le parc d'une nature d'entité. */
export const ROSTER_READ: Record<HolderKind, { members: string; vehicles: string }> = {
  unit: { members: "personnel:view", vehicles: "equipment:view" },
  hospital: { members: "hospinet:view", vehicles: "hospinet:view" },
  field_hospital: { members: "hospinet:view", vehicles: "hospinet:view" },
  shelter: { members: "shelters:view", vehicles: "shelters:view" },
  morgue: { members: "morgue:view", vehicles: "morgue:view" },
};

export interface RosterSlice {
  /** L'entité dont la fiche est ouverte ; `null` : aucune. */
  rosterHolder: HolderKey | null;
  /** Sa liste nominative ; `null` tant qu'elle n'a pas été lue (ou si la lecture est refusée). */
  holderMembers: MembersView | null;
  membersStatus: RosterStatus;
  /** Son parc de véhicules. */
  holderVehicles: VehiclesView | null;
  vehiclesStatus: RosterStatus;
  /** Ouvre (ou ferme, `null`) la liste et le parc d'une entité ; la lecture part de `loadRoster`. */
  openRoster: (holder: HolderKey | null) => void;
  /** Relit la liste et le parc de l'entité ouverte (chacun seulement si le rôle le lit). */
  loadRoster: () => Promise<void>;
  addMember: (body: NewMemberBody) => Promise<RosterResult>;
  updateMember: (memberId: string, body: MemberChangeBody) => Promise<RosterResult>;
  removeMember: (memberId: string) => Promise<RosterResult>;
  addVehicle: (body: NewVehicleBody) => Promise<RosterResult>;
  updateVehicle: (vehicleId: string, body: VehicleChangeBody) => Promise<RosterResult>;
  removeVehicle: (vehicleId: string) => Promise<RosterResult>;
}

export function failureOf(status: number | undefined): RosterFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 404) return "missing";
  if (status === 409) return "conflict";
  if (status === 400) return "invalid";
  return "network";
}

/** Le motif écrit par le serveur dans un refus (`{ message }`), s'il y en a un. */
export function messageOf(error: unknown): string | undefined {
  const m = (error as { message?: unknown } | undefined)?.message;
  if (typeof m === "string" && m.trim()) return m;
  if (Array.isArray(m) && typeof m[0] === "string") return m.join(" ");
  return undefined;
}

const same = (a: HolderKey | null, b: HolderKey | null) => a?.kind === b?.kind && a?.id === b?.id;

/**
 * Une lecture partie AVANT un geste, ou pour une autre entité, et revenue
 * après porte un état dépassé : elle est ignorée.
 */
let tour = 0;

type Res<T> = { data?: T; error?: unknown; response: { status: number } };

export const createRosterSlice: StateCreator<ArgosState, [], [], RosterSlice> = (set, get) => {
  /** Lit l'une des deux listes de l'entité ouverte. */
  async function lire<T>(
    holder: HolderKey,
    permission: string,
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
      if (mien !== tour || !same(get().rosterHolder, holder)) return;
      if (res.data) apply(res.data, "ready");
      else if (res.response.status === 403 || res.response.status === 404) apply(null, "denied");
      // Serveur muet : la dernière liste lue reste affichée.
      else apply(current(), current() ? "ready" : "error");
    } catch {
      if (mien !== tour || !same(get().rosterHolder, holder)) return;
      apply(current(), current() ? "ready" : "error");
    }
  }

  /** Un geste : la réponse remplace la liste ; 404 ou 409 (changé ailleurs) font relire. */
  async function geste<T>(call: (h: HolderKey) => Promise<Res<T>>, apply: (view: T) => void): Promise<RosterResult> {
    const holder = get().rosterHolder;
    if (!holder) return { ok: false, reason: "missing" };
    try {
      const res = await call(holder);
      if (!res.data) {
        if (res.response.status === 404 || res.response.status === 409) void get().loadRoster();
        return { ok: false, reason: failureOf(res.response.status), message: messageOf(res.error) };
      }
      tour += 1;
      if (same(get().rosterHolder, holder)) apply(res.data);
      // Les recherches du personnel et des moyens montrent les mêmes fiches.
      get().refreshDirectories();
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  }

  const setMembers = (view: MembersView | null, status: RosterStatus) => set({ holderMembers: view, membersStatus: status });
  const setVehicles = (view: VehiclesView | null, status: RosterStatus) => set({ holderVehicles: view, vehiclesStatus: status });

  return {
    rosterHolder: null,
    holderMembers: null,
    membersStatus: "idle",
    holderVehicles: null,
    vehiclesStatus: "idle",
    openRoster: (holder) => {
      if (same(get().rosterHolder, holder)) return;
      tour += 1;
      set({ rosterHolder: holder, holderMembers: null, membersStatus: "idle", holderVehicles: null, vehiclesStatus: "idle" });
    },
    loadRoster: async () => {
      const holder = get().rosterHolder;
      if (!holder) return;
      const read = ROSTER_READ[holder.kind];
      await Promise.all([
        lire(holder, read.members, () => api.getMembers(holder.kind, holder.id), setMembers, () => get().holderMembers),
        lire(holder, read.vehicles, () => api.getVehicles(holder.kind, holder.id), setVehicles, () => get().holderVehicles),
      ]);
    },
    addMember: (body) => geste((h) => api.addMember(h.kind, h.id, body), (v) => setMembers(v, "ready")),
    updateMember: (id, body) => geste((h) => api.updateMember(h.kind, h.id, id, body), (v) => setMembers(v, "ready")),
    removeMember: (id) => geste((h) => api.removeMember(h.kind, h.id, id), (v) => setMembers(v, "ready")),
    addVehicle: (body) => geste((h) => api.addVehicle(h.kind, h.id, body), (v) => setVehicles(v, "ready")),
    updateVehicle: (id, body) => geste((h) => api.updateVehicle(h.kind, h.id, id, body), (v) => setVehicles(v, "ready")),
    removeVehicle: (id) => geste((h) => api.removeVehicle(h.kind, h.id, id), (v) => setVehicles(v, "ready")),
  };
};
