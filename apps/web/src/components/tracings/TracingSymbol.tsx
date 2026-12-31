import { MAP_INK, MAP_PAPER, MAP_STATE, TRACING_COLOR } from "@/lib/map/palette";
import type { TracingKind, TracingRule, TracingState } from "@/lib/tracings";

/** Le symbole d'un tracé, tel que la carte le montre : la couleur dit la consigne, le tireté dit « prévu ». */
export function TracingSymbol({ kind, rule, state = "active", size = 22 }: { kind: TracingKind; rule?: TracingRule; state?: TracingState; size?: number }) {
  const color = state === "lifted" || !rule ? MAP_STATE.neutral : TRACING_COLOR[rule];
  const dash = state === "planned" ? "3.4 2.6" : undefined;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      {kind === "perimeter" && <path d="M12 3.2l8 5.2-2.2 11H6.2L4 8.4z" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={2.2} strokeLinejoin="round" strokeDasharray={dash} />}
      {kind === "route" && (
        <>
          <path d="M4 19c1-7 6-4 8-8s4-5 8-6" stroke={color} strokeWidth={3} strokeLinecap="round" strokeDasharray={dash} />
          <circle cx={4} cy={19} r={2} fill={color} />
          <circle cx={20} cy={5} r={2} fill={color} />
        </>
      )}
      {kind === "roadblock" && (
        <>
          <rect x={3} y={3} width={18} height={18} rx={5.5} fill={state === "planned" ? "none" : color} stroke={state === "planned" ? color : MAP_INK} strokeWidth={1.6} strokeDasharray={dash} />
          <path d={rule === "rescue" ? "M7 10h3.4v4H7zM13.6 10H17v4h-3.4z" : "M7 10h10v4H7z"} fill={state === "planned" ? color : MAP_PAPER} />
        </>
      )}
    </svg>
  );
}
