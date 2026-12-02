// Aides partagées par les composants de page.tsx (extraites, exportées).
import type { IncidentStatus, Severity } from "@/lib/types";

/** Petit libellé en capitales au-dessus d'une valeur (fiches, cartes mobiles). */
export const MICRO = "text-[11px] font-semibold uppercase tracking-wider text-fg-3";

export const SEV_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export const SEVS: Severity[] = ["high", "medium", "low"];

export const STATUSES: IncidentStatus[] = ["open", "prog", "closed"];

/** Coordonnées lisibles depuis [lng, lat]. */
export const llTxt = (ll: [number, number]) =>
  `${Math.abs(ll[1]).toFixed(3)}° ${ll[1] >= 0 ? "N" : "S"} · ${Math.abs(ll[0]).toFixed(3)}° ${ll[0] >= 0 ? "E" : "W"}`;

/** Descripteur d'un filtre de colonne — partagé entre l'en-tête du tableau et le bandeau mobile. */
export interface FilterSpec {
  key: "type" | "sev" | "region" | "st";
  label: string;
  options: { value: string; label: string }[];
  selected: string[];
  onToggle: (v: string) => void;
  onClear: () => void;
}
