// ============================================================================
// IRIS — points de DÉMONSTRATION (`SEED_DEMO_DATA=on`) : le séisme d'Al Haouz,
// une synthèse pour le COIA et le point qu'en ont reçu les autorités civiles.
// `SEED_DEMO_DATA=off` les retire.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { PointsState } from "@/modules/points/domain/points";

export function demoPointsState(now: Date): PointsState {
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const common = { incidentId: "INC-2616", state: "strained", seeded: true } as const;
  return {
    seq: 2,
    items: [
      {
        ...common, id: "PS-0002", number: 2, audience: "civil",
        situation: "Les secours sont à l'œuvre dans les trois communes de montagne. La piste d'Aghbar reste coupée, les blessés graves partent par hélicoptère.",
        actions: "Déblaiement à Ijoukak et Talat N'Yaaqoub, tri médical à Tizi N'Test.",
        asks: "Ouvrir deux abris de plus vers Amizmiz et garder la RN10 libre pour les convois.",
        nextAt: at(95), figures: { dead: 34, injured: 187, missing: 12, sheltered: 1907 },
        by: "b.haddad", byName: DEMO_PEOPLE.farOperations, byRole: "far_operations", at: at(-25),
      },
      {
        ...common, id: "PS-0001", number: 1, audience: "coia",
        situation: "Trois douars restent inaccessibles par la route. L'HMC d'Amizmiz approche de sa capacité, les abris d'Amizmiz et de Talat N'Yaaqoub sont presque pleins.",
        actions: "Le génie rouvre la piste d'Aghbar, les évacuations se font par air.",
        asks: "Un second hôpital de campagne et un détachement de sauvetage lourd.",
        nextAt: at(80), figures: { dead: 34, injured: 187, missing: 12, sheltered: 1907, military_dead: 1, military_injured: 4, units: 2 },
        by: "b.haddad", byName: DEMO_PEOPLE.farOperations, byRole: "far_operations", at: at(-40),
      },
    ],
  };
}
