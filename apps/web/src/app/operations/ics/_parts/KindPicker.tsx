"use client";

// ============================================================================
// IRIS — choisir la nature d'un formulaire ICS
//
// Huit cases, le numéro, l'intitulé et une ligne qui dit à quoi sert le
// formulaire : on choisit d'après l'usage, sans connaître les numéros par
// cœur. Un groupe de boutons radio (flèches au clavier, comme `Segmented`).
// ============================================================================

import { useRef, type KeyboardEvent } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { ICS_KINDS, type IcsKind } from "@/lib/ics";

export function KindPicker({ label, value, onChange }: { label: string; value: IcsKind | null; onChange: (kind: IcsKind) => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const ref = useRef<HTMLDivElement>(null);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const rtl = ref.current ? getComputedStyle(ref.current).direction === "rtl" : false;
    const forward = e.key === "ArrowDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight");
    const i = value ? ICS_KINDS.indexOf(value) : -1;
    const next = ICS_KINDS[(i + (forward ? 1 : -1) + ICS_KINDS.length) % ICS_KINDS.length];
    onChange(next);
    ref.current?.querySelector<HTMLButtonElement>(`[data-kind="${next}"]`)?.focus();
  };

  return (
    <div ref={ref} role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2" onKeyDown={onKey}>
      {ICS_KINDS.map((kind, i) => {
        const on = value === kind;
        // Un seul arrêt de tabulation : la case choisie, ou la première.
        const tab = on || (value === null && i === 0);
        return (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={on}
            data-kind={kind}
            tabIndex={tab ? 0 : -1}
            onClick={() => onChange(kind)}
            className={`flex min-h-[56px] flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-start transition-shadow ${
              on ? "border-transparent bg-accent/10 ring-2 ring-accent ring-offset-2 ring-offset-surface" : "border-line hover:border-fg-3"
            }`}
          >
            <span className="flex w-full items-baseline gap-2">
              <span className="shrink-0 font-mono text-xs font-semibold text-fg-2">{tpl(c.code, { kind })}</span>
              <span className="min-w-0 text-sm font-semibold leading-tight text-fg">{m.ics[`f${kind}`]}</span>
            </span>
            <span className="text-xs leading-snug text-fg-3">{c.kinds_hint[kind]}</span>
          </button>
        );
      })}
    </div>
  );
}
