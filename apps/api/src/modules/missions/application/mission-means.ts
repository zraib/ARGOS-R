// ============================================================================
// IRIS — de quel moyen parle une boucle
//
// Un ordre et une mise en œuvre parlent d'une unité ; une demande de moyen, de
// l'entité qui demande.
// Sert à taire une boucle à un compte civil qui ne voit pas ce moyen, et à
// noter ce moyen sur la ligne du fil (`FeedItem.about`).
// ============================================================================

import type { MissionSnapshot } from "@/modules/missions/domain/mission";
import type { Role } from "@/shared/permissions";
import { isCollaborateurCivil, responsibilityOfRole } from "@/shared/responsibilities";
import type { MeansKind } from "@/shared/sides";

export interface MeansRef {
  kind: MeansKind;
  id: string;
}

export function meansOf(m: Pick<MissionSnapshot, "payload" | "from">): MeansRef | undefined {
  const p = m.payload;
  if (p.kind === "order" || p.kind === "task") return { kind: "unit", id: p.unitId };
  const kind = responsibilityOfRole(m.from.role as Role);
  if (!kind || !m.from.entity) return undefined;
  return { kind: kind === "equipment" ? "unit" : kind, id: m.from.entity };
}

/** Un civil lit cette boucle si elle parle d'un moyen qu'il voit ou, sans moyen nommé, si un civil l'a ouverte. */
export function civilReads(
  m: Pick<MissionSnapshot, "payload" | "from">,
  sees: (kind: MeansKind, id: string) => boolean,
): boolean {
  const about = meansOf(m);
  return about ? sees(about.kind, about.id) : isCollaborateurCivil(m.from.role as Role);
}
