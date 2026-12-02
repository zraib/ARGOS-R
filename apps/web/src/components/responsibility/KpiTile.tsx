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
    // `contents` : la tuile reste l'élément de grille. La césure, héritée, ne
    // sert qu'au libellé d'un seul mot plus large que la tuile
    // (« Approvisionnement » à 390 px), qui était sinon rogné.
    <div className="contents break-words">
      <StatTile
        {...rest}
        value={
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="whitespace-nowrap">{value}</span>
            {sub && <span className="whitespace-nowrap text-[11px] font-medium leading-tight text-fg-3">{sub}</span>}
          </span>
        }
      />
    </div>
  );
}
