// ============================================================================
// IRIS — ce qu'une opération tient encore, et ce qu'il en advient (ADR 0061)
//
// Clore un incident ne rendait rien : les unités restaient déployées, les
// demandes ouvertes, et personne ne disait à l'abri que l'opération était finie.
// Chaque chose qu'une opération tient a maintenant un sort, écrit d'avance :
//
//   blocks   elle empêche de clore : un blessé attend encore d'être pris en charge ;
//   ends     la clôture y met fin : une unité est relevée, une demande retirée ;
//   stays    elle reste : un abri héberge encore, un barrage est toujours sur la route.
//
// Le domaine ne connaît ni les ordres, ni les demandes, ni les convois : chaque
// module vient dire ce que l'opération tient chez lui et ce qu'il en fait à la
// clôture (`register`), comme pour la suppression d'un incident.
// ============================================================================

import { Injectable, Logger } from "@nestjs/common";
import type { MeansReader } from "@/modules/domain/means-view.service";
import type { MeansKind } from "@/shared/sides";

export const STANDING_FATES = ["blocks", "ends", "stays"] as const;
export type StandingFate = (typeof STANDING_FATES)[number];

/** Dans l'ordre où on les lit. */
export const STANDING_KINDS = [
  "wounded",
  "evacuating",
  "unit",
  "people",
  "vehicles",
  "equipment",
  "request",
  "convoy",
  "triage_point",
  "planned_tracing",
  "tracing",
  "shelter",
  "field_hospital",
  "morgue",
] as const;
export type StandingKind = (typeof STANDING_KINDS)[number];

/** Une chose que l'opération tient encore, telle que l'écran la reçoit. */
export interface StandingItem {
  kind: StandingKind;
  fate: StandingFate;
  /** L'unité, l'abri, la demande… ; pour des personnes ou du matériel, l'entité qui les prête. */
  id: string;
  label: string;
  /** Combien : blessés en attente, personnes engagées, hébergés… Absent quand la chose compte pour une. */
  count?: number;
  /** Le PC FAR doit la régler avant de se retirer : personne ne pourrait plus le faire après lui. */
  beforeFarEnds?: boolean;
}

/** Ce qu'un module déclare : la même chose, et qui a le droit de la connaître. */
export interface StandingEntry extends StandingItem {
  /** Les moyens que cette ligne nomme : un civil ne la lit que s'il les voit tous. */
  means?: { kind: MeansKind; id: string }[];
  /** Une affaire entre militaires : les civils ne la lisent pas. */
  militaryOnly?: boolean;
}

/** Celui qui clôt. */
export interface ClosingActor {
  username: string;
}

/** La part d'un module dans une opération qui se ferme. */
export interface ClosingPart {
  standing(incidentId: string): StandingEntry[] | Promise<StandingEntry[]>;
  /** L'incident vient d'être clos : rendre ce que la clôture termine. */
  settle?(incidentId: string, by: ClosingActor): void | Promise<void>;
}

/** Ce que lisent les unités, les demandeurs et les convois : pourquoi leur tâche s'arrête. */
export const CLOSED_REASON = "Opération close.";

const FATE_ORDER = new Map(STANDING_FATES.map((f, i) => [f, i]));
const KIND_ORDER = new Map(STANDING_KINDS.map((k, i) => [k, i]));

@Injectable()
export class ClosingService {
  private readonly logger = new Logger("Closing");
  private readonly parts: { name: string; part: ClosingPart }[] = [];

  register(name: string, part: ClosingPart): void {
    this.parts.push({ name, part });
  }

  async standing(incidentId: string): Promise<StandingEntry[]> {
    const all = await Promise.all(this.parts.map(({ part }) => part.standing(incidentId)));
    return all
      .flat()
      .sort((a, b) => FATE_ORDER.get(a.fate)! - FATE_ORDER.get(b.fate)! || KIND_ORDER.get(a.kind)! - KIND_ORDER.get(b.kind)! || a.label.localeCompare(b.label, "fr"));
  }

  /** La même liste, telle que ce lecteur a le droit de la connaître. */
  async read(incidentId: string, reader: MeansReader): Promise<StandingItem[]> {
    const seen = (await this.standing(incidentId)).filter((e) => !reader.civil || (!e.militaryOnly && (e.means ?? []).every((m) => reader.sees(m.kind, m.id))));
    return seen.map(({ means: _means, militaryOnly: _side, label, ...item }) => ({ ...item, label: reader.mask(label) }));
  }

  /** La clôture est déjà enregistrée : la part d'un module qui échoue se signale, et n'empêche pas les autres. */
  async settle(incidentId: string, by: ClosingActor): Promise<void> {
    for (const { name, part } of this.parts) {
      try {
        await part.settle?.(incidentId, by);
      } catch (e) {
        this.logger.error(`${incidentId} clos, mais ${name} n'a pas tout rendu : ${(e as Error).message}`);
      }
    }
  }
}
