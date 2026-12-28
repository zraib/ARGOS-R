"use client";

// ============================================================================
// IRIS — schéma de flux : qui envoie combien, vers où
//
// Les origines d'un côté, les destinations de l'autre, un ruban par lien dont
// l'épaisseur est la quantité. Une seule teinte : ce sont les noms et les
// chiffres, écrits en toutes lettres de part et d'autre, qui identifient. En
// arabe, le schéma se lit de droite à gauche, comme le texte.
// ============================================================================

import { useMemo, useState } from "react";
import { layoutFlow, type FlowLink } from "@/lib/charts/flow";
import { useWidth } from "@/components/charts/useWidth";
import { SERIE } from "@/components/charts/palette";

const BAR = 5;

export function FlowDiagram({
  label,
  links,
  restKey,
  nameOf,
  subOf,
  format,
  onOpen,
  headers,
}: {
  label: string;
  links: readonly FlowLink[];
  /** La clé qui réunit les petites origines : elle ferme la colonne. */
  restKey?: string;
  nameOf: (side: "from" | "to", key: string) => string;
  subOf?: (side: "from" | "to", key: string) => string | undefined;
  format: (n: number) => string;
  /** Ouvrir une origine ou une destination ; absent, ou `undefined` pour une clé, le nom n'est pas un bouton. */
  onOpen?: (side: "from" | "to", key: string) => (() => void) | undefined;
  headers: { from: string; to: string };
}) {
  const [ref, W] = useWidth<HTMLDivElement>(200);
  const [hot, setHot] = useState<string | null>(null);
  const total = links.reduce((s, l) => s + l.value, 0);
  const layout = useMemo(() => {
    const unit = Math.min(14, Math.max(2, 170 / Math.max(1, total)));
    return layoutFlow(links, { minRow: 36, gap: 6, unit, last: restKey });
  }, [links, total, restKey]);
  const lit = (from: string, to: string) => hot === null || hot === `from:${from}` || hot === `to:${to}`;

  const side = (which: "from" | "to") => {
    const nodes = which === "from" ? layout.left : layout.right;
    return (
      <div className="relative min-w-0" style={{ height: layout.height }}>
        {nodes.map((n) => {
          const act = onOpen?.(which, n.key);
          const sub = subOf?.(which, n.key);
          const name = nameOf(which, n.key);
          const body = (
            <>
              <span dir="auto" className="block truncate text-xs text-fg [text-align:match-parent]">{name}</span>
              <span className="block truncate text-[11px] tabular-nums text-fg-3">
                <span className="font-semibold text-fg-2">{format(n.value)}</span>
                {sub ? ` · ${sub}` : ""}
              </span>
            </>
          );
          const cls = `absolute inset-x-0 -translate-y-1/2 rounded px-1 ${which === "from" ? "text-end" : "text-start"}`;
          const pos = { top: n.y + n.h / 2 };
          const over = { onPointerEnter: () => setHot(`${which}:${n.key}`), onPointerLeave: () => setHot(null) };
          return act ? (
            <button key={n.key} type="button" title={name} className={`${cls} hover:bg-surface-2 focus-visible:outline focus-visible:outline-2`} style={pos} onClick={act} {...over}>
              {body}
            </button>
          ) : (
            <div key={n.key} title={name} className={cls} style={pos} {...over}>
              {body}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(56px,0.9fr)_minmax(0,1fr)] gap-x-1.5 max-sm:grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)] text-[11px] font-medium text-fg-3" aria-hidden>
        <span className="text-end">{headers.from}</span>
        <span />
        <span>{headers.to}</span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(56px,0.9fr)_minmax(0,1fr)] gap-x-1.5 max-sm:grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)]">
        {side("from")}
        <div ref={ref} className="min-w-0">
          <svg width={W} height={layout.height} className="block rtl:-scale-x-100" aria-hidden>
            {layout.ribbons.map((r) => {
              const [x0, x1] = [BAR + 1, W - BAR - 1];
              const mid = (x0 + x1) / 2;
              const d = `M${x0},${r.y0}C${mid},${r.y0} ${mid},${r.y1} ${x1},${r.y1}V${r.y1 + r.h}C${mid},${r.y1 + r.h} ${mid},${r.y0 + r.h} ${x0},${r.y0 + r.h}Z`;
              return (
                <path key={`${r.from}→${r.to}`} d={d} fill={SERIE.section} fillOpacity={lit(r.from, r.to) ? 0.34 : 0.1} className="transition-[fill-opacity] duration-150 motion-reduce:transition-none">
                  <title>{`${nameOf("from", r.from)} → ${nameOf("to", r.to)} : ${format(r.value)}`}</title>
                </path>
              );
            })}
            {layout.left.map((n) => <rect key={n.key} x={0} y={n.y} width={BAR} height={Math.max(2, n.h)} rx={2} fill={SERIE.section} />)}
            {layout.right.map((n) => <rect key={n.key} x={W - BAR} y={n.y} width={BAR} height={Math.max(2, n.h)} rx={2} fill={SERIE.section} />)}
          </svg>
        </div>
        {side("to")}
      </div>
    </div>
  );
}
