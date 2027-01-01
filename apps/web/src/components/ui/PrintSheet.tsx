"use client";

// ============================================================================
// IRIS — la feuille qu'on imprime
//
// Ce qui sort de l'imprimante n'est pas l'écran : un document sobre, en noir,
// posé à côté de l'application et montré à elle seule au moment d'imprimer
// (`globals.css`). La fenêtre du navigateur s'ouvre dès qu'il est prêt.
// ============================================================================

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function PrintSheet({ title, onDone, children }: { /** Le nom proposé pour un PDF. */ title: string; onDone: () => void; children: ReactNode }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const was = document.title;
    document.title = title;
    const after = () => done.current();
    window.addEventListener("afterprint", after);
    const timer = setTimeout(() => window.print(), 60);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", after);
      document.title = was;
    };
  }, [title]);
  return createPortal(<div className="print-sheet">{children}</div>, document.body);
}
