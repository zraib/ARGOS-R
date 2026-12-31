// ============================================================================
// IRIS — la fiche d'un incident et les ordres disent la même chose (ADR 0071)
//
// Une unité entrait dans une opération par deux portes : un ordre, qui la
// prévenait et la retirait d'ailleurs, ou une case cochée sur la fiche, qui la
// disait déployée sans que personne ne le lui dise. Il n'y en a plus qu'une :
// cocher l'unité donne l'ordre, la décocher la relève.
//
// Le domaine ne connaît pas les ordres : le module qui les tient vient
// s'inscrire ici, comme pour la clôture (`ClosingService`).
// ============================================================================

import { Injectable } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";

/** Ce que change une fiche corrigée : les unités qui rejoignent l'opération, celles qui la quittent. */
export interface UnitChange {
  joining: string[];
  leaving: string[];
}

export function unitChange(before: readonly string[], after: readonly string[]): UnitChange {
  return {
    joining: [...new Set(after)].filter((id) => !before.includes(id)),
    leaving: before.filter((id) => !after.includes(id)),
  };
}

/** Le module qui tient les ordres. */
export interface AssignmentDesk {
  /** Refuse avant le premier geste : l'unité est tenue plus haut, ou sert hors de portée. Sans incident, il va naître. */
  check(change: UnitChange, incidentId: string | undefined, by: AuthUser): Promise<void>;
  assign(incidentId: string, unitIds: readonly string[], by: AuthUser): Promise<void>;
  release(incidentId: string, unitIds: readonly string[], by: AuthUser): Promise<void>;
}

@Injectable()
export class AssignmentsService {
  private desk: AssignmentDesk | undefined;

  register(desk: AssignmentDesk): void {
    this.desk = desk;
  }

  async check(change: UnitChange, incidentId: string | undefined, by: AuthUser): Promise<void> {
    if (change.joining.length + change.leaving.length > 0) await this.desk?.check(change, incidentId, by);
  }

  async assign(incidentId: string, unitIds: readonly string[], by: AuthUser): Promise<void> {
    if (unitIds.length > 0) await this.desk?.assign(incidentId, unitIds, by);
  }

  async release(incidentId: string, unitIds: readonly string[], by: AuthUser): Promise<void> {
    if (unitIds.length > 0) await this.desk?.release(incidentId, unitIds, by);
  }
}
