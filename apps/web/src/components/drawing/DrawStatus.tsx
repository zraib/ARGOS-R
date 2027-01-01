"use client";

import { Icon } from "@/components/ui/Icon";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { MAP_SURFACE } from "@/lib/map/overlay";
import { isStroke, removeSketchPoint } from "@/lib/sketches";
import { useArgos, useModules } from "@/lib/store";
import { removePoint } from "@/lib/tracings";

/** Au doigt, pendant qu'on dessine : la consigne ou le compte des points, retirer le dernier, ouvrir le panneau. */
export function DrawStatus({ onOpen }: { onOpen: () => void }) {
  const m = useModules();
  const d = m.traces.draw;
  const tracing = useArgos((s) => s.tracingDraft);
  const sketch = useArgos((s) => s.sketchDraft);
  const setTracing = useArgos((s) => s.setTracingDraft);
  const setSketch = useArgos((s) => s.setSketchDraft);
  const draft = sketch ?? tracing;
  if (!draft) return null;
  const n = draft.pts.length;
  const stroke = sketch !== null && isStroke(sketch);
  const how = sketch ? m.croquis.how[sketch.free ? "free" : sketch.kind] : tracing!.kind === "perimeter" ? d.how[tracing!.shape] : d.how[tracing!.kind as "roadblock" | "route"];
  const undo = () => {
    if (sketch) setSketch((now) => now && (stroke ? { ...now, pts: [], free: true } : removeSketchPoint(now, now.pts.length - 1)));
    else setTracing((now) => now && removePoint(now, now.pts.length - 1));
  };
  const undoLabel = stroke ? m.croquis.redo : d.undo;
  return (
    <div role="status" className={`pointer-events-auto flex max-w-full items-center gap-1 rounded-xl py-1 pe-1 ps-3 lg:hidden ${MAP_SURFACE}`}>
      <span className="min-w-0 flex-1 text-[12.5px] font-medium leading-snug text-fg">{n === 0 ? how : stroke ? m.croquis.drawn : n === 1 ? d.placed_one : tpl(d.placed_many, { n })}</span>
      {n > 0 && (
        <button type="button" onClick={undo} aria-label={undoLabel} title={undoLabel} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg">
          <Icon path={UI_ICONS.arrowLeft} size={16} strokeWidth={2} className="rtl:rotate-180" />
        </button>
      )}
      <button type="button" onClick={onOpen} className="btn-primaire min-h-11 shrink-0 text-[13px]">{d.next}</button>
    </div>
  );
}
