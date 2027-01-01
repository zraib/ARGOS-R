// ============================================================================
// IRIS — tableau ORSEC de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semé une seule fois, quand la station n'a encore rien enregistré. Ses
// identifiants commencent par `demo-` : passer à `SEED_DEMO_DATA=off` retire
// ce qui en reste, et garde ce qu'un opérateur a écrit.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import { DEMO_DONE, DEMO_QUAKE, DEMO_STEPS, demoClock } from "@/common/demo-quake";
import type { OrsecEntry, OrsecState } from "@/modules/orsec/domain/orsec";

export const DEMO_PREFIX = "demo-";

export function demoOrsecState(now: Date): OrsecState {
  const at = demoClock(now);
  const by = (name: string) => ({ author: `${DEMO_PREFIX}dos`, authorName: name });
  const plan = `${DEMO_QUAKE.planId} · ${DEMO_QUAKE.planName}`;
  // La main courante suit l'opération : les actions du plan séisme y sont à leur heure (demo-plans.ts).
  const journal: OrsecEntry[] = [
    { id: "demo-j-1", kind: "activation" as const, at: at(DEMO_STEPS.orsec), ...by(DEMO_PEOPLE.wali), text: "" },
    { id: "demo-j-6", kind: "plan_activation" as const, at: at(DEMO_STEPS.plan), ...by(DEMO_PEOPLE.wali), text: plan },
    { id: "demo-j-5", kind: "decision" as const, at: at(45), ...by(DEMO_PEOPLE.coia), text: "Passage en vigilance renforcée — mobilisation générale des HMC." },
    ...DEMO_DONE.map((d) => ({ id: `demo-j-${d.id}`, kind: "plan_action" as const, at: at(d.at), ...by(d.byName), text: `${plan} : ${d.text}` })),
    { id: "demo-j-2", kind: "decision" as const, at: at(190), ...by(DEMO_PEOPLE.farChef), text: "Déploiement HMC Amizmiz (60 lits) et Talat N'Yaaqoub (40 lits)." },
    { id: "demo-j-3", kind: "decision" as const, at: at(240), ...by(DEMO_PEOPLE.pcoOperations), text: "Priorité déblaiement axe RP2010 — réouverture visée à 14 h." },
    { id: "demo-j-4", kind: "decision" as const, at: at(300), ...by(DEMO_PEOPLE.farChef), text: "Ouverture du pont aérien Agadir–Amizmiz (7e RA)." },
  ].sort((a, b) => a.at.localeCompare(b.at));
  return {
    activation: { active: true, since: at(DEMO_STEPS.orsec), by: `${DEMO_PREFIX}dos`, byName: DEMO_PEOPLE.wali },
    organisation: [
      { id: "demo-org-1", echelon: "wali", role: "Wali, chef du PC opérationnel", name: DEMO_PEOPLE.wali },
      { id: "demo-org-2", echelon: "pco", role: "PC opérationnel, secrétariat et synthèse", name: DEMO_PEOPLE.secretariat },
      { id: "demo-org-3", echelon: "coia", role: "Centre opérationnel interarmées", name: DEMO_PEOPLE.coia },
      { id: "demo-org-4", echelon: "far", role: "Chef du PC FAR", name: DEMO_PEOPLE.farChef },
      { id: "demo-org-5", echelon: "pct", role: "Chef du PC tactique", name: DEMO_PEOPLE.pctChef },
      { id: "demo-org-6", echelon: "pco", role: "PC opérationnel, cellule communication", name: DEMO_PEOPLE.pcoCommunication },
    ],
    duty: [
      { id: "demo-duty-1", role: "Officier de permanence de l'État-major", name: "Capitaine R. Idrissi" },
      { id: "demo-duty-2", role: "Régulateur médical", name: "Méd. Col. A. Fassi" },
      { id: "demo-duty-3", role: "PC FAR, planification et renseignement", name: DEMO_PEOPLE.farPlanification },
    ],
    journal,
    seq: 0,
  };
}

/** L'organigramme de démonstration d'une station déjà ouverte reçoit ses échelons ; celui d'un opérateur reste le sien. */
export function refreshDemo(state: OrsecState, now: Date): OrsecState {
  const demo = new Map(demoOrsecState(now).organisation.map((p) => [p.id, p.echelon]));
  if (!state.organisation.some((p) => !p.echelon && demo.has(p.id))) return state;
  return { ...state, organisation: state.organisation.map((p) => (!p.echelon && demo.has(p.id) ? { ...p, echelon: demo.get(p.id) } : p)) };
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
