"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useDict } from "@/lib/store";
import type { IncidentTypeDef, Lang } from "@/lib/types";

/** Étape 1 — le type d'incident (catalogue paramétrable servi par l'API). */
export function StepType({ types, lang, value, onSelect }: { types: IncidentTypeDef[]; lang: Lang; value: string | null; onSelect: (id: string) => void }) {
  const t = useDict();
  return (
    <fieldset>
      <legend className="sr-only">{t.wz1}</legend>
      {/* Le rembourrage laisse la place à l'anneau de focus, que le défilement rognerait. */}
      <div className="grid max-h-[46dvh] grid-cols-2 gap-2 overflow-y-auto p-0.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
        {types.map((def) => {
          const on = value === def.id;
          return (
            <button
              key={def.id}
              type="button"
              aria-pressed={on}
              onClick={() => onSelect(def.id)}
              className={`relative flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-xl border p-3 text-xs font-semibold transition-colors sm:p-4 ${
                on ? "border-accent bg-accent-fill/15 text-fg" : "border-line-strong text-fg-2 hover:border-accent/60 hover:bg-surface-2 hover:text-fg"
              }`}
            >
              {/* La coche double la couleur : le choix se lit sans distinguer l'or. */}
              {on && (
                <span className="absolute end-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-accent-fill text-accent-on">
                  <Icon path={UI_ICONS.check} size={10} strokeWidth={3.5} />
                </span>
              )}
              <Icon path={def.icon} size={26} strokeWidth={1.6} className={on ? "text-accent" : ""} />
              <span className="text-center leading-tight">{def.labels[lang]}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
