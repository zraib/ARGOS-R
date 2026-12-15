"use client";

// ============================================================================
// IRIS — choisir une catégorie START
//
// Quatre grandes cases, l'aplat de la catégorie avec son nom et son sens :
// au poste de tri, le geste doit se faire d'un doigt, sans lire de liste. Un
// groupe de boutons radio (flèches au clavier, comme `Segmented`).
// ============================================================================

import { useRef, type KeyboardEvent } from "react";
import { useModules } from "@/lib/store";
import type { TriageColor } from "@/lib/triage";
import { START } from "./start";

export function ColorPicker({
  label,
  colors,
  value,
  onChange,
}: {
  /** Nom du groupe pour les lecteurs d'écran (le libellé visible est posé à côté). */
  label: string;
  colors: readonly TriageColor[];
  value: TriageColor | null;
  onChange: (color: TriageColor) => void;
}) {
  const c = useModules().conduite.triage;
  const ref = useRef<HTMLDivElement>(null);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const rtl = ref.current ? getComputedStyle(ref.current).direction === "rtl" : false;
    const forward = e.key === "ArrowDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight");
    const i = value ? colors.indexOf(value) : -1;
    const next = colors[(i + (forward ? 1 : -1) + colors.length) % colors.length];
    onChange(next);
    ref.current?.querySelector<HTMLButtonElement>(`[data-color="${next}"]`)?.focus();
  };

  return (
    <div ref={ref} role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2" onKeyDown={onKey}>
      {colors.map((color, i) => {
        const on = value === color;
        // Un seul arrêt de tabulation : la case choisie, ou la première.
        const tab = on || (value === null && i === 0) || (value !== null && !colors.includes(value) && i === 0);
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={on}
            data-color={color}
            tabIndex={tab ? 0 : -1}
            onClick={() => onChange(color)}
            className={`flex min-h-[56px] items-stretch overflow-hidden rounded-lg border text-start transition-shadow ${
              on ? "border-transparent ring-2 ring-accent ring-offset-2 ring-offset-surface" : "border-line hover:border-fg-3"
            }`}
          >
            <span aria-hidden className={`flex w-10 shrink-0 items-center justify-center ${START[color].fill} ${START[color].on} ${START[color].edge}`}>
              {on && (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              )}
            </span>
            <span className="flex min-w-0 flex-col justify-center px-3 py-1.5">
              <span className="text-sm font-semibold leading-tight text-fg">{c.names[color]}</span>
              <span className="text-xs leading-snug text-fg-2">{c.meanings[color]}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
