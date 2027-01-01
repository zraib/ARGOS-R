"use client";

import { useId, useState } from "react";
import { PanelSection } from "@/components/map/parts/Panel";
import { lbl } from "@/components/map/parts/simui";
import { Icon } from "@/components/ui/Icon";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { coordText, currentMapCenter, type LngLat } from "@/lib/map/vue";
import { useModules } from "@/lib/store";
import { readPoint } from "@/lib/tracings";

/** Les points d'un dessin : ceux qu'on a posés, et de quoi en ajouter un sans toucher la carte (radio, clavier). */
export function DraftPoints({ pts, many, onAdd, onRemove }: { pts: readonly LngLat[]; /** Les points se suivent, numérotés. */ many: boolean; onAdd: (ll: LngLat) => void; onRemove: (i: number) => void }) {
  const d = useModules().traces.draw;
  const uid = useId();
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const add = () => {
    const at = readPoint(typed);
    setBad(!at);
    if (!at) return;
    onAdd(at);
    setTyped("");
  };
  const small = "flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-semibold text-fg transition-colors hover:bg-surface-3 disabled:opacity-40 lg:min-h-8";
  return (
    <PanelSection
      title={many ? d.points : undefined}
      action={
        many && pts.length > 0 ? (
          <button type="button" className="text-[12px] font-medium text-accent hover:underline max-lg:min-h-11" onClick={() => onRemove(pts.length - 1)}>
            {d.undo}
          </button>
        ) : undefined
      }
    >
      {pts.length > 0 && (
        <ol className={`max-h-[30vh] divide-y divide-line overflow-y-auto overscroll-contain ${MAP_WELL}`}>
          {pts.map((p, i) => (
            <li key={`${i}-${p[0]}-${p[1]}`} className="flex items-center gap-2 ps-2.5">
              {many && <span className="w-5 shrink-0 font-semibold tabular-nums text-accent">{i + 1}</span>}
              <span dir="ltr" className="min-w-0 flex-1 truncate py-1.5 font-mono text-[12px] tabular-nums text-fg rtl:text-right">{coordText(p[1])}, {coordText(p[0])}</span>
              <button
                type="button"
                onClick={() => onRemove(i)}
                aria-label={tpl(d.remove, { n: i + 1 })}
                title={tpl(d.remove, { n: i + 1 })}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-danger-500/10 hover:text-red-700 dark:hover:text-danger-400 lg:h-8 lg:w-8"
              >
                <Icon path={UI_ICONS.close} size={12} strokeWidth={2.4} />
              </button>
            </li>
          ))}
        </ol>
      )}
      {/* Un point donné par radio s'écrit ; au clavier, le centre de la vue en pose un aussi. */}
      <div>
        <label htmlFor={`${uid}-ll`} className={`mb-1 block ${lbl}`}>{d.coords}</label>
        <div className="flex gap-1.5">
          <input
            id={`${uid}-ll`}
            dir="ltr"
            className={`${MAP_FIELD} min-w-0 flex-1 font-mono`}
            value={typed}
            placeholder={d.coords_ph}
            autoComplete="off"
            aria-invalid={bad || undefined}
            aria-describedby={bad ? `${uid}-bad` : undefined}
            onChange={(e) => {
              setTyped(e.target.value);
              setBad(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") add();
            }}
          />
          <button type="button" className={small} disabled={typed.trim() === ""} onClick={add}>{d.coords_add}</button>
          <button type="button" className={`${small} px-3`} aria-label={d.center} title={d.center} onClick={() => onAdd(currentMapCenter())}>
            <Icon path={UI_ICONS.target} size={15} />
          </button>
        </div>
        {bad && <p id={`${uid}-bad`} role="alert" className="mt-1 text-[12px] text-red-700 dark:text-danger-400">{d.coords_bad}</p>}
      </div>
    </PanelSection>
  );
}
