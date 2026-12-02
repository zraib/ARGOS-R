"use client";

// Anneau de répartition : un tracé SVG par part, le total au centre, et une
// légende qui ÉCRIT chaque valeur — la couleur d'une part ne dit rien seule.
// Couleurs de série fournies par l'appelant (`ChartDatum.couleur`, voir
// `palette.ts`) ; la piste et les textes prennent les tokens du thème.

import { useDict, useModules } from "@/lib/store";
import { labelValue } from "@/lib/i18n/format";
import { Panel } from "@/components/ui/Panel";
import type { ChartDatum } from "@/components/charts/ChartCard";

const R = 54;
const STROKE = 14;
const C = 2 * Math.PI * R;
/** Interstice entre deux parts, à la couleur de la surface : elles se lisent sans se toucher. */
const ECART = 2.5;

export function DonutChart({ titre, data, bare = false, compact = false }: { titre: string; data: ChartDatum[]; bare?: boolean; compact?: boolean }) {
  const m = useModules();
  const t = useDict();
  const somme = data.reduce((a, d) => a + Math.max(0, d.value), 0);
  const total = Math.max(1, somme);
  const parts = data.filter((d) => d.value > 0).length;
  const ecart = parts > 1 ? ECART : 0;
  let offset = 0;

  const body = (
    <div
      className={`flex h-full min-h-0 w-full flex-1 ${
        compact ? "flex-row items-center gap-3" : bare ? "flex-col items-center justify-center gap-3" : "flex-wrap items-center gap-4"
      }`}
    >
      <div className={compact ? "relative w-[38%] shrink-0" : "relative shrink-0"}>
        <svg
          className={compact ? "h-auto w-full" : ""}
          width={compact ? undefined : bare ? 116 : 140}
          height={compact ? undefined : bare ? 116 : 140}
          viewBox="0 0 140 140"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${titre ? `${titre} — ` : ""}${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}
        >
          <g transform="rotate(-90 70 70)">
            <circle cx={70} cy={70} r={R} fill="none" strokeWidth={STROKE} className="stroke-surface-3" />
            {data.map((d, i) => {
              const len = (Math.max(0, d.value) / total) * C;
              const trace = Math.max(0, len - ecart);
              const seg =
                trace > 0 ? (
                  <circle
                    key={`${d.label}-${i}`}
                    cx={70}
                    cy={70}
                    r={R}
                    fill="none"
                    stroke={d.couleur}
                    strokeWidth={STROKE}
                    strokeDasharray={`${trace} ${C - trace}`}
                    strokeDashoffset={-offset}
                  >
                    <title>{labelValue(t, d.label, d.value)}</title>
                  </circle>
                ) : null;
              offset += len;
              return seg;
            })}
          </g>
          <text x={70} y={compact ? 70 : 69} textAnchor="middle" fontSize={compact ? 24 : 26} fontWeight={600} className="fill-fg tabular-nums">
            {somme}
          </text>
          <text
            x={70}
            y={compact ? 87 : 86}
            textAnchor="middle"
            fontSize={compact ? 9.5 : 10}
            fontWeight={600}
            className="fill-fg-3"
            style={{ textTransform: "uppercase", letterSpacing: "0.08em" }}
          >
            {m.common.total}
          </text>
        </svg>
      </div>
      <ul className={`flex min-w-0 flex-col gap-1.5 ${compact ? "w-[62%] flex-1" : bare ? "w-full" : "min-w-[120px] flex-1"}`}>
        {data.map((d, i) => (
          <li key={`${d.label}-${i}`} className={`flex items-start gap-2 ${compact ? "text-[11px]" : "text-xs"}`}>
            <span aria-hidden className="mt-[3px] h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: d.couleur }} />
            <span className="min-w-0 flex-1 break-words leading-tight text-fg-2 hyphens-auto">{d.label}</span>
            <span className="shrink-0 font-mono font-semibold tabular-nums text-fg">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );

  if (bare) return body;
  return (
    <Panel title={titre} className="h-full">
      {body}
    </Panel>
  );
}
