// Rail fin + barre remplie. Hauteur et couleur de remplissage configurables :
// taux de préparation d'une unité, occupation d'un hôpital, avancement d'une
// opération.
//
// La valeur est TOUJOURS écrite à côté de la barre, en texte : seule, la barre
// est un rappel visuel, masqué aux lecteurs d'écran. Quand elle porte la
// valeur à elle seule, `label` la nomme et elle devient une vraie jauge.

interface ProgressBarProps {
  /** 0–100 */
  value: number;
  /** Classes Tailwind pour le remplissage (ex. "bg-emerald-500", "bg-danger-500"). */
  fill?: string;
  /** utilitaire de hauteur du rail, ex. "h-1.5" | "h-2" */
  height?: string;
  /** Nom de la jauge pour un lecteur d'écran ; sans lui la barre est décorative. */
  label?: string;
}

export function ProgressBar({ value, fill = "bg-accent-fill", height = "h-1.5", label }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, value));
  const a11y = label
    ? ({ role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(pct) } as const)
    : ({ "aria-hidden": true } as const);
  return (
    <div className={`w-full ${height} overflow-hidden rounded-full bg-surface-3`} {...a11y}>
      <div className={`h-full rounded-full ${fill}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
