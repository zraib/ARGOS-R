"use client";

// La fiche d'une tente ou d'une salle désignée sur la maquette : ses places
// prises (répartition calculée, et dite telle), sa surface, et la distance aux
// latrines et à l'eau dans l'implantation type, devant le repère.

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { SITE_NORMS, type PlaceFacts, type SitePlan } from "@/lib/maquette";
import { useMaquetteTexts } from "./texts";

export function PlaceCard({ plan, facts, onClose, className = "" }: { plan: SitePlan; facts: PlaceFacts; onClose: () => void; className?: string }) {
  const q = useModules().maquette;
  const { n } = useFormat();
  const text = useMaquetteTexts();
  const where = [text.group(plan, facts.group), plan.levels > 1 ? text.floor(facts.level) : null].filter(Boolean).join(" · ");
  const row = (label: string, value: string, note?: string) => (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="min-w-0 text-xs text-fg-2">
        {label}
        {note && <span className="block text-[11px] text-fg-3">{note}</span>}
      </dt>
      <dd className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-fg">{value}</dd>
    </div>
  );
  return (
    <section aria-label={text.cell(facts)} aria-live="polite" className={`rounded-xl border border-line bg-surface p-3 shadow-card ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-fg">{text.cell(facts)}</h3>
          <p className="text-[11px] text-fg-3">{where}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={q.close} title={q.close} className="btn-discret -me-1.5 -mt-1.5 h-8 w-8 p-0 max-lg:h-11 max-lg:w-11">
          <Icon path={UI_ICONS.close} size={14} />
        </button>
      </div>
      <div aria-hidden className="mt-2 flex gap-0.5">
        {/* Une case par place tant qu'elles se comptent à l'œil, une barre au-delà. */}
        {facts.beds <= 24 ? (
          Array.from({ length: facts.beds }, (_, i) => <span key={i} className={`h-2.5 min-w-0 flex-1 rounded-[2px] ${i < facts.used ? "bg-sec" : "border border-dashed border-line-strong"}`} />)
        ) : (
          <span className="h-2.5 w-full overflow-hidden rounded-[3px] border border-dashed border-line-strong">
            <span className="block h-full bg-sec" style={{ width: `${(100 * facts.used) / Math.max(1, facts.beds)}%` }} />
          </span>
        )}
      </div>
      <dl className="mt-1 divide-y divide-line">
        {row(q.place_used, tpl(q.place_used_v, { u: n(facts.used), b: n(facts.beds) }), q.place_calc)}
        {row(q.place_area, tpl(q.m2, { n: n(facts.areaM2) }))}
        {facts.toiletM !== null && row(q.place_toilet, tpl(q.m, { n: n(facts.toiletM) }), tpl(q.place_norm, { n: n(SITE_NORMS.toiletMaxM) }))}
        {facts.tapM !== null && row(q.place_tap, tpl(q.m, { n: n(facts.tapM) }), tpl(q.place_norm, { n: n(SITE_NORMS.tapMaxM) }))}
      </dl>
    </section>
  );
}
