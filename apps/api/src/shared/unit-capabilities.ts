// ============================================================================
// ARGOS — capacités d'une unité
//
// Ce qu'une unité SAIT FAIRE, déclaré sur l'unité. La répartition et le Copilot
// comparent cette liste à ce que l'incident demande. Elle vivait dans une table
// du code indexée par identifiant, qui ne connaissait que U1 à U6 : une unité
// NRBC créée ensuite était écartée d'un incident chimique « faute de NRBC ».
// Liste absente : l'unité n'a rien déclaré, ce qui ne veut pas dire « aucune ».
// ============================================================================

export const UNIT_CAPABILITIES = ["sar", "genie", "hydraulique", "medical", "logistique", "nrbc", "aeroporte", "eau", "transmissions"] as const;
export type UnitCapability = (typeof UNIT_CAPABILITIES)[number];
