"use client";

import { Pill, type Tone } from "@/components/ui/Pill";
import { Icon } from "@/components/ui/Icon";
import type { Trace, TraceHit } from "@/lib/families";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";

const SOURCE_ICON: Record<Trace["source"], string> = { shelter: NAV_ICONS.shelters, hospital: UI_ICONS.hospitals, field: UI_ICONS.map, morgue: NAV_ICONS.morgue };
const STATE_TONE: Record<Trace["state"], Tone> = { sheltered: "green", left: "blue", injured: "amber", missing: "purple", dead: "red" };

/** Ce qu'un registre dit d'une personne : son état, le nom qu'il porte, où elle est. */
export function TraceBody({ trace, closeness, fresh = false, compact = false }: { trace: Trace; closeness?: TraceHit["closeness"]; fresh?: boolean; compact?: boolean }) {
  const f = useModules().familles;
  const t = f.trace;
  const { n, when } = useFormat();
  const facts = [
    trace.people !== undefined && (trace.people === 1 ? t.family_of.one : tpl(t.family_of.many, { n: n(trace.people) })),
    trace.sex === "m" ? f.request.m : trace.sex === "f" ? f.request.f : false,
    trace.age !== undefined && tpl(t.years, { n: n(trace.age) }),
    trace.state === "dead" && (trace.signed ? t.signed : t.unsigned),
  ].filter(Boolean);
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span aria-hidden className={`grid shrink-0 place-items-center rounded-lg border border-line bg-surface-2 text-fg-2 ${compact ? "h-8 w-8" : "h-10 w-10"}`}>
        <Icon path={SOURCE_ICON[trace.source]} size={compact ? 15 : 18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone={STATE_TONE[trace.state]} label={t.state[trace.state]} size="sm" />
          {fresh && <Pill tone="gold" label={f.search.fresh} size="sm" />}
          {closeness && <span className={`text-[11px] font-medium ${closeness === "exact" ? "text-sec" : "text-fg-3"}`}>{t.closeness[closeness]}</span>}
        </div>
        <p dir="auto" className={`mt-1 break-words font-semibold leading-snug text-fg [text-align:match-parent] ${compact ? "text-[13px]" : "text-sm"}`}>{trace.name}</p>
        <p className="mt-0.5 break-words text-[13px] leading-snug text-fg-2">
          {t.source[trace.source]} · <bdi>{trace.place.name}</bdi>
          {trace.to && (
            <>
              {" → "}
              {f.to[trace.to.kind]}
              {trace.to.name && (
                <>
                  {" · "}
                  <bdi>{trace.to.name}</bdi>
                </>
              )}
            </>
          )}
        </p>
        {!compact && (
          <p className="mt-1 text-xs leading-relaxed text-fg-3">
            {[...facts, tpl(t.updated, { when: when(trace.at) })].join(" · ")}
            {trace.reference && (
              <>
                {" · "}
                <span dir="ltr" className="font-mono">{trace.reference}</span>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
