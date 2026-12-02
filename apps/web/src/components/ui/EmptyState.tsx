import type { ReactNode } from "react";

/**
 * État vide d'une liste ou d'un panneau : une phrase courte qui dit qu'il n'y a
 * rien (encore), à la place d'un contenu d'exemple qu'un opérateur prendrait
 * pour de la donnée réelle. `carte` l'habille comme un panneau autonome.
 */
export function EmptyState({ label, carte, children }: { label: string; carte?: boolean; children?: ReactNode }) {
  const cls =
    "rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-xs text-fg-3";
  return (
    <div className={carte ? `carte p-4 sm:p-5` : undefined}>
      <div className={cls} role="status">
        {label}
        {children}
      </div>
    </div>
  );
}
