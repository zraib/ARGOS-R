import type { ResponsibleKind } from "@/lib/responsibles";
import type { Role } from "@/lib/roles";
// Types partagés par l'espace de travail de la carte et ses panneaux.
import { type BadgeType } from "@/components/ui/Badge";
import type { Side } from "@/lib/sides";

export interface SelLine {
  k: string; v: string;
  /** La page que cette ligne ouvre : l'opération d'un tracé, la fiche d'un incident. */
  href?: string;
}

export interface SelInfo {
  titre: string; sub: string; badgeType: BadgeType; badgeLabel: string;
  /** Militaire ou civil, pour un moyen (unité, établissement, morgue, abri). */
  side?: Side;
  lines: SelLine[]; action?: () => void;
  /** Le titulaire de l'élément (commandant, directeur, poste déployé…) : présence et contact. */
  responsible?: { kind: ResponsibleKind; entityId: string; role?: Role; matricule?: string; incidentId?: string };
  /** Un tracé de la conduite : ses alertes, son histoire et ses gestes suivent ses lignes (ADR 0057). */
  trace?: string;
  /** Un croquis : ses gestes suivent ses lignes (ADR 0088). */
  sketch?: string;
  /** Retirer l'élément de la carte — un poste, en mode édition. */
  remove?: () => void;
}
