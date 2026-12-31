"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { Pill } from "@/components/ui/Pill";
import { tpl } from "@/lib/i18n/format";
import { useDict, useModules } from "@/lib/store";

/** Ligne « moyen » sélectionnable (unité ou hôpital), avec sa distance et la mention « suggéré ». */
export function ResponderRow({
  item,
  selected,
  suggested,
  marks,
  onToggle,
}: {
  item: { id: string; nom: string; ville: string; km: number | null };
  selected: boolean;
  suggested: boolean;
  /** Une marque avant la mention « suggéré » (militaire ou civil). */
  marks?: ReactNode;
  onToggle: (id: string) => void;
}) {
  const t = useDict();
  const wz = useModules().operations.wizard;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={() => onToggle(item.id)}
      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-start transition-colors max-lg:min-h-[44px] ${
        selected ? "border-accent bg-accent-fill/15" : "border-line-strong hover:border-accent/60 hover:bg-surface-2"
      }`}
    >
      <span aria-hidden className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${selected ? "bg-accent-fill text-accent-on" : "border border-line-strong"}`}>
        {selected && <Icon path={UI_ICONS.check} size={11} strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        <span dir="auto" className="block truncate text-sm font-medium text-fg [text-align:match-parent] lg:text-[13px]">{item.nom}</span>
        {/* Sur la ligne cochée, dont le fond est teinté, le second rang passe un cran plus foncé. */}
        <span className={`block truncate text-xs ${selected ? "text-fg-2" : "text-fg-3"}`}>
          {item.km != null ? tpl(wz.place_km, { place: item.ville, km: item.km }) : item.ville}
        </span>
      </span>
      {marks}
      {suggested && <Pill tone="green" size="sm" label={t.wz_suggested} />}
    </button>
  );
}
