import { PinIcon } from "@/components/map/PinIcon";
import { tracingIcon } from "@/lib/map/markers";
import { MAP_STATE } from "@/lib/map/palette";
import type { TracingKind, TracingRule, TracingState } from "@/lib/tracings";

/** Le symbole d'un tracé, le même que sur la carte : la couleur dit la consigne, le contour dit « prévu ». */
export function TracingSymbol({ kind, rule, state = "active", size = 22 }: { kind: TracingKind; rule?: TracingRule; state?: TracingState; size?: number }) {
  const spec = tracingIcon({ kind, rule: rule ?? "closed", state });
  return <PinIcon spec={rule ? spec : { ...spec, color: MAP_STATE.neutral }} size={size} />;
}
