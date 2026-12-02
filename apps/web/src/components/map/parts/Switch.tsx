"use client";

import type { ReactNode } from "react";

/**
 * Interrupteur compact — le dessin seul. Allumé : piste or, curseur d'encre du
 * côté de fin ; éteint : piste grise, curseur du côté de départ. La POSITION
 * du curseur dit l'état autant que la couleur.
 */
export function Switch({ on }: { on: boolean }) {
  return (
    // inline-flex obligatoire : un <span> en ligne ignore sa hauteur et sa largeur.
    <span
      aria-hidden="true"
      className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 motion-reduce:transition-none ${
        on ? "justify-end bg-accent-fill ring-1 ring-inset ring-accent/50" : "justify-start bg-fg-3/75"
      }`}
    >
      <span className={`h-4 w-4 rounded-full shadow-sm ${on ? "bg-accent-on" : "bg-surface"}`} />
    </span>
  );
}

/**
 * Une ligne « libellé + interrupteur » : toute la ligne se clique, et c'est
 * elle qui porte le rôle `switch` pour les lecteurs d'écran.
 */
export function SwitchRow({
  label,
  on,
  onToggle,
  hint,
  disabled = false,
  title,
  className = "",
}: {
  label: ReactNode;
  on: boolean;
  onToggle: () => void;
  /** Précision sous le libellé (compte, provenance). */
  hint?: ReactNode;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      title={title}
      onClick={onToggle}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg text-start text-[13px] text-fg transition-colors hover:text-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-fg lg:min-h-8 ${className}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {hint && <span className="block truncate text-[11px] text-fg-3">{hint}</span>}
      </span>
      <Switch on={on} />
    </button>
  );
}
