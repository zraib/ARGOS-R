import type { Signal, Tile } from "@/components/console";
import type { Dict } from "@/lib/i18n/translations";
import type { Incident } from "@/lib/types";

const SEVERITIES: readonly { value: Incident["sev"]; signal: Signal }[] = [
  { value: "low", signal: "info" },
  { value: "medium", signal: "warn" },
  { value: "high", signal: "crit" },
];

/** Les trois gravités, en tuiles : la même échelle que la pastille d'un incident. */
export function SEVERITY_TILES(t: Dict): Tile<Incident["sev"]>[] {
  const label = { low: t.sev_low, medium: t.sev_med, high: t.sev_high };
  return SEVERITIES.map((s) => ({ ...s, title: label[s.value] }));
}
