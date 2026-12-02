"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Pill } from "@/components/ui/Pill";
import { LOAD_TONE } from "@/components/responsibility/Shared";
import { LOAD_STROKE, fmtInt, fmtPct, occLabelKey, occLevel } from "@/components/health/parts/shared";

/**
 * Anneau d'occupation globale. Le taux se lit au centre, le palier se dit en
 * toutes lettres dessous : l'arc coloré ne fait qu'appuyer.
 */
export function OccupancyRing({
  pct,
  freePct,
  totalLits,
  freeLits,
  size = 128,
  stroke = 12,
  big = false,
}: {
  pct: number;
  freePct: number;
  totalLits: number;
  freeLits: number;
  size?: number;
  stroke?: number;
  big?: boolean;
}) {
  const m = useModules();
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const dashOcc = (clamped / 100) * circ;
  const level = occLevel(pct);
  const cell = "rounded-xl border border-line bg-surface-2 px-3 py-2 text-center";

  return (
    <div className={`flex w-full flex-col items-center ${big ? "gap-5" : "gap-3"}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          <circle cx={c} cy={c} r={r} fill="none" className="stroke-surface-3" strokeWidth={stroke} />
          <circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            className={LOAD_STROKE[level]}
            strokeWidth={stroke}
            strokeLinecap="butt"
            strokeDasharray={`${dashOcc} ${Math.max(0, circ - dashOcc)}`}
            transform={`rotate(-90 ${c} ${c})`}
          />
        </svg>
        <div className="absolute inset-0 flex select-none flex-col items-center justify-center gap-1">
          <span className={`font-semibold leading-none tabular-nums text-fg ${big ? "text-3xl" : "text-2xl"}`}>{fmtPct(pct)}</span>
          <span className="text-[11px] font-medium uppercase tracking-wide text-fg-3">{m.hospinet.ring_occupied}</span>
        </div>
      </div>
      <Pill tone={LOAD_TONE[level]} label={m.hospinet[occLabelKey(pct)]} />
      <dl className={`grid w-full grid-cols-2 gap-2 ${big ? "max-w-[420px]" : ""}`}>
        <div className={cell}>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-fg-3">{m.hospinet.ring_total}</dt>
          <dd className={`font-semibold tabular-nums text-fg ${big ? "text-xl" : "text-sm"}`}>{fmtInt(totalLits)}</dd>
        </div>
        <div className={cell}>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-fg-3">{m.hospinet.ring_free}</dt>
          <dd className={`font-semibold tabular-nums text-fg ${big ? "text-xl" : "text-sm"}`}>
            {fmtInt(freeLits)}
            {!big && <span className="ms-1 text-xs font-normal text-fg-3">({fmtPct(freePct)})</span>}
          </dd>
          {big && <dd className="mt-0.5 text-xs text-fg-2">{tpl(m.sante.hn_ring_share, { p: fmtPct(freePct) })}</dd>}
        </div>
      </dl>
    </div>
  );
}
