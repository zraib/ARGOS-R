"use client";

// ============================================================================
// IRIS — les traits de la chaîne éclatée
//
// Chaque trait est un groupe de victimes parti d'une pièce vers une autre : son
// épaisseur dit combien, sa forme dit où elles en sont. Plein : arrivées.
// Tirets qui avancent : en route. Pointillé ambre : un lit est demandé ou
// réservé, personne n'est encore parti.
//
// Les cartes n'ont pas toutes la même hauteur : la position des traits se mesure
// sur la page, elle ne se calcule pas.
// ============================================================================

import { useLayoutEffect, useState, type RefObject } from "react";
import { SIGNAL_STROKE } from "@/components/dashboards/parts";
import { flowState, flowTotal, flowWidth, type CareFlow } from "@/lib/care-chain";
import { useFormat } from "@/lib/i18n/useFormat";

interface Wire {
  flow: CareFlow;
  d: string;
  /** Un point du trait, de 0 (départ) à 1 (arrivée). */
  at: (t: number) => { x: number; y: number };
  end: { x: number; y: number; dir: 1 | -1 };
}

/** Entre deux traits qui touchent la même carte. */
const PORT_GAP = 11;
const ARROW = 6;
/** Un départ et une arrivée dans la même colonne : le trait en fait le tour. */
const BULGE = 30;

type Box = { left: number; right: number; top: number; height: number };

function layout(flows: readonly CareFlow[], boxOf: (key: string) => Box | null, rtl: boolean): Wire[] {
  const placed = flows.flatMap((flow) => {
    const [a, b] = [boxOf(flow.from), boxOf(flow.to)];
    return a && b ? [{ flow, a, b }] : [];
  });
  const center = (r: Box) => r.top + r.height / 2;
  /** Le point d'attache d'un trait sur une carte : rangés comme l'autre bout, ils ne se croisent pas en partant. */
  const port = (list: typeof placed, at: (typeof placed)[number], own: Box, other: (x: (typeof placed)[number]) => Box) => {
    const ranked = [...list].sort((x, y) => center(other(x)) - center(other(y)));
    const gap = Math.min(PORT_GAP, (own.height - 16) / Math.max(1, ranked.length));
    return center(own) + (ranked.indexOf(at) - (ranked.length - 1) / 2) * gap;
  };
  const dir = rtl ? -1 : 1;
  return placed.map((w) => {
    const { a, b, flow } = w;
    const same = Math.abs(a.left - b.left) < 4;
    const y0 = port(placed.filter((x) => x.flow.from === flow.from), w, a, (x) => x.b);
    const y1 = port(placed.filter((x) => x.flow.to === flow.to), w, b, (x) => x.a);
    const x0 = rtl ? a.left : a.right;
    const tip = same ? x0 : rtl ? b.right : b.left;
    const back = same ? 1 : -1;
    const x1 = tip + back * dir * ARROW;
    const [c0, c1] = same ? [x0 + dir * BULGE, x1 + dir * BULGE] : [(x0 + x1) / 2, (x0 + x1) / 2];
    return {
      flow,
      d: `M${x0},${y0}C${c0},${y0} ${c1},${y1} ${x1},${y1}`,
      at: (t) => {
        const [a0, a1, a2, a3] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t ** 2 * (1 - t), t ** 3];
        return { x: a0 * x0 + a1 * c0 + a2 * c1 + a3 * x1, y: (a0 + a1) * y0 + (a2 + a3) * y1 };
      },
      end: { x: tip, y: y1, dir: (same ? -dir : dir) as 1 | -1 },
    };
  });
}

/** Hauteur d'une étiquette, et l'écart qui la sépare de la suivante. */
const TAG = 20;

/** Le chiffre d'un trait s'écrit près de l'autre bout, là où les traits s'écartent ; deux étiquettes ne se recouvrent pas. */
function tags(wires: readonly Wire[], lit: ReadonlySet<string>): { flow: CareFlow; x: number; y: number }[] {
  const placed = wires.map((w) => ({ flow: w.flow, ...w.at(lit.has(w.flow.from) ? 0.8 : 0.2) })).sort((a, b) => a.y - b.y);
  placed.forEach((t, i) => {
    const above = placed.slice(0, i).filter((o) => Math.abs(o.x - t.x) < 28).map((o) => o.y + TAG);
    t.y = Math.max(t.y, ...above);
  });
  return placed;
}

const STROKE = { arrived: "rgb(var(--fg-3))", coming: SIGNAL_STROKE.info, awaited: SIGNAL_STROKE.warn };

export function Wires({
  flows,
  pieces,
  frame,
  rtl,
  lit,
  version,
}: {
  flows: readonly CareFlow[];
  /** Les cartes à l'écran, par pièce. */
  pieces: RefObject<Map<string, HTMLElement>>;
  frame: RefObject<HTMLElement | null>;
  rtl: boolean;
  /** Les pièces désignées ; vide : tout est montré. */
  lit: ReadonlySet<string>;
  /** Change quand une carte apparaît ou se retire. */
  version: string;
}) {
  const { n } = useFormat();
  const [wires, setWires] = useState<Wire[]>([]);

  useLayoutEffect(() => {
    const host = frame.current;
    if (!host) return;
    const measure = () => {
      const o = host.getBoundingClientRect();
      setWires(
        layout(
          flows,
          (key) => {
            const r = pieces.current?.get(key)?.getBoundingClientRect();
            return r ? { left: r.left - o.left, right: r.right - o.left, top: r.top - o.top, height: r.height } : null;
          },
          rtl,
        ),
      );
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(host);
    return () => watch.disconnect();
  }, [flows, pieces, frame, rtl, version]);

  const on = (f: CareFlow) => lit.size === 0 || lit.has(f.from) || lit.has(f.to);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0" dir="ltr">
      <svg className="absolute inset-0 h-full w-full overflow-visible">
        {wires.map(({ flow, d, end }) => {
          const state = flowState(flow);
          const color = STROKE[state];
          return (
            <g key={`${flow.from}>${flow.to}`} className="transition-opacity duration-150 motion-reduce:transition-none" opacity={on(flow) ? 1 : 0.12}>
              {flow.arrived > 0 && <path d={d} fill="none" stroke={STROKE.arrived} strokeOpacity={0.45} strokeWidth={flowWidth(flow.arrived)} strokeLinecap="round" />}
              {state !== "arrived" && (
                <path
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeWidth={state === "coming" ? 2 : 1.75}
                  strokeDasharray={state === "coming" ? "7 6" : "1.5 5"}
                  strokeLinecap="round"
                  className={state === "coming" ? "chaine-flux" : undefined}
                />
              )}
              <path d={`M${end.x},${end.y}l${-end.dir * ARROW},${-ARROW * 0.7}v${ARROW * 1.4}z`} fill={color} fillOpacity={state === "arrived" ? 0.7 : 1} />
            </g>
          );
        })}
      </svg>
      {lit.size > 0 &&
        tags(wires.filter((w) => on(w.flow)), lit).map(({ flow, x, y }) => (
            <span
              key={`${flow.from}>${flow.to}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-line-strong bg-surface px-1.5 text-[11px] font-semibold leading-[18px] tabular-nums text-fg"
              style={{ left: x, top: y }}
            >
              {n(flowTotal(flow))}
            </span>
          ))}
    </div>
  );
}
