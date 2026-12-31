"use client";

// ============================================================================
// IRIS — la marque « militaire » ou « civil » d'un moyen
//
// Sur chaque carte, chaque fiche, chaque ligne : on sait d'un coup d'œil de quel
// côté est le moyen, donc qui l'engage. Le mot est toujours écrit et la forme
// change avec lui (cadre plein et bouclier, cadre pointillé et bâtiment) : ni
// l'un ni l'autre n'est un état, la marque ne prend aucune couleur d'état.
// ============================================================================

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import type { Side } from "@/lib/sides";

/** Un bâtiment public : trait 24 × 24, comme `lib/icons`. */
const CIVIL_ICON = "M3 21h18 M5 21V10 M9.5 21V10 M14.5 21V10 M19 21V10 M3 10l9-6 9 6z";
export const SIDE_ICONS: Record<Side, string> = { military: UI_ICONS.shield, civil: CIVIL_ICON };

export function SideMark({ side, size = "sm", className = "" }: { side: Side; size?: "xs" | "sm"; className?: string }) {
  const label = useModules().moyens.side[side];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border font-medium leading-none ${
        size === "xs" ? "h-[18px] px-1 text-[10px]" : "h-5 px-1.5 text-[11px]"
      } ${side === "military" ? "border-line-strong bg-surface-3 text-fg" : "border-dashed border-line-strong text-fg-2"} ${className}`}
    >
      <Icon path={SIDE_ICONS[side]} size={size === "xs" ? 10 : 11} strokeWidth={2} className="text-sec" />
      {label}
    </span>
  );
}
