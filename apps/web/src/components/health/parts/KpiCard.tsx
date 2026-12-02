"use client";

import { Icon } from "@/components/ui/Icon";
import { TINT, type KpiProps } from "@/components/health/parts/shared";

/** Repère chiffré du réseau : icône, libellé, valeur, précision. */
export function KpiCard({ icon, label, primary, unit, secondary, tint = "neutral" }: KpiProps) {
  const c = TINT[tint];
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2 p-3">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${c.chip}`}>
        <Icon path={icon} size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="truncate text-xs text-fg-2">{label}</dt>
        <dd className={`mt-0.5 text-lg font-semibold leading-tight tabular-nums ${c.primary}`}>
          {primary}
          {unit && <span className="text-xs font-normal text-fg-2"> {unit}</span>}
        </dd>
        {secondary && <dd className="mt-0.5 text-xs leading-snug text-fg-3">{secondary}</dd>}
      </div>
    </div>
  );
}
