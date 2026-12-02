"use client";

import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { DELTA_ICONS } from "@/components/whatif/parts/shared";

/** « 62 → 74 » : la valeur d'avant en retrait, celle d'après en avant. */
export function BeforeAfter({ before, after, className = "" }: { before: number; after: number; className?: string }) {
  const m = useModules().simu.whatif;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 font-mono tabular-nums ${className}`}>
      <span className="text-fg-2">
        <span className="sr-only">{m.before} </span>
        {before}
      </span>
      <Icon path={DELTA_ICONS.to} size={12} strokeWidth={2.2} className="text-fg-3 rtl:rotate-180" />
      <span className="font-semibold text-fg">
        <span className="sr-only">{m.after} </span>
        {after}
      </span>
    </span>
  );
}
