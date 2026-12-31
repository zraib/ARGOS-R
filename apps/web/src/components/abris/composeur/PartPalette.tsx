"use client";

// La palette : chaque composant dessiné tel qu'il se posera, à la même échelle
// dans son groupe. On le glisse sur le plan, ou on l'appuie et il trouve sa
// place. Sur un téléphone, c'est une bande qu'on fait défiler du doigt : un
// geste vers le plan emporte le composant.

import { type PointerEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { cachedPartPlan, newPart, type PartType } from "@/lib/maquette";
import { PART_GROUPS, PART_ICON } from "./parts";

export interface PaletteDrag {
  /** Suit le pointeur ; rend `true` quand le composant est sur le plan. */
  over: (type: PartType, clientX: number, clientY: number) => boolean;
  drop: (type: PartType, clientX: number, clientY: number) => void;
  cancel: () => void;
}

export function PartPalette({ onAdd, drag, disabled }: { onAdd: (type: PartType) => void; drag: PaletteDrag; disabled: ReadonlySet<PartType> }) {
  const q = useModules().composeur;
  const { n } = useFormat();
  const held = useRef<{ type: PartType; x: number; y: number; moved: boolean } | null>(null);
  /** Le composant en route vers le plan : son nom suit le pointeur tant qu'il n'y est pas. */
  const [carried, setCarried] = useState<{ type: PartType; x: number; y: number } | null>(null);
  const skipClick = useRef(false);

  const down = (type: PartType) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || disabled.has(type)) return;
    held.current = { type, x: e.clientX, y: e.clientY, moved: false };
    skipClick.current = false;
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const h = held.current;
    if (!h) return;
    if (!h.moved) {
      if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < 6) return;
      h.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const on = drag.over(h.type, e.clientX, e.clientY);
    setCarried(on ? null : { type: h.type, x: e.clientX, y: e.clientY });
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const h = held.current;
    held.current = null;
    setCarried(null);
    if (!h?.moved) return;
    // Le relâchement d'un glissement n'est pas un clic.
    skipClick.current = true;
    drag.drop(h.type, e.clientX, e.clientY);
  };
  const cancel = () => {
    if (held.current?.moved) drag.cancel();
    held.current = null;
    setCarried(null);
  };

  return (
    <section aria-labelledby="composeur-palette" className="flex min-h-0 min-w-0 flex-col max-lg:shrink-0">
      <div className="pb-2 max-lg:hidden">
        <h3 id="composeur-palette" className="surtitre">
          {q.palette}
        </h3>
        <p className="mt-0.5 text-[11px] leading-snug text-fg-3">{q.palette_hint}</p>
      </div>
      <div className="flex min-h-0 gap-4 max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 max-lg:pb-1 max-lg:[scrollbar-width:none] sm:max-lg:-mx-6 sm:max-lg:px-6 lg:flex-col lg:overflow-y-auto lg:pe-1.5">
        {PART_GROUPS.map((g) => (
          <div key={g.key} role="group" aria-label={q[`g_${g.key}`]} className="shrink-0 lg:shrink">
            <p aria-hidden className="mb-1.5 text-[11px] font-medium text-fg-2">
              {q[`g_${g.key}`]}
            </p>
            <div className="flex gap-1.5 lg:grid lg:grid-cols-1">
              {g.parts.map((type) => {
                const plan = cachedPartPlan(newPart(type, "x"));
                return (
                  <button
                    key={type}
                    type="button"
                    disabled={disabled.has(type)}
                    aria-label={tpl(q.add, { name: q[`p_${type}`] })}
                    title={disabled.has("pitch") && type === "pitch" ? q.one_pitch : undefined}
                    onPointerDown={down(type)}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={cancel}
                    onClick={() => (skipClick.current ? (skipClick.current = false) : onAdd(type))}
                    onDragStart={(e) => e.preventDefault()}
                    className="group flex select-none items-center gap-2.5 rounded-lg border border-line bg-surface-2/60 text-start transition-colors [touch-action:pan-x] hover:border-line-strong hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-[rgb(var(--focus))] disabled:opacity-45 max-lg:min-h-[64px] max-lg:w-[96px] max-lg:flex-col max-lg:justify-center max-lg:gap-1 max-lg:px-1.5 max-lg:py-2 lg:cursor-grab lg:px-2 lg:py-1.5 lg:[touch-action:pan-y]"
                  >
                    <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-surface-3 text-fg-2 group-enabled:group-hover:text-sec max-lg:h-7 max-lg:w-7">
                      <Icon path={PART_ICON[type]} size={17} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[12.5px] font-medium leading-tight text-fg max-lg:line-clamp-2 max-lg:text-center max-lg:text-[11px]">{q[`p_${type}`]}</span>
                      <span dir="ltr" className="block font-mono text-[10.5px] tabular-nums text-fg-3 max-lg:hidden">
                        {tpl(q.dims, { w: n(Math.round(plan.w)), d: n(Math.round(plan.d)) })}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {carried &&
        createPortal(
          <span aria-hidden className="pointer-events-none fixed z-[60] flex -translate-x-1/2 -translate-y-[130%] items-center gap-1.5 rounded-lg border border-sec bg-surface px-2.5 py-1.5 text-xs font-semibold text-fg shadow-overlay" style={{ left: carried.x, top: carried.y }}>
            <Icon path={PART_ICON[carried.type]} size={15} className="text-sec" />
            {q[`p_${carried.type}`]}
          </span>,
          document.body,
        )}
    </section>
  );
}
