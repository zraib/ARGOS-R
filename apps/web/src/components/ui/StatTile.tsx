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
  tint?: "or" | "danger" | "green" | "blue" | "rdia" | "amber" | "gray" | "sec";
  sub?: ReactNode;
}) {
  const tints: Record<string, string> = {
    or: "bg-or-500/15 text-or-500",
    danger: "bg-danger-500/10 text-red-700 dark:text-danger-400",
    green: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    blue: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
    rdia: "bg-surface-3 text-fg-2",
    amber: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
    gray: "bg-surface-3 text-fg-2",
    // Couleur de la section courante : un chiffre de contexte, pas un état.
    sec: "bg-sec/10 text-sec",
  };
  return (
    // Rembourrage réduit sur téléphone : dans une grille à deux colonnes à
    // 375 px, 16 px de chaque côté ne laissaient plus de place au libellé.
    <div className="carte flex items-center gap-3 p-3 sm:p-4">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tints[tint]}`}>
        <Icon path={icon} size={20} />
      </div>
      <div className="min-w-0">
        {/* Deux lignes au plus : tronqué, un libellé de chiffre clé ne dit plus
            rien. La césure sert au libellé d'un seul mot plus large que la tuile
            (« Approvisionnement » dans une grille à deux colonnes à 390 px). */}
        <div className="line-clamp-2 break-words text-xs leading-tight text-fg-2">{label}</div>
        {/* La valeur est insécable (« 77 % ») et son complément se replie SOUS
            elle quand la place manque. Un complément long (« sur 27 957 · 7
            établissements non renseignés ») passe à la ligne entre ses mots,
            sans déborder de la tuile. */}
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="whitespace-nowrap text-2xl font-semibold leading-none tabular-nums text-fg">{value}</span>
          {sub && <span className="min-w-0 text-[11px] font-medium leading-tight text-fg-3">{sub}</span>}
        </div>
      </div>
    </div>
  );
}
