import type { ComponentProps } from "react";
import { StatTile } from "@/components/ui/StatTile";

/**
 * Tuile chiffrée des écrans santé et responsabilités. Même tuile que partout
 * ailleurs, mais la valeur et son complément sont chacun insécables et se
 * replient l'un SOUS l'autre : dans une grille à deux colonnes à 390 px,
 * « 77 % » ou « sur 30 287 » se coupaient sinon au milieu du nombre.
 */
export function KpiTile({ value, sub, ...rest }: ComponentProps<typeof StatTile>) {
  return (
    <StatTile
      {...rest}
      value={
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="whitespace-nowrap">{value}</span>
          {sub && <span className="whitespace-nowrap text-[11px] font-medium leading-tight text-fg-3">{sub}</span>}
        </span>
      }
    />
  );
}
