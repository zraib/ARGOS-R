// Pastille d'état des tables et des cartes. L'union `type` couvre la gravité
// (high / medium / low) et l'avancement (on_hold : à traiter · info : en cours
// · active : nominal, prêt · completed : clos).
//
// Chaque teinte est une couleur d'ÉTAT : l'or de l'insigne est l'accent de
// l'interface et ne dit jamais un état.

export type BadgeType =
  | "high"
  | "medium"
  | "low"
  | "active"
  | "on_hold"
  | "info"
  | "completed";

const STYLES: Record<BadgeType, string> = {
  high: "bg-danger-500/15 text-red-700 dark:text-danger-400",
  medium: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
  low: "bg-surface-3 text-fg-2",
  active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  on_hold: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
  info: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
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
