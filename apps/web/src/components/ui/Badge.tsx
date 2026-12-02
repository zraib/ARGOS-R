// Recrée le <Badge type label /> d'AminDesign utilisé dans tout le prototype.
// L'union `type` couvre la gravité (high/medium/low) et le statut de workflow
// (active/on_hold/completed) : un seul composant sert toutes les tables et cartes.

export type BadgeType =
  | "high"
  | "medium"
  | "low"
  | "active"
  | "on_hold"
  | "completed";

const STYLES: Record<BadgeType, string> = {
  high: "bg-danger-500/15 text-red-700 dark:text-danger-400",
  medium: "bg-or-500/15 text-or-500",
  low: "bg-surface-3 text-fg-2",
  active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  on_hold: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  completed: "bg-surface-3 text-fg-2",
};

export function Badge({ type, label }: { type: BadgeType; label: string }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${STYLES[type]}`}
    >
      {label}
    </span>
  );
}
