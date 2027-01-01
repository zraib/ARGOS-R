import { pinHTML, type PinSpec } from "@/lib/map/pins";
import "@/components/map/pins.css";

/**
 * Le repère de la carte, hors de la carte : légende, recherche, listes, fiches.
 * Le même dessin partout, pour que l'un se reconnaisse dans l'autre. Décoratif :
 * ce qu'il montre est écrit à côté.
 */
export function PinIcon({ spec, size = 24 }: { spec: PinSpec; size?: number }) {
  const html = pinHTML({ ...spec, size: spec.shape === "drop" ? Math.round(size / 1.15) : size, label: undefined, live: false, selected: false });
  return <span aria-hidden="true" className="pin-hors-carte inline-flex shrink-0 items-center justify-center" dangerouslySetInnerHTML={{ __html: html }} />;
}
