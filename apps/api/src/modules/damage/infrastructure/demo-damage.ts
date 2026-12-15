// ============================================================================
// IRIS — relevé des dommages de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semé une seule fois, quand la station n'a encore rien enregistré. Chaque
// fiche porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire ce qui en
// reste, et garde les fiches ouvertes par les agents.
// ============================================================================

import type { DamageAssessment, DamageEvaluation, DamageGrade, DamageState, Habitability } from "@/modules/damage/domain/damage";

export function demoDamageState(now: Date): DamageState {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const by = (name: string) => ({ assessor: "demo-terrain", assessorName: name });
  const evaluation = (grade: DamageGrade, habitability: Habitability, minutes: number, name: string, note = ""): DamageEvaluation => ({
    grade,
    habitability,
    note,
    at: ago(minutes),
    ...by(name),
  });
  const fiche = (id: string, building: string, zone: string, current: DamageEvaluation, history: DamageEvaluation[] = []): DamageAssessment => ({
    id,
    building,
    zone,
    ...current,
    history,
    seeded: true,
  });
  return {
    items: [
      fiche("EV-8765", "Château d'eau", "Amizmiz", evaluation(1, "ok", 70 * 60, "Sgt. H. Sebti", "Fissures fines sur l'enduit, cuve étanche.")),
      fiche("EV-8770", "Habitat collectif", "Moulay Brahim", evaluation(2, "ok", 44 * 60, "Lt. K. Bouazza")),
      fiche("EV-8775", "Réseau électrique", "Asni", evaluation(3, "restricted", 39 * 60, "Cpl. T. Bennis", "Deux pylônes inclinés ; périmètre de 30 m.")),
      fiche("EV-8779", "Habitat rural (pisé)", "Douar Imghrasse", evaluation(5, "no", 35 * 60, "Adj. R. Rahmouni", "Effondrement total, 14 foyers relogés au camp de toile.")),
      fiche("EV-8784", "Dispensaire", "Ouirgane", evaluation(3, "restricted", 20 * 60, "Méd. Cdt. S. Ouazzani", "Aile ouest fermée ; consultations dans la cour.")),
      fiche("EV-8788", "Mosquée", "Talat N'Yaaqoub", evaluation(4, "restricted", 17 * 60, "Cne. Y. El Amrani", "Minaret fissuré, accès interdit au périmètre nord.")),
      fiche(
        "EV-8792",
        "Pont routier",
        "Oued Rheraya",
        evaluation(4, "no", 15 * 60, "Sgt. H. Sebti", "Pile centrale déchaussée après la réplique ; circulation coupée."),
        [evaluation(3, "restricted", 31 * 60, "Sgt. H. Sebti", "Joint de dilatation ouvert ; une voie, 3,5 t au plus.")],
      ),
      fiche("EV-8796", "Habitat collectif", "Tahannaout", evaluation(2, "ok", 13 * 60, "Lt. K. Bouazza")),
      fiche("EV-8799", "École primaire", "Amizmiz", evaluation(3, "restricted", 95, "Adj. R. Rahmouni", "Deux classes condamnées ; préau utilisable.")),
      fiche("EV-8801", "Habitat rural (pisé)", "Douar Tnirt", evaluation(5, "no", 70, "Cne. Y. El Amrani")),
    ],
    seq: 8801,
  };
}

/** Retire les fiches de démonstration ; rend le nombre de fiches retirées. */
export function withoutDemo(state: DamageState): { state: DamageState; removed: number } {
  const items = state.items.filter((d) => d.seeded !== true);
  return { state: { ...state, items }, removed: state.items.length - items.length };
}
