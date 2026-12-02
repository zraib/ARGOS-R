export type Tone = "red" | "amber" | "gold" | "green" | "blue" | "gray" | "purple";
export type PillSize = "sm" | "md";

const TONES: Record<Tone, string> = {
  red: "bg-danger-500/15 text-red-700 dark:text-danger-400",
  amber: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
  gold: "bg-or-500/15 text-or-500",
  green: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  gray: "bg-surface-3 text-fg-2",
  purple: "bg-purple-500/15 text-purple-700 dark:text-purple-400",
};

// Jamais sous 10 px : une pastille en capitales plus petite ne se lit pas.
const SIZES: Record<PillSize, string> = {
  sm: "px-1.5 py-px text-[10px]",
  md: "px-2 py-0.5 text-[11px]",
};

/** Petite pastille de statut colorée pour les statuts hors des six types de Badge. */
export function Pill({ tone, label, size = "md" }: { tone: Tone; label: string; size?: PillSize }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-md font-bold uppercase tracking-wide ${TONES[tone]} ${SIZES[size]}`}>
      {label}
    </span>
  );
}

/** Petite pastille + libellé, utilisée dans les légendes et tableaux de flux. */
export function Dot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}
