"use client";

// ============================================================================
// IRIS — la catégorie START d'une victime : l'aplat, le nom, le sens
//
// L'aplat n'est jamais seul : le nom de la catégorie l'accompagne toujours,
// et son sens quand la place le permet (lecture sans couleurs, daltonisme).
// ============================================================================

import { useModules } from "@/lib/store";
import type { TriageColor } from "@/lib/triage";
import { START } from "./start";

/** Pastille de catégorie : l'aplat START, jamais sans le nom à côté. */
export function Swatch({ color, className = "h-3 w-3" }: { color: TriageColor; className?: string }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 rounded-[3px] ${className} ${START[color].fill} ${START[color].edge}`} />;
}

/** Catégorie d'une victime : aplat + nom (+ sens). */
export function Category({ color, meaning = true }: { color: TriageColor; meaning?: boolean }) {
  const c = useModules().conduite.triage;
  return (
    <span className="inline-flex items-center gap-2">
      <Swatch color={color} />
      <span className="text-[13px] font-medium text-fg">{c.names[color]}</span>
      {meaning && <span className="text-xs text-fg-2">{c.meanings[color]}</span>}
    </span>
  );
}
