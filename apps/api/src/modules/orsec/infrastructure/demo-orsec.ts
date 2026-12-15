// ============================================================================
// IRIS — tableau ORSEC de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semé une seule fois, quand la station n'a encore rien enregistré. Ses
// identifiants commencent par `demo-` : passer à `SEED_DEMO_DATA=off` retire
// ce qui en reste, et garde ce qu'un opérateur a écrit.
// ============================================================================

import type { OrsecState } from "@/modules/orsec/domain/orsec";

export const DEMO_PREFIX = "demo-";

export function demoOrsecState(now: Date): OrsecState {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const by = (name: string) => ({ author: `${DEMO_PREFIX}dos`, authorName: name });
  return {
    activation: { active: true, since: ago(2 * 24 * 60 + 35), by: `${DEMO_PREFIX}dos`, byName: "Gén. R. Alaoui" },
    organisation: [
      { id: "demo-org-1", role: "Directeur des Opérations de Secours", name: "Gén. R. Alaoui" },
      { id: "demo-org-2", role: "Commandant des Opérations de Secours", name: "Col. K. Benjelloun" },
      { id: "demo-org-3", role: "Chef Section Opérations", name: "Col. M. El Fassi" },
      { id: "demo-org-4", role: "Chef Section Logistique", name: "Lt-Col. S. Amrani" },
      { id: "demo-org-5", role: "Chef Section Planification", name: "Lt-Col. A. Tazi" },
      { id: "demo-org-6", role: "Officier de Communication", name: "Cdt. H. Berrada" },
    ],
    duty: [
      { id: "demo-duty-1", role: "Officier de permanence EMG", name: "Col. K. Benjelloun" },
      { id: "demo-duty-2", role: "Régulateur médical", name: "Méd. Col. A. Fassi" },
      { id: "demo-duty-3", role: "Officier renseignement", name: "Cdt. N. Chraibi" },
    ],
    journal: [
      { id: "demo-j-1", kind: "activation", at: ago(2 * 24 * 60 + 35), ...by("Gén. R. Alaoui"), text: "" },
      // Le plan séisme du registre des plans, déclenché avec ORSEC (demo-plans.ts).
      { id: "demo-j-6", kind: "plan_activation", at: ago(2 * 24 * 60 + 30), ...by("Gén. R. Alaoui"), text: "PL-014 · ORSEC Séisme — Haut Atlas" },
      { id: "demo-j-2", kind: "decision", at: ago(10 * 60), ...by("Gén. R. Alaoui"), text: "Déploiement HMC Amizmiz (60 lits) et Talat N'Yaaqoub (40 lits)." },
      { id: "demo-j-3", kind: "decision", at: ago(95), ...by("Col. M. El Fassi"), text: "Priorité déblaiement axe RP2010 — réouverture visée 14h00." },
      { id: "demo-j-4", kind: "decision", at: ago(65), ...by("Col. K. Benjelloun"), text: "Ouverture du pont aérien Agadir–Amizmiz (7e RA)." },
      { id: "demo-j-5", kind: "decision", at: ago(40), ...by("Gén. R. Alaoui"), text: "Passage au niveau ORSEC renforcé — mobilisation générale des HMC." },
    ],
    seq: 0,
  };
}

/** Retire ce qui est encore la démonstration ; rend le nombre d'éléments retirés. */
export function withoutDemo(state: OrsecState): { state: OrsecState; removed: number } {
  const keep = <T extends { id: string }>(list: T[]) => list.filter((x) => !x.id.startsWith(DEMO_PREFIX));
  const organisation = keep(state.organisation);
  const duty = keep(state.duty);
  const journal = keep(state.journal);
  const demoActivation = (state.activation.by ?? "").startsWith(DEMO_PREFIX);
  const removed =
    state.organisation.length - organisation.length +
    (state.duty.length - duty.length) +
    (state.journal.length - journal.length) +
    (demoActivation ? 1 : 0);
  return {
    state: { ...state, organisation, duty, journal, activation: demoActivation ? { active: false } : state.activation },
    removed,
  };
}
