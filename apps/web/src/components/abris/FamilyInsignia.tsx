"use client";

// ============================================================================
// IRIS — insigne d'une famille d'abris (camp de tentes, bâtiment en dur)
//
// L'insigne de la console, avec l'icône de la famille.
// ============================================================================

import { Insignia } from "@/components/console";
import { FAMILY_ICON } from "@/components/abris/signals";
import type { ShelterFamily } from "@/lib/entites";

export function FamilyInsignia({ family, code, title, size }: { family: ShelterFamily; code: string; title?: string; size: "xs" | "md" | "lg" }) {
  return <Insignia size={size} code={code} icon={FAMILY_ICON[family]} title={title} />;
}
