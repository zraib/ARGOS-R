// ============================================================================
// ARGOS — corps d'appartenance d'une unité
//
// Une unité relève d'un corps : Forces Armées Royales, Gendarmerie Royale,
// Sûreté nationale (DGSN), Protection Civile ou Forces auxiliaires. Le corps
// range le réseau d'action (OPSnet) comme le terrain le lit, et il dit de quel
// CÔTÉ est l'unité, donc qui l'affecte et qui la voit (`shared/sides.ts`).
// Absent : le corps n'a pas été déclaré, ce qui ne veut pas dire « aucun ».
// ============================================================================

export const UNIT_CORPS = ["far", "gr", "dgsn", "pc", "fa"] as const;
export type UnitCorps = (typeof UNIT_CORPS)[number];
