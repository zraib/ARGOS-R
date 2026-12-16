"use client";

// ============================================================================
// IRIS — puces de filtre par famille (console de réseau)
//
// « Tout », puis une puce par famille avec son compte. Un seul choix actif ;
// au téléphone la rangée défile plutôt que de se replier sur quatre lignes.
// ============================================================================

import type { ReactNode } from "react";

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  count: number;
  /** Sigle court affiché avant le libellé (FAR, CHU…). */
  code?: string;
  icon?: ReactNode;
}

export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  label,
  format = (n) => String(n),
}: {
  options: ChipOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  format?: (n: number) => string;
}) {
  return (
    <div role="group" aria-label={label} className="-mx-3 flex min-w-0 gap-1.5 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors duration-150 ${
              on ? "border-sec/60 bg-sec/10 text-fg" : "border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg"
            }`}
          >
            {o.icon}
            {o.code && (
              <span dir="ltr" className={`font-mono text-[11px] font-semibold tracking-[0.06em] ${on ? "text-sec" : "text-fg-3"}`}>
                {o.code}
              </span>
            )}
            <span className="max-w-[16rem] truncate">{o.label}</span>
            <span className="font-mono text-[11px] tabular-nums text-fg-3">{format(o.count)}</span>
          </button>
        );
      })}
    </div>
  );
}
