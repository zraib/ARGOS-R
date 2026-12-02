"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Corps de l'étape courante d'un assistant.
 *
 * À chaque changement d'étape, le focus vient sur cette région, nommée
 * « Étape n sur N : libellé » : un lecteur d'écran annonce la nouvelle étape,
 * et la tabulation repart de son premier champ au lieu de rester sur le bouton
 * « Suivant » — qui, à la dernière étape, est remplacé par le bouton d'envoi.
 * À l'ouverture, le focus reste celui que pose la fenêtre.
 */
export function StepRegion({ step, label, children }: { step: number; label: string; children: ReactNode }) {
  const region = useRef<HTMLDivElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    region.current?.focus();
  }, [step]);
  return (
    <div ref={region} tabIndex={-1} role="group" aria-label={label} className="rounded-lg outline-none">
      {children}
    </div>
  );
}
