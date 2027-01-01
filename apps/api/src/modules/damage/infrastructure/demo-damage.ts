// ============================================================================
// IRIS — relevé des dommages de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semé une seule fois, quand la station n'a encore rien enregistré. Chaque
// fiche porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire ce qui en
// reste, et garde les fiches ouvertes par les agents.
// ============================================================================

import type { DamageAssessment, DamageEvaluation, DamageGrade, DamageKind, DamageState, Habitability } from "@/modules/damage/domain/damage";

type Place = Pick<DamageAssessment, "incidentId" | "kind" | "building" | "zone" | "ll">;

export function demoDamageState(now: Date): DamageState {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const seen = (grade: DamageGrade, habitability: Habitability, minutes: number, name: string, note = "", displaced = 0): DamageEvaluation => ({
    grade,
    habitability,
    displaced,
    note,
    at: ago(minutes),
    assessor: "demo-terrain",
    assessorName: name,
  });
  const on = (incidentId: string) => (kind: DamageKind, building: string, zone: string, ll: [number, number]): Place => ({ incidentId, kind, building, zone, ll });
  const [seisme, crue] = [on("INC-2616"), on("INC-2617")];
  const fiche = (n: number, place: Place, current: DamageEvaluation, ...history: DamageEvaluation[]): DamageAssessment => ({ id: `EV-${n}`, ...place, ...current, history, seeded: true });
  return {
    items: [
      fiche(8765, seisme("network", "Château d'eau", "Amizmiz", [-8.243, 31.226]), seen(1, "ok", 300, "Sgt. H. Sebti", "Fissures fines sur l'enduit, cuve étanche.")),
      fiche(8770, seisme("housing", "Immeuble de trois étages", "Moulay Brahim", [-7.967, 31.287]), seen(2, "ok", 285, "Lt. K. Bouazza")),
      fiche(8775, seisme("network", "Ligne électrique", "Asni", [-7.971, 31.243]), seen(3, "restricted", 270, "Cpl. T. Bennis", "Deux pylônes inclinés au-dessus de la piste.")),
      fiche(8779, seisme("housing", "Maisons en pisé", "Douar Imghrasse", [-8.302, 31.071]), seen(5, "no", 250, "Adj. R. Rahmouni", "Effondrement total, 14 foyers relogés au camp de toile.")),
      fiche(8784, seisme("health", "Dispensaire", "Ouirgane", [-8.086, 31.173]), seen(3, "restricted", 210, "Méd. Cdt. S. Ouazzani", "Aile ouest fermée ; consultations dans la cour.")),
      fiche(8788, seisme("public", "Mosquée", "Talat N'Yaaqoub", [-8.256, 30.984]), seen(4, "restricted", 190, "Cne. Y. El Amrani", "Minaret fissuré, il penche sur la rue du souk.")),
      fiche(
        8792,
        seisme("road", "Pont routier", "Oued Rheraya", [-7.941, 31.291]),
        seen(4, "no", 150, "Sgt. H. Sebti", "Pile centrale déchaussée après la réplique ; circulation coupée."),
        seen(3, "restricted", 290, "Sgt. H. Sebti", "Joint de dilatation ouvert ; une voie, 3,5 t au plus."),
      ),
      fiche(8796, seisme("housing", "Immeuble de deux étages", "Tahannaout", [-7.952, 31.354]), seen(2, "ok", 130, "Lt. K. Bouazza")),
      fiche(8799, seisme("public", "École primaire", "Amizmiz", [-8.236, 31.214]), seen(3, "restricted", 95, "Adj. R. Rahmouni", "Deux classes condamnées ; préau utilisable.")),
      fiche(8801, seisme("housing", "Maisons en pisé", "Douar Tnirt", [-8.358, 31.052]), seen(5, "no", 70, "Cne. Y. El Amrani", "Neuf maisons sur douze au sol. Les familles sont dehors.", 46)),
      fiche(8802, seisme("housing", "Maison à étage", "Aghbar", [-8.318, 31.018]), seen(4, "no", 40, "Cne. Y. El Amrani", "Mur porteur ouvert sur toute sa hauteur.", 11)),
      fiche(8803, crue("road", "Pont submersible", "Oued Ourika", [-7.732, 31.331]), seen(4, "no", 120, "Lt. S. Bennani", "Tablier emporté sur huit mètres.")),
      fiche(8804, crue("housing", "Maisons de la rive droite", "Setti Fatma", [-7.676, 31.226]), seen(3, "restricted", 85, "Lt. S. Bennani", "Eau montée à un mètre ; les rez-de-chaussée sont à sécher.", 18)),
    ],
    seq: 8804,
  };
}

/**
 * Une démonstration semée avant l'ADR 0092 n'a ni opération ni point : elle
 * les prend ici.
 */
export function placedDemo(state: DamageState, now: Date): DamageState | null {
  if (!state.items.some((d) => d.seeded && !d.incidentId)) return null;
  const demo = demoDamageState(now);
  const known = new Map(demo.items.map((d) => [d.id, d]));
  const items = state.items.map((d) => {
    const from = d.seeded && !d.incidentId ? known.get(d.id) : undefined;
    return from ? { ...d, incidentId: from.incidentId, kind: from.kind, building: from.building, zone: from.zone, ll: from.ll, displaced: d.history.length === from.history.length ? from.displaced : d.displaced } : d;
  });
  return { ...state, items };
}

/** Retire les fiches de démonstration ; rend le nombre de fiches retirées. */
export function withoutDemo(state: DamageState): { state: DamageState; removed: number } {
  const items = state.items.filter((d) => d.seeded !== true);
  return { state: { ...state, items }, removed: state.items.length - items.length };
}
