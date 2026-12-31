"use client";

// ============================================================================
// IRIS — le parcours d'une victime en quatre temps : triée, lit réservé, en
// route, admise. Ce qui est fait porte son heure ; le temps en cours est
// cerclé et dit ce qu'on attend.
// ============================================================================

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useFormat } from "@/lib/i18n/useFormat";
import { useModules } from "@/lib/store";
import { pathOf, type PathStep, type TriageVictim } from "@/lib/triage";

const ICON: Record<PathStep, string> = { tagged: UI_ICONS.target, bed: UI_ICONS.beds, route: UI_ICONS.ambulance, admitted: UI_ICONS.hospitals };

export function VictimPath({ victim }: { victim: TriageVictim }) {
  const e = useModules().evacuation;
  const f = useFormat();
  const marks = pathOf(victim);
  if (marks.length === 0) return null;
  return (
    <ol aria-label={e.path} className="grid grid-cols-4">
      {marks.map((k, i) => (
        <li key={k.step} className="relative flex min-w-0 flex-col items-center gap-1.5 px-1 text-center" {...(k.state === "now" ? { "aria-current": "step" as const } : {})}>
          {i > 0 && <span aria-hidden className={`absolute end-1/2 top-[17px] h-0.5 w-full ${k.state === "todo" ? "bg-line" : "bg-sec/60"}`} />}
          <span
            aria-hidden
            className={`relative z-[1] flex h-9 w-9 items-center justify-center rounded-full border ${
              k.state === "done" ? "border-sec bg-sec text-surface" : k.state === "now" ? "border-2 border-sec bg-surface text-sec" : "border-line-strong bg-surface text-fg-3"
            }`}
          >
            <Icon path={ICON[k.step]} size={16} />
          </span>
          <span className={`text-xs leading-tight ${k.state === "todo" ? "text-fg-3" : "font-semibold text-fg"}`}>{k.state === "done" ? e.steps[k.step] : e.steps_now[k.step]}</span>
          {k.at && <span className="font-mono text-[11px] tabular-nums text-fg-3">{f.time(k.at)}</span>}
        </li>
      ))}
    </ol>
  );
}
