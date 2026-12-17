"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

/**
 * Une liste de choix qu'on coche un à un, dans la langue de la console : les
 * aptitudes d'une unité, les besoins d'un abri, les spécialités d'un hôpital
 * de campagne (ADR 0035). L'ordre rendu est toujours celui de `options`, pas
 * celui des clics : deux fiches qui disent la même chose se lisent pareil.
 */
export function ChipPicker<T extends string>({
  legend,
  options,
  value,
  onChange,
  hideLegend = false,
}: {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: readonly T[];
  onChange: (next: T[]) => void;
  /** Dans une étape du compositeur, qui porte déjà le titre. */
  hideLegend?: boolean;
}) {
  const toggle = (v: T) => onChange(options.map((o) => o.value).filter((x) => (x === v ? !value.includes(x) : value.includes(x))));
  return (
    <fieldset>
      <legend className={hideLegend ? "sr-only" : "mb-1.5 block text-xs font-medium text-fg-2"}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(o.value)}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors max-lg:min-h-[44px] ${
                on ? "border-sec bg-sec/10 text-sec" : "border-line text-fg-2 hover:border-line-strong hover:text-fg"
              }`}
            >
              {on && <Icon path={UI_ICONS.check} size={12} strokeWidth={2.6} />}
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** La même liste, en lecture : les choix faits, ou `empty`. */
export function ChipList({ items, empty }: { items: readonly string[]; empty: string }) {
  if (!items.length) return <span className="text-[13px] text-fg-3">{empty}</span>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((label) => (
        <li key={label} className="rounded-md border border-line bg-surface-2 px-2 py-0.5 text-xs text-fg-2">
          {label}
        </li>
      ))}
    </ul>
  );
}
