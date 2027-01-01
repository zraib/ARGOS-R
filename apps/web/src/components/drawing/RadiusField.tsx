"use client";

import { useState } from "react";
import { lbl } from "@/components/map/parts/simui";
import { useTracingWords } from "@/components/tracings/useTracingWords";
import { tpl } from "@/lib/i18n/format";
import { useModules } from "@/lib/store";

const RADII = [100, 250, 500, 1000, 2000, 5000] as const;

/** Le rayon d'un cercle : on l'écrit, on prend une valeur courante, ou l'on tire son bord sur la carte. */
export function RadiusField({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (m: number) => void }) {
  const d = useModules().traces.draw;
  const w = useTracingWords();
  const m = useModules().carte;
  const [typed, setTyped] = useState<string | null>(null);
  const commit = () => {
    const v = Math.round(Number(typed));
    if (typed !== null && Number.isFinite(v) && v > 0) onChange(Math.min(max, Math.max(min, v)));
    setTyped(null);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex items-center justify-between gap-2">
        <span className={lbl}>{d.radius}</span>
        <span className="flex items-center gap-1.5">
          <input
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            value={typed ?? value}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
            }}
            className="input-champ h-11 w-28 px-2 py-0 text-end font-mono text-base tabular-nums lg:h-8 lg:w-24 lg:text-[13px]"
          />
          <span className="w-5 text-[12px] text-fg-3">{d.unit_m}</span>
        </span>
      </label>
      <div className="flex flex-wrap gap-1">
        {RADII.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={value === r}
            onClick={() => onChange(r)}
            className={`min-h-11 flex-1 whitespace-nowrap rounded-md border px-1.5 text-[12px] tabular-nums transition-colors lg:min-h-7 ${value === r ? "border-accent/60 bg-accent-fill/20 text-accent" : "border-line-strong text-fg-2 hover:bg-surface-3 hover:text-fg"}`}
          >
            {r < 1000 ? tpl(m.val_m, { v: r }) : w.km(r / 1000)}
          </button>
        ))}
      </div>
    </div>
  );
}
