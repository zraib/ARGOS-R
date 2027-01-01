import type { HospitalKind } from "@/lib/types";
import { PinIcon } from "@/components/map/PinIcon";
import { healthPin } from "@/lib/map/markers";

/**
 * Symbole d'un établissement de santé : le repère même de la carte, pour que
 * légendes, filtres et cartographie partagent la même grammaire.
 * Carré arrondi = militaire, rond = civil ; H = hôpital, tente = de campagne.
 */
export function HealthGlyph({ kind, size = 18 }: { kind: HospitalKind; size?: number }) {
  return <PinIcon spec={healthPin(kind)} size={size} />;
}
