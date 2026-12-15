"use client";

import { Icon } from "@/components/ui/Icon";
import { TINT, type KpiProps } from "@/components/health/parts/shared";

/** Repère chiffré du réseau : icône, libellé, valeur, précision. */
export function KpiCard({ icon, label, primary, unit, secondary, tint = "neutral" }: KpiProps) {
  const c = TINT[tint];
  return (
    // Dans une liste `<dl>`, un groupe n'accepte que des `<dt>` et des `<dd>` :
    // l'icône vit donc dans le `<dt>`, posée dans la marge réservée à gauche.
    <div className="relative min-h-[58px] rounded-xl border border-line bg-surface-2 p-3 ps-[54px]">
      <dt className="truncate text-xs text-fg-2">
        <span aria-hidden className={`absolute start-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg ${c.chip}`}>
          <Icon path={icon} size={15} />
        </span>
        {label}
      </dt>
      <dd className={`mt-0.5 text-lg font-semibold leading-tight tabular-nums ${c.primary}`}>
        {primary}
        {unit && <span className="text-xs font-normal text-fg-2"> {unit}</span>}
      </dd>
      {secondary && <dd className="mt-0.5 text-xs leading-snug text-fg-3">{secondary}</dd>}
    </div>
  );
}
