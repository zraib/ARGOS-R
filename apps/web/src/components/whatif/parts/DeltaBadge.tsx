"use client";

import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { DELTA_ICONS, signed } from "@/components/whatif/parts/shared";

// Le score mesure un RISQUE : un écart positif l'aggrave, un écart négatif
// l'améliore. Le sens est porté par la flèche et par le signe ; la couleur ne
// fait que le redoubler.
const TONES = {
  up: "border-danger-500/40 text-red-700 dark:bg-danger-500/15 dark:text-danger-400",
  down: "border-emerald-600/40 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400",
  flat: "border-line text-fg-2",
} as const;

const SIZES = {
  sm: "gap-1 px-1.5 py-0.5 text-[11px]",
  md: "gap-1.5 px-2 py-1 text-[13px]",
} as const;

/** Écart d'un score par rapport à la situation de base. */
export function DeltaBadge({ delta, suffix = "", size = "sm" }: { delta: number; suffix?: string; size?: keyof typeof SIZES }) {
  const m = useModules().simu.whatif;
  const dir = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  const spoken = { up: m.dir_up, down: m.dir_down, flat: m.dir_flat }[dir];
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border font-semibold tabular-nums ${TONES[dir]} ${SIZES[size]}`}>
      <Icon path={DELTA_ICONS[dir]} size={size === "md" ? 13 : 11} strokeWidth={2.6} />
      {/* La police à chasse fixe ne porte que le nombre : l'unité, qui peut être en arabe, reste dans la police du texte. */}
      <span>
        <span dir="ltr" className="font-mono">
          {signed(delta)}
        </span>
        {suffix}
      </span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}
