import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

/** Tuile KPI compacte : icône teintée + libellé + grande valeur. Réutilisée par les modules. */
export function StatTile({
  label,
  value,
  icon,
  tint = "or",
  sub,
}: {
  label: string;
  value: ReactNode;
  icon: string;
  tint?: "or" | "danger" | "green" | "blue" | "rdia" | "amber" | "gray";
  sub?: ReactNode;
}) {
  const tints: Record<string, string> = {
    or: "bg-or-500/15 text-or-500",
    danger: "bg-danger-500/10 text-danger-500",
    green: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    blue: "bg-blue-500/10 text-blue-500",
    rdia: "bg-surface-3 text-fg-2",
    amber: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    gray: "bg-surface-3 text-fg-2",
  };
  return (
    // Rembourrage réduit sur téléphone : dans une grille à deux colonnes à
    // 375 px, 16 px de chaque côté ne laissaient plus de place au libellé.
    <div className="carte flex items-center gap-3 p-3 sm:p-4">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tints[tint]}`}>
        <Icon path={icon} size={20} />
      </div>
      <div className="min-w-0">
        {/* Deux lignes au plus : tronqué, un libellé de chiffre clé ne dit plus rien. */}
        <div className="line-clamp-2 text-xs leading-tight text-fg-2">{label}</div>
        <div className="mt-0.5 flex items-end gap-2">
          <span className="text-2xl font-semibold leading-none tabular-nums text-fg">{value}</span>
          {sub && <span className="text-[11px] font-medium text-fg-3">{sub}</span>}
        </div>
      </div>
    </div>
  );
}
