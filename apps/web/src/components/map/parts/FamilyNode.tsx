"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useModules, type LayerState } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import type { MarkerKind } from "@/lib/types";
import { TreeFamily } from "@/components/map/parts/shared";
import { Switch } from "@/components/map/parts/Switch";
import { LayerNode } from "@/components/map/parts/LayerNode";

/** Nœud « famille » de l'arbre des couches : repliable + interrupteur global. */
export function FamilyNode({
  family, layers, toggleLayer, selMarker, select,
}: {
  family: TreeFamily; layers: LayerState; toggleLayer: (k: keyof LayerState) => void;
  selMarker: { kind: MarkerKind; id: string } | null; select: (k: MarkerKind, id: string) => void;
}) {
  const c = useModules().carte;
  const [open, setOpen] = useState(true);
  const anyOn = family.layers.some((l) => layers[l.key]);
  const setAll = (v: boolean) => family.layers.forEach((l) => { if (layers[l.key] !== v) toggleLayer(l.key); });
  return (
    <section className="border-b border-line pb-1.5 last:border-b-0 last:pb-0">
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-md text-start transition-colors hover:text-accent lg:min-h-8"
        >
          <span className="flex h-7 w-6 shrink-0 items-center justify-center text-fg-3">
            <Icon path={UI_ICONS.caretDown} size={11} strokeWidth={2.5} className={`transition-transform motion-reduce:transition-none ${open ? "" : "-rotate-90 rtl:rotate-90"}`} />
          </span>
          <h3 className="surtitre min-w-0 flex-1 truncate">{family.label}</h3>
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={anyOn}
          onClick={() => setAll(!anyOn)}
          aria-label={tpl(c.layer_family, { nom: family.label })}
          className="cible-tactile flex shrink-0 items-center justify-center rounded-md pe-1"
        >
          <Switch on={anyOn} />
        </button>
      </div>
      {open && (
        <div className="flex flex-col">
          {family.layers.map((l) => (
            <LayerNode
              key={l.key}
              layer={l}
              on={layers[l.key]}
              toggle={() => toggleLayer(l.key)}
              selMarker={selMarker}
              select={select}
            />
          ))}
        </div>
      )}
    </section>
  );
}
