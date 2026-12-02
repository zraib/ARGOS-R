"use client";

import { tpl } from "@/lib/i18n/format";
import { useModules } from "@/lib/store";

const R = 58;
const STROKE = 10;
const C = 2 * Math.PI * R;

/**
 * Jauge du score global (0 = calme, 100 = crise majeure).
 *
 * L'arc prend la couleur du niveau (`stroke`, une classe) ; le chiffre reste
 * dans l'encre du texte, lisible dans les deux thèmes. Le score est écrit en
 * HTML par-dessus l'anneau : il garde sa taille réelle au lieu de suivre
 * l'échelle du dessin.
 */
export function ScoreGauge({ value, stroke }: { value: number; stroke: string }) {
  const a = useModules().anticipation;
  const len = (Math.max(0, Math.min(100, value)) / 100) * C;
  return (
    <div role="img" aria-label={tpl(a.pred.score_aria, { n: value })} className="relative h-[136px] w-[136px] shrink-0">
      <svg viewBox="0 0 140 140" className="h-full w-full" aria-hidden="true">
        <g transform="rotate(-90 70 70)">
          <circle cx={70} cy={70} r={R} fill="none" strokeWidth={STROKE} className="stroke-surface-3" />
          <circle
            cx={70}
            cy={70}
            r={R}
            fill="none"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${len} ${C - len}`}
            className={`${stroke} transition-[stroke-dasharray] duration-700 ease-out motion-reduce:transition-none`}
          />
        </g>
      </svg>
      <div aria-hidden className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[34px] font-semibold leading-none tracking-tight tabular-nums text-fg">{value}</span>
        {/* « / 100 » : isolé du sens d'écriture, la barre reste devant le nombre en arabe. */}
        <bdi className="mt-1.5 text-[11px] font-medium tabular-nums text-fg-3">{a.pred.score_max}</bdi>
      </div>
    </div>
  );
}
