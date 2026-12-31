// ============================================================================
// lib/store/slices/triage.ts — triage de masse tenu par le serveur (ADR 0021)
//
// Tranche du magasin Zustand. Le serveur garde les points de tri et les
// fiches ; chaque geste (ouvrir, fermer un point, enregistrer, retrier, demander
// un lit, répondre, faire avancer, retirer) renvoie le tableau entier, qui
// remplace celui du magasin.
// Les autres postes l'apprennent par le flux temps réel (`triage`), qui
// relance `loadTriage`.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { BedAnswerBody, BedRequestBody, EntrustBodyBody, NewTriagePointBody, NewTriageVictimBody, RetriageBody, TriageMoveBody, TriagePointChangeBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import { run, type Answer, type CommandResult } from "@/lib/store/slices/command";
import type { TriageBoardView } from "@/lib/triage";

export type TriageResult = CommandResult<TriageBoardView>;

export interface TriageSlice {
  /** Le tableau servi par `/triage` ; `null` tant qu'il n'a pas été lu (ou si la lecture est refusée). */
  triageBoard: TriageBoardView | null;
  /** Où en est la lecture : `denied` quand le serveur la refuse, `error` quand il ne répond pas. */
  triageStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Relit le tableau — sans requête tant que les droits sont inconnus, ni pour un rôle qui ne le lit pas. */
  loadTriage: () => Promise<void>;
  /** Ouvre un point de tri pour une opération, ou à l'entrée d'un hôpital de campagne. */
  openTriagePoint: (body: NewTriagePointBody) => Promise<TriageResult>;
  /** Renomme, ferme ou rouvre un point. */
  changeTriagePoint: (id: string, body: TriagePointChangeBody) => Promise<TriageResult>;
  /** Retire un point sans fiche (Super Administrateur). */
  deleteTriagePoint: (id: string) => Promise<TriageResult>;
  /** Enregistre une victime triée. */
  recordTriageVictim: (body: NewTriageVictimBody) => Promise<TriageResult>;
  /** Retrie une victime. */
  retriageVictim: (id: string, body: RetriageBody) => Promise<TriageResult>;
  /** Demande un lit à un établissement. */
  askBed: (id: string, body: BedRequestBody) => Promise<TriageResult>;
  /** Le corps part vers une morgue : la fiche se ferme (ADR 0070). */
  entrustBody: (id: string, body: EntrustBodyBody) => Promise<TriageResult>;
  /** Répond pour l'établissement sollicité : lit réservé, ou refus motivé. */
  answerBed: (id: string, body: BedAnswerBody) => Promise<TriageResult>;
  /** Rend le lit demandé ou réservé. */
  cancelBed: (id: string) => Promise<TriageResult>;
  /** Départ, arrivée, retour, admission sur place, sortie. */
  moveTriageVictim: (id: string, move: TriageMoveBody["move"]) => Promise<TriageResult>;
  /** Retire une fiche (Super Administrateur). */
  deleteTriageVictim: (id: string) => Promise<TriageResult>;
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

export const createTriageSlice: StateCreator<ArgosState, [], [], TriageSlice> = (set, get) => {
  /** Applique la réponse d'un geste : le tableau rendu remplace le précédent. */
  const apply = async (call: () => Answer<TriageBoardView>): Promise<TriageResult> => {
    const res = await run(call);
    if (res.ok) {
      gestes += 1;
      set({ triageBoard: res.data, triageStatus: "ready" });
    } else if (res.reason === "conflict") {
      // Fiche retirée, point fermé, lit pris sur un autre poste : on relit.
      void get().loadTriage();
    }
    return res;
  };

  return {
    triageBoard: null,
    triageStatus: "idle",
    loadTriage: () => {
      const permissions = get().permissions;
      // Droits pas encore lus : on attend ; l'écran relance quand ils arrivent.
      if (permissions === null) return Promise.resolve();
      if (!mayRead(permissions, "triage:view")) {
        set({ triageBoard: null, triageStatus: "denied" });
        return Promise.resolve();
      }
      if (enCours) {
        encore = true;
        return enCours;
      }
      if (get().triageBoard === null) set({ triageStatus: "loading" });
      const avant = gestes;
      enCours = (async () => {
        try {
          const res = await api.getTriage();
          if (avant !== gestes) return;
          if (res.data) set({ triageBoard: res.data, triageStatus: "ready" });
          else if (res.response.status === 403) set({ triageBoard: null, triageStatus: "denied" });
          // Serveur muet : le dernier tableau lu reste affiché.
          else set((s) => ({ triageStatus: s.triageBoard ? "ready" : "error" }));
        } catch {
          set((s) => ({ triageStatus: s.triageBoard ? "ready" : "error" }));
        }
      })().finally(() => {
        enCours = null;
        if (encore) {
          encore = false;
          void get().loadTriage();
        }
      });
      return enCours;
    },
    openTriagePoint: (body) => apply(() => api.openTriagePoint(body)),
    changeTriagePoint: (id, body) => apply(() => api.changeTriagePoint(id, body)),
    deleteTriagePoint: (id) => apply(() => api.deleteTriagePoint(id)),
    recordTriageVictim: (body) => apply(() => api.recordTriageVictim(body)),
    retriageVictim: (id, body) => apply(() => api.retriageVictim(id, body)),
    askBed: (id, body) => apply(() => api.askTriageBed(id, body)),
    answerBed: (id, body) => apply(() => api.answerTriageBed(id, body)),
    cancelBed: (id) => apply(() => api.cancelTriageBed(id)),
    moveTriageVictim: (id, move) => apply(() => api.moveTriageVictim(id, { move })),
    entrustBody: (id, body) => apply(() => api.entrustTriageBody(id, body)),
    deleteTriageVictim: (id) => apply(() => api.deleteTriageVictim(id)),
  };
};
