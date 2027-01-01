// ============================================================================
// lib/store/slices/missions.ts — missions en boucle fermée (ADR 0007), niveau d'alerte, comptes rendus
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import type {
  AlertLevelChange,
  MissingSitrep,
  Mission,
  MissionMilestoneKey,
  } from "@/lib/types";
import { api } from "@/lib/api";
import type { RadioStep } from "@/lib/api-client";
import { engagementsFromMissions } from "@/lib/engagements";
import { messageOf } from "@/lib/store/slices/roster";
import {
  Engagement,
  } from "@/lib/store/shared";

export interface MissionsSlice {
  // --- missions : la boucle fermée (ADR 0007) ---
  /** Boucles ouvertes attendant MON geste — alimente « Ordres reçus ». */
  missionInbox: Mission[];
  /** Boucles ouvertes que j'ai émises — suivi côté répartiteur. */
  missionOutbox: Mission[];
  /** Vrai pendant un geste de boucle, pour désarmer les boutons. */
  missionBusy: boolean;
  // --- niveau d'alerte et comptes rendus (lot P3) ---
  /** Niveau d'alerte national, servi par l'API (plus une constante figée). */
  alertLevel: 1 | 2 | 3 | 4;
  /** Qui a fixé ce niveau, quand et pourquoi ; `null` s'il n'a jamais changé. */
  alertChange: AlertLevelChange | null;
  /** Entités en retard de compte rendu — le silence rendu visible. */
  sitrepMissing: MissingSitrep[];
  /** Cadence attendue en minutes, dérivée du niveau d'alerte. */
  sitrepCadenceMin: number;
  // --- dispatching (Répartiteur) ---
  /** Unités engagées : les missions « ordre » ouvertes, relues avec les missions. */
  engagements: Engagement[];
  // --- missions ---
  /** Recharge inbox + outbox (appelé au tick de la coquille). */
  loadMissions: () => Promise<void>;
  /** Recharge le niveau d'alerte et les comptes rendus manquants. */
  loadPosture: () => Promise<void>;
  /** Publie un compte rendu pour son entité. */
  publishSitrep: (input: {
    entityKind: "hospital" | "field_hospital" | "unit" | "shelter" | "morgue";
    entityId: string;
    state: "nominal" | "strained" | "overwhelmed";
    needs?: string;
    nextPoint?: string;
  }) => Promise<boolean>;
  /** Relance le responsable d'une entité en retard ; le message est celui du serveur quand il refuse. */
  remindSitrep: (late: Pick<MissingSitrep, "entityKind" | "entityId">) => Promise<{ ok: boolean; message?: string }>;
  /** Un geste sur une mission — recharge ensuite. Le message est celui du serveur quand il refuse. */
  actOnMission: (id: string, gesture: MissionAct) => Promise<{ ok: boolean; message?: string }>;
}

/** Un geste sur une mission, avec ce qu'il demande. */
export type MissionAct =
  | { act: "accept" | "complete" | "confirm_arrival" }
  | { act: "decline" | "impede" | "cancel"; reason: string }
  | { act: "milestone"; key: MissionMilestoneKey }
  | { act: "relay"; step: RadioStep }
  | { act: "decide"; verdict: "maintained" | "released"; note: string };

const send = (id: string, g: MissionAct) => {
  switch (g.act) {
    case "accept": return api.acceptMission(id);
    case "complete": return api.completeMission(id);
    case "confirm_arrival": return api.confirmMissionArrival(id);
    case "decline": return api.declineMission(id, g.reason);
    case "impede": return api.impedeMission(id, g.reason);
    case "cancel": return api.cancelMission(id, g.reason);
    case "milestone": return api.missionMilestone(id, g.key);
    case "relay": return api.radioMission(id, g.step);
    case "decide": return api.decideImpediment(id, g.verdict, g.note);
  }
};

export const createMissionsSlice: StateCreator<ArgosState, [], [], MissionsSlice> = (set, get) => ({
  missionInbox: [],
  missionOutbox: [],
  missionBusy: false,
  alertLevel: 1,
  alertChange: null,
  sitrepMissing: [],
  sitrepCadenceMin: 24 * 60,
  engagements: [],
  // --- missions : la boucle fermée (ADR 0007) ---
  loadMissions: async () => {
    // Les deux corbeilles dégradent indépendamment : un rôle sans droit de
    // lecture rend simplement une liste vide, jamais une erreur bloquante.
    const [inbox, outbox, open] = await Promise.allSettled([
      api.getMissionInbox(),
      api.getMissionOutbox(),
      // Toutes les boucles ouvertes : on y lit quelle unité est engagée où.
      api.getMissions(undefined, true),
    ]);
    const pick = (r: PromiseSettledResult<{ data?: { missions: Mission[] } }>): Mission[] => {
      if (r.status !== "fulfilled") return [];
      return r.value.data?.missions ?? [];
    };
    const ouvertes = pick(open);
    set({
      missionInbox: pick(inbox),
      missionOutbox: pick(outbox),
      engagements: engagementsFromMissions(ouvertes),
    });
  },
  loadPosture: async () => {
    const [lvl, missing] = await Promise.allSettled([api.getAlertLevel(), api.getMissingSitreps()]);
    const patch: Partial<{ alertLevel: 1 | 2 | 3 | 4; alertChange: AlertLevelChange | null; sitrepMissing: MissingSitrep[]; sitrepCadenceMin: number }> = {};
    if (lvl.status === "fulfilled") {
      const d = lvl.value.data;
      if (d?.level) {
        patch.alertLevel = d.level;
        patch.alertChange = d.change ?? null;
      }
    }
    if (missing.status === "fulfilled") {
      const d = missing.value.data;
      if (d?.missing) patch.sitrepMissing = d.missing;
      if (d?.cadenceMin) patch.sitrepCadenceMin = d.cadenceMin;
    }
    set(patch);
  },
  publishSitrep: async (input) => {
    const res = await api.publishSitrep(input);
    if (res.error) return false;
    await get().loadPosture();
    return true;
  },
  remindSitrep: async ({ entityKind, entityId }) => {
    const res = await api.remindSitrep({ entityKind, entityId }).catch(() => null);
    // Refusée, elle l'est souvent parce que la liste a vieilli : on la relit dans les deux cas.
    await get().loadPosture();
    return res?.data ? { ok: true } : { ok: false, message: messageOf(res?.error) };
  },
  actOnMission: async (id, gesture) => {
    set({ missionBusy: true });
    try {
      const res = await send(id, gesture).catch(() => null);
      if (!res || res.error) return { ok: false, message: messageOf(res?.error) };
      // La boucle a bougé : les corbeilles ET le domaine (posture d'unité,
      // fil d'événements) sont rafraîchis.
      await get().loadMissions();
      await get().loadDomain();
      return { ok: true };
    } finally {
      set({ missionBusy: false });
    }
  },
});
