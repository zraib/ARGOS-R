// ============================================================================
// IRIS — le déroulé du séisme de démonstration
//
// Le tableau ORSEC et le registre des plans racontent la même opération
// (INC-2616) : le plan séisme se déclenche après la secousse, jamais avant, et
// la main courante inscrit les actions que le plan montre faites.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";

export const DEMO_QUAKE = { incidentId: "INC-2616", planId: "PL-014", planName: "ORSEC Séisme — Haut Atlas" } as const;

/** Minutes après la secousse. */
export const DEMO_STEPS = { orsec: 25, plan: 30 } as const;

/** Les actions déjà faites du plan séisme, dans l'ordre où elles l'ont été. */
export const DEMO_DONE: readonly { id: string; text: string; at: number; byName: string }[] = [
  { id: "A-1", text: "Activer le PC FAR et désigner son chef", at: 40, byName: DEMO_PEOPLE.coia },
  { id: "A-2", text: "Reconnaître par hélicoptère les vallées isolées", at: 80, byName: DEMO_PEOPLE.farOperations },
  { id: "A-3", text: "Fermer les routes menacées d'éboulement", at: 105, byName: DEMO_PEOPLE.pctSecurite },
  { id: "A-5", text: "Publier un premier communiqué : numéros d'urgence, zones à éviter", at: 120, byName: DEMO_PEOPLE.pcoCommunication },
  { id: "A-4", text: "Recenser les douars isolés avec les autorités locales", at: 150, byName: DEMO_PEOPLE.pcoOperations },
  { id: "A-6", text: "Déployer les hôpitaux de campagne au plus près des vallées", at: 185, byName: DEMO_PEOPLE.farLogistique },
];

/**
 * L'heure d'un pas, en minutes après la secousse de 06 h 42. Une station ouverte
 * peu après resserre le déroulé : rien n'est daté du futur.
 */
export function demoClock(now: Date): (minutes: number) => string {
  const quake = new Date(now);
  quake.setHours(6, 42, 0, 0);
  if (quake.getTime() > now.getTime()) quake.setDate(quake.getDate() - 1);
  const pace = Math.min(1, (now.getTime() - quake.getTime()) / 60_000 / 600);
  return (minutes) => new Date(quake.getTime() + minutes * pace * 60_000).toISOString();
}
