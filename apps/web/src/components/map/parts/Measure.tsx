"use client";

import { Icon } from "@/components/ui/Icon";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { MAP_BTN_ON, MAP_SURFACE } from "@/lib/map/overlay";
import { useArgos, useDict, useModules } from "@/lib/store";

// ============================================================================
// L'outil de mesure : des points posés au clic, la distance qui les relie (par
// la route quand elle se calcule, à vol d'oiseau sinon), et la durée.
// ============================================================================

const STEP = "flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors disabled:opacity-30 disabled:hover:bg-transparent lg:h-7 lg:w-7";

/** Les points, dans l'ordre : réordonner, retirer. */
export function MeasurePoints() {
  const c = useModules().carte;
  const pts = useArgos((s) => s.measure.pts);
  const setMeasure = useArgos((s) => s.setMeasure);
  const move = (i: number, d: number) =>
    setMeasure((m) => {
      const j = i + d;
      if (j < 0 || j >= m.pts.length) return m;
      const n = [...m.pts];
      [n[i], n[j]] = [n[j], n[i]];
      return { ...m, pts: n };
    });
  return (
    <ol className="flex max-h-[26vh] flex-col overflow-y-auto overscroll-contain">
      {pts.map((p, i) => (
        <li key={`${p[0]},${p[1]},${i}`} className="flex items-center gap-1 ps-1 text-[12px] text-fg">
          <span className="w-4 shrink-0 font-semibold tabular-nums text-accent">{i + 1}</span>
          <span dir="ltr" className="min-w-0 flex-1 truncate font-mono tabular-nums rtl:text-right">
            {p[1].toFixed(4)}, {p[0].toFixed(4)}
          </span>
          <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className={`${STEP} hover:bg-surface-3 hover:text-fg`} aria-label={tpl(c.point_up, { n: i + 1 })} title={tpl(c.point_up, { n: i + 1 })}>
            <Icon path={UI_ICONS.caretDown} size={11} strokeWidth={2.5} className="rotate-180" />
          </button>
          <button type="button" onClick={() => move(i, 1)} disabled={i === pts.length - 1} className={`${STEP} hover:bg-surface-3 hover:text-fg`} aria-label={tpl(c.point_down, { n: i + 1 })} title={tpl(c.point_down, { n: i + 1 })}>
            <Icon path={UI_ICONS.caretDown} size={11} strokeWidth={2.5} />
          </button>
          <button
            type="button"
            onClick={() => setMeasure((m) => ({ ...m, pts: m.pts.filter((_, k) => k !== i) }))}
            className={`${STEP} hover:bg-danger-500/10 hover:text-red-700 dark:hover:text-danger-400`}
            aria-label={tpl(c.point_remove, { n: i + 1 })}
            title={tpl(c.point_remove, { n: i + 1 })}
          >
            <Icon path={UI_ICONS.close} size={11} strokeWidth={2.5} />
          </button>
        </li>
      ))}
    </ol>
  );
}

/** « 12,4 km · 18 min · Itinéraire routier » */
export function MeasureTotal() {
  const t = useDict();
  const c = useModules().carte;
  const f = useFormat();
  const route = useArgos((s) => s.measure.route);
  if (!route) return null;
  return (
    <output className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums text-fg">
      <span className="text-[17px] font-semibold">{tpl(c.val_km, { v: f.n(route.km, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</span>
      {route.min != null && <span className="text-[13px] text-fg-2">{tpl(c.val_min, { v: f.n(route.min) })}</span>}
      <span className="text-[12px] text-fg-3">{route.road ? t.map_route : t.map_direct}</span>
    </output>
  );
}

/** La barre de mesure des simulateurs : le bouton, le résultat et les points, au bas de la carte. */
export function MeasureBar() {
  const t = useDict();
  const { on, pts } = useArgos((s) => s.measure);
  const setMeasure = useArgos((s) => s.setMeasure);
  return (
    <>
      {pts.length > 0 && (
        <section aria-label={t.map_points} className={`pointer-events-auto flex w-[296px] max-w-full flex-col gap-1 rounded-xl p-2 ${MAP_SURFACE}`}>
          <MeasureTotal />
          <MeasurePoints />
        </section>
      )}
      <div className="flex max-w-[calc(100%-9.5rem)] flex-wrap items-center gap-1.5 lg:max-w-full">
        <button
          type="button"
          onClick={() => setMeasure((m) => ({ ...m, on: !m.on }))}
          aria-pressed={on}
          className={`pointer-events-auto flex h-11 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold transition-colors lg:h-10 ${MAP_SURFACE} ${
            on ? `${MAP_BTN_ON} !border-accent` : "text-fg-2 hover:bg-surface-3 hover:text-fg"
          }`}
        >
          <Icon path={UI_ICONS.ruler} size={16} strokeWidth={2} />
          {t.map_measure}
        </button>
        {pts.length > 0 && (
          <button
            type="button"
            onClick={() => setMeasure((m) => ({ ...m, pts: [], route: null }))}
            className={`pointer-events-auto flex h-11 items-center rounded-xl px-3 text-[13px] font-medium text-red-700 transition-colors hover:bg-danger-500/10 dark:text-danger-400 lg:h-10 ${MAP_SURFACE}`}
          >
            {t.flt_clear}
          </button>
        )}
        {on && pts.length === 0 && (
          <span role="status" className={`flex min-h-10 items-center rounded-xl px-3 text-[12.5px] text-fg-2 ${MAP_SURFACE}`}>
            {t.map_measure_hint}
          </span>
        )}
      </div>
    </>
  );
}
