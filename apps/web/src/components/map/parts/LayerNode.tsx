"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import type { MarkerKind } from "@/lib/types";
import { TreeLayer } from "@/components/map/parts/shared";
import { Switch } from "@/components/map/parts/Switch";
import { LeafRow } from "@/components/map/parts/LeafRow";

/** Nœud « couche » : interrupteur d'affichage + liste repliable des éléments. */
export function LayerNode({
  layer, on, toggle, selMarker, select,
}: {
  layer: TreeLayer; on: boolean; toggle: () => void;
  selMarker: { kind: MarkerKind; id: string } | null; select: (k: MarkerKind, id: string) => void;
}) {
  const c = useModules().carte;
  const [open, setOpen] = useState(false);
  const has = layer.leaves.length > 0;
  /** Choisir un élément d'une couche masquée la rallume : sinon la carte y irait sans rien montrer. */
  const show = (k: MarkerKind, id: string) => {
    if (!on) toggle();
    select(k, id);
  };
  return (
    <div>
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          disabled={!has}
          aria-expanded={has ? open : undefined}
          aria-label={tpl(c.layer_items, { nom: layer.label })}
          className="cible-tactile flex h-7 w-6 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:invisible"
        >
          <Icon path={UI_ICONS.caretDown} size={10} strokeWidth={2.5} className={`transition-transform motion-reduce:transition-none ${open ? "" : "-rotate-90 rtl:rotate-90"}`} />
        </button>
        {/* Toute la ligne bascule la couche : le libellé n'est pas un second bouton à viser. */}
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={toggle}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md py-1 pe-1 text-start transition-colors hover:text-accent lg:min-h-8"
        >
          <span className={`min-w-0 flex-1 truncate text-[13px] ${on ? "text-fg" : "text-fg-3"}`}>
            {layer.label}
            {has && <span className="ms-1.5 text-[11.5px] tabular-nums text-fg-3">{layer.leaves.length}</span>}
          </span>
          <Switch on={on} />
        </button>
      </div>
      {open && has && (
        <div className="mb-1 ms-3 flex max-h-44 flex-col overflow-y-auto overflow-x-hidden overscroll-contain border-s border-line ps-1.5">
          {layer.leaves.map((l) => (
            <LeafRow key={`${l.kind}-${l.id}`} leaf={l} select={show} sel={selMarker?.kind === l.kind && selMarker.id === (l.opens ?? l.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
