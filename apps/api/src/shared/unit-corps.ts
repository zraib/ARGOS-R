// ============================================================================
// ARGOS — corps d'appartenance d'une unité
//
// Une unité relève d'un corps : Forces Armées Royales, Gendarmerie Royale,
// Sûreté nationale (DGSN) ou Protection Civile. Le corps ne donne aucun droit
// et ne change aucun calcul : il dit à qui l'on parle quand on engage une
// unité, et il range le réseau d'action (OPSnet) comme le terrain le lit.
// Absent : le corps n'a pas été déclaré, ce qui ne veut pas dire « aucun ».
// ============================================================================

export const UNIT_CORPS = ["far", "gr", "dgsn", "pc"] as const;
export type UnitCorps = (typeof UNIT_CORPS)[number];
