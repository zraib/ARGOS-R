"use client";

import type { MarkerKind } from "@/lib/types";
import { TreeLeaf } from "@/components/map/parts/shared";

/** Ligne d'un élément : cliquer sélectionne le marqueur et recentre la carte. */
export function LeafRow({ leaf, sel, select }: { leaf: TreeLeaf; sel: boolean; select: (k: MarkerKind, id: string) => void }) {
  return (
    // Sous lg la ligne monte à 44 px : au doigt, une ligne de 20 px est
    // impossible à viser sans toucher sa voisine.
    <button
      type="button"
      onClick={() => select(leaf.kind, leaf.opens ?? leaf.id)}
      aria-pressed={sel}
      className={`flex min-h-11 w-full items-center gap-2 rounded-md px-1.5 py-1 text-start text-[13px] transition-colors focus-visible:-outline-offset-2 lg:min-h-7 lg:text-[12.5px] ${
        sel ? "bg-accent-fill/20 font-semibold text-accent" : "text-fg-2 hover:bg-surface-3 hover:text-fg"
      }`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${sel ? "bg-accent-fill" : "bg-fg-3/60"}`} />
      <span className="truncate">{leaf.label}</span>
    </button>
  );
}
