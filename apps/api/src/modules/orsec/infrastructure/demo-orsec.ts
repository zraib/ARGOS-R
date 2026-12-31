// ============================================================================
// IRIS — tableau ORSEC de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semé une seule fois, quand la station n'a encore rien enregistré. Ses
// identifiants commencent par `demo-` : passer à `SEED_DEMO_DATA=off` retire
// ce qui en reste, et garde ce qu'un opérateur a écrit.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { OrsecState } from "@/modules/orsec/domain/orsec";

export const DEMO_PREFIX = "demo-";

export function demoOrsecState(now: Date): OrsecState {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const by = (name: string) => ({ author: `${DEMO_PREFIX}dos`, authorName: name });
  return {
    activation: { active: true, since: ago(2 * 24 * 60 + 35), by: `${DEMO_PREFIX}dos`, byName: DEMO_PEOPLE.wali },
    organisation: [
      { id: "demo-org-1", role: "Wali, chef du PC opérationnel", name: DEMO_PEOPLE.wali },
      { id: "demo-org-2", role: "PC opérationnel, secrétariat et synthèse", name: DEMO_PEOPLE.secretariat },
      { id: "demo-org-3", role: "Centre opérationnel interarmées", name: DEMO_PEOPLE.coia },
      { id: "demo-org-4", role: "Chef du PC FAR", name: DEMO_PEOPLE.farChef },
      { id: "demo-org-5", role: "Chef du PC tactique", name: DEMO_PEOPLE.pctChef },
      { id: "demo-org-6", role: "PC opérationnel, cellule communication", name: DEMO_PEOPLE.pcoCommunication },
    ],
    duty: [
      { id: "demo-duty-1", role: "Officier de permanence de l'État-major", name: "Capitaine R. Idrissi" },
      { id: "demo-duty-2", role: "Régulateur médical", name: "Méd. Col. A. Fassi" },
      { id: "demo-duty-3", role: "PC FAR, planification et renseignement", name: DEMO_PEOPLE.farPlanification },
    ],
    journal: [
      { id: "demo-j-1", kind: "activation", at: ago(2 * 24 * 60 + 35), ...by(DEMO_PEOPLE.wali), text: "" },
      // Le plan séisme du registre des plans, déclenché avec ORSEC (demo-plans.ts).
      { id: "demo-j-6", kind: "plan_activation", at: ago(2 * 24 * 60 + 30), ...by(DEMO_PEOPLE.wali), text: "PL-014 · ORSEC Séisme — Haut Atlas" },
      { id: "demo-j-2", kind: "decision", at: ago(10 * 60), ...by(DEMO_PEOPLE.farChef), text: "Déploiement HMC Amizmiz (60 lits) et Talat N'Yaaqoub (40 lits)." },
      { id: "demo-j-3", kind: "decision", at: ago(95), ...by(DEMO_PEOPLE.pcoOperations), text: "Priorité déblaiement axe RP2010 — réouverture visée à 14 h." },
      { id: "demo-j-4", kind: "decision", at: ago(65), ...by(DEMO_PEOPLE.farChef), text: "Ouverture du pont aérien Agadir–Amizmiz (7e RA)." },
      { id: "demo-j-5", kind: "decision", at: ago(40), ...by(DEMO_PEOPLE.coia), text: "Passage en vigilance renforcée — mobilisation générale des HMC." },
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
