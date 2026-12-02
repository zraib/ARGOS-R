"use client";

// ============================================================================
// IRIS — graphe d'évolution (SVG pur, sans dépendance externe)
// Série temporelle à deux courbes : aire pleine (incidents déclarés) et ligne
// tiretée (clôturés). Utilisé par le tableau de situation (évolution 30 j).
//
// Les deux séries se distinguent par la couleur ET par le trait (plein /
// tireté) : la légende reprend le même trait, la lecture ne dépend pas de la
// teinte. Grille et étiquettes prennent les tokens du thème.
// ============================================================================

import { Panel } from "@/components/ui/Panel";
import { SERIE } from "@/components/charts/palette";

export interface EvolutionPoint {
  d: string;
  opened: number;
  closed: number;
}

interface Props {
  titre: string;
  data: EvolutionPoint[];
  labelOpened: string;
  labelClosed: string;
  /** Rend uniquement le corps (légende + courbe), sans carte ni titre. */
  bare?: boolean;
}

const W = 560;
const H = 190;
const PAD = { top: 14, right: 10, bottom: 26, left: 28 };

export function LineAreaChart({ titre, data, labelOpened, labelClosed, bare = false }: Props) {
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const max = Math.max(1, ...data.map((p) => Math.max(p.opened, p.closed)));
  const xAt = (i: number) => PAD.left + (data.length > 1 ? (i / (data.length - 1)) * innerW : innerW / 2);
  const yAt = (v: number) => PAD.top + innerH - (v / max) * innerH;

  const line = (get: (p: EvolutionPoint) => number) =>
    data.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(get(p)).toFixed(1)}`).join(" ");
  const area = `${line((p) => p.opened)} L${xAt(data.length - 1).toFixed(1)},${(PAD.top + innerH).toFixed(1)} L${PAD.left},${(PAD.top + innerH).toFixed(1)} Z`;

  // Graduations Y (4 lignes, sans doublon quand le maximum est petit) +
  // étiquettes X clairsemées (1 sur 6).
  const ticks = [...new Set([0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f)))].filter((v) => v > 0);

  const legend = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-2">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="h-0.5 w-4 rounded-full" style={{ backgroundColor: SERIE.accent }} />
        {labelOpened}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="w-4 border-t-2 border-dashed" style={{ borderColor: SERIE.nominal }} />
        {labelClosed}
      </span>
    </div>
  );

  const chart =
    data.length === 0 ? (
      <div role="status" className="flex flex-1 items-center justify-center text-xs text-fg-3">—</div>
    ) : (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label={titre}>
        {/* ligne de base, grille et graduations : en retrait, jamais devant la donnée */}
        <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + innerH} y2={PAD.top + innerH} className="stroke-line-strong" />
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={yAt(v)} y2={yAt(v)} className="stroke-line" />
            <text x={PAD.left - 6} y={yAt(v) + 3} textAnchor="end" fontSize={10} className="fill-fg-3 tabular-nums">{v}</text>
          </g>
        ))}
        {/* aire + ligne « déclarés » */}
        <path d={area} fill={SERIE.accent} fillOpacity={0.14} />
        <path d={line((p) => p.opened)} fill="none" stroke={SERIE.accent} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {/* ligne « clôturés » */}
        <path d={line((p) => p.closed)} fill="none" stroke={SERIE.nominal} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
        {/* point du dernier jour, cerné de la surface pour se détacher de la courbe */}
        <circle cx={xAt(data.length - 1)} cy={yAt(data[data.length - 1].opened)} r={4} fill={SERIE.accent} strokeWidth={2} className="stroke-surface">
          <title>{`${data[data.length - 1].d} — ${labelOpened} : ${data[data.length - 1].opened}`}</title>
        </circle>
        {/* étiquettes X clairsemées */}
        {data.map((p, i) =>
          i % 6 === 0 || i === data.length - 1 ? (
            <text key={p.d + i} x={xAt(i)} y={H - 8} textAnchor="middle" fontSize={10} className="fill-fg-3 tabular-nums">
              {p.d}
            </text>
          ) : null,
        )}
      </svg>
    );

  if (bare) {
    return (
      <div className="flex h-full flex-col gap-1.5">
        <div className="flex justify-end">{legend}</div>
        <div className="flex min-h-0 flex-1">{chart}</div>
      </div>
    );
  }

  return (
    <Panel title={titre} actions={legend} className="h-full">
      <div className="flex h-full min-h-[180px]">{chart}</div>
    </Panel>
  );
}
