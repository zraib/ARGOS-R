"use client";

import { useId } from "react";
import { useFormat } from "@/lib/i18n/useFormat";
import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { DEFAULT_DELTAS } from "@/lib/ai/whatif/types";
import { leverValue } from "@/lib/ai/whatif/texts";
import type { SliderCfg } from "@/components/whatif/parts/shared";

/** Diamètre du curseur (px) : sert à caler le remplissage sous son centre. */
const THUMB = 16;

// Le rail et son remplissage sont dessinés à part, sous un `<input type="range">`
// rendu transparent : le navigateur garde le clavier, le tactile et la sémantique,
// et le remplissage peut partir de la valeur de base plutôt que du minimum.
// Au pointeur, le champ est plus bas que sa rangée : l'anneau de focus tient
// dedans, sans mordre sur le libellé ni sur les bornes.
const RANGE =
  "relative z-10 h-5 w-full cursor-pointer appearance-none bg-transparent max-lg:h-full " +
  "[&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:bg-transparent " +
  "[&::-webkit-slider-thumb]:-mt-[5px] [&::-webkit-slider-thumb]:box-border [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none " +
  "[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-surface " +
  "[&::-webkit-slider-thumb]:bg-accent-fill [&::-webkit-slider-thumb]:shadow-card " +
  "[&::-moz-range-track]:h-1.5 [&::-moz-range-track]:bg-transparent " +
  "[&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full " +
  "[&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-surface [&::-moz-range-thumb]:bg-accent-fill";

/** Un levier du scénario : son nom, sa valeur, son curseur et ses bornes. */
export function SliderRow({ cfg, value, onChange }: { cfg: SliderCfg; value: number; onChange: (v: number) => void }) {
  const md = useModules();
  const w = md.whatif;
  const m = md.simu.whatif;
  const f = useFormat();
  const id = useId();
  const origin = DEFAULT_DELTAS[cfg.key];
  const changed = value !== origin;
  const fmt = (v: number) => leverValue(cfg.key, v, m, f);

  // Position d'une valeur le long du rail, corrigée de la demi-largeur du
  // curseur : sans cela le remplissage s'arrête à côté de lui près des bornes.
  const at = (v: number) => {
    const ratio = (v - cfg.min) / (cfg.max - cfg.min);
    return `calc(${ratio * 100}% + ${(0.5 - ratio) * THUMB}px)`;
  };
  const lo = Math.min(value, origin);
  const hi = Math.max(value, origin);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <label htmlFor={id} className="flex min-w-0 items-start gap-2 text-[13px] font-medium leading-snug text-fg">
          <Icon path={cfg.icon} size={15} className="mt-px shrink-0 text-fg-3" />
          {w[cfg.labelKey]}
        </label>
        {/* Le nombre est isolé de gauche à droite par `leverValue` ; l'unité suit le sens de la langue. */}
        <output
          htmlFor={id}
          className={`shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
            changed ? "bg-accent-fill/15 text-accent" : "bg-surface-3 text-fg-2"
          }`}
        >
          {fmt(value)}
        </output>
      </div>
      {/* Le rail va toujours de gauche à droite, comme l'échelle chiffrée : le
          libellé d'un levier peut ainsi dire « à droite » dans les trois langues. */}
      <div dir="ltr" className="relative flex h-7 items-center max-lg:my-1 max-lg:h-11">
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-surface-3" />
        {changed && (
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-accent-fill/70"
            style={{ left: at(lo), right: `calc(100% - ${at(hi)})` }}
          />
        )}
        {/* Repère de la valeur de base : on voit d'où l'on est parti. */}
        <span
          aria-hidden
          title={m.lever_default}
          className="pointer-events-none absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-line-strong"
          style={{ left: at(origin) }}
        />
        <input
          id={id}
          type="range"
          min={cfg.min}
          max={cfg.max}
          step={cfg.step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={fmt(value)}
          className={RANGE}
        />
      </div>
      <div dir="ltr" className="flex justify-between text-[11px] tabular-nums text-fg-3" aria-hidden>
        <span dir="auto">{fmt(cfg.min)}</span>
        <span dir="auto">{fmt(cfg.max)}</span>
      </div>
    </div>
  );
}
