"use client";

import { MeasurePoints, MeasureTotal } from "@/components/map/parts/Measure";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { MAP_SURFACE } from "@/lib/map/overlay";
import { useArgos, useDict, useModules } from "@/lib/store";

export interface DockTool {
  key: string;
  icon: string;
  label: string;
  on: boolean;
  onPick: () => void;
  /** Au doigt, la place manque : l'icône seule. */
  compact?: boolean;
}

/** Les outils de la carte, nommés, au milieu du bas : on les voit sans les chercher. */
export function Dock({ tools }: { tools: readonly DockTool[] }) {
  const c = useModules().carte;
  return (
    <div role="toolbar" aria-label={c.dock} className={`pointer-events-auto flex items-center gap-1 rounded-2xl p-1 ${MAP_SURFACE}`}>
      {tools.map((x) => (
        <button
          key={x.key}
          type="button"
          data-tool={x.key}
          aria-pressed={x.on}
          onClick={x.onPick}
          aria-label={x.label}
          className={`flex h-11 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold transition-colors focus-visible:-outline-offset-2 lg:h-10 lg:px-4 ${x.on ? "bg-accent-fill text-accent-on" : "text-fg hover:bg-surface-3"}`}
        >
          <Icon path={x.icon} size={17} strokeWidth={2} className={x.on ? "" : "text-accent"} />
          <span className={x.compact ? "max-sm:hidden" : ""}>{x.label}</span>
        </button>
      ))}
    </div>
  );
}

/** La mesure en cours : la consigne, puis la distance et les points. Fermer l'outil efface la mesure. */
export function MeasureCard() {
  const t = useDict();
  const c = useModules().carte;
  const { on, pts } = useArgos((s) => s.measure);
  const setMeasure = useArgos((s) => s.setMeasure);
  if (!on) return null;
  return (
    <section aria-label={t.map_measure} className={`pointer-events-auto flex w-[320px] max-w-full flex-col gap-1 rounded-2xl p-2 ps-3 ${MAP_SURFACE}`}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1" role="status">
          {pts.length < 2 ? <p className="text-[13px] text-fg-2">{t.map_measure_hint}</p> : <MeasureTotal />}
        </div>
        {pts.length > 0 && (
          <button type="button" onClick={() => setMeasure((m) => ({ ...m, pts: [], route: null }))} className="btn-discret min-h-11 !px-2.5 !py-1 text-[12.5px] lg:min-h-8">
            {t.flt_clear}
          </button>
        )}
        <button
          type="button"
          onClick={() => setMeasure(() => ({ on: false, pts: [], route: null }))}
          aria-label={c.close}
          title={c.close}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg lg:h-8 lg:w-8"
        >
          <Icon path={UI_ICONS.close} size={15} strokeWidth={2} />
        </button>
      </div>
      {pts.length > 0 && <MeasurePoints />}
    </section>
  );
}
