"use client";

import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { CAPABILITIES, type Capability } from "@/lib/reco";

/** Capacités d'une unité, cochées une à une : la répartition les compare à ce que l'incident demande. */
export function CapabilityPicker({
  value,
  onChange,
  console: enConsole = false,
}: {
  value: readonly Capability[];
  onChange: (next: Capability[]) => void;
  /** Dans le compositeur de la console : l'étape porte déjà le titre et l'aide. */
  console?: boolean;
}) {
  const m = useModules();
  const c = m.capacite.units;
  const labels = m.conduite.dispatch.caps;
  const toggle = (cap: Capability) => onChange(CAPABILITIES.filter((x) => (x === cap ? !value.includes(x) : value.includes(x))));
  return (
    <fieldset>
      <legend className={enConsole ? "sr-only" : "mb-1 block text-xs font-medium text-fg-2"}>{c.capabilities}</legend>
      <div className="flex flex-wrap gap-2">
        {CAPABILITIES.map((cap) => {
          const on = value.includes(cap);
          return (
            <button
              key={cap}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(cap)}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors max-lg:min-h-[44px] ${
                on
                  ? enConsole
                    ? "border-sec bg-sec/10 text-sec"
                    : "border-accent bg-accent-fill/10 text-accent"
                  : "border-line text-fg-2 hover:border-line-strong hover:text-fg"
              }`}
            >
              {on && <Icon path={UI_ICONS.check} size={12} strokeWidth={2.6} />}
              {labels[cap]}
            </button>
          );
        })}
      </div>
      {!enConsole && <p className="mt-1 text-xs leading-snug text-fg-3">{c.capabilities_help}</p>}
    </fieldset>
  );
}

/** Les capacités déclarées, en lecture. */
export function CapabilityList({ value }: { value: readonly Capability[] | undefined }) {
  const m = useModules();
  if (!value?.length) return <span className="text-[13px] text-fg-3">{m.capacite.units.capabilities_none}</span>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {value.map((cap) => (
        <li key={cap} className="rounded-md border border-line bg-surface-2 px-2 py-0.5 text-xs text-fg-2">{m.conduite.dispatch.caps[cap]}</li>
      ))}
    </ul>
  );
}
