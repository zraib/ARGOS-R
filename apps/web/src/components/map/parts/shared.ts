import type { ResponsibleKind } from "@/lib/responsibles";
import type { Role } from "@/lib/roles";
// Types partagés par l'espace de travail de la carte et ses panneaux.
import { type BadgeType } from "@/components/ui/Badge";
import type { LayerState } from "@/lib/store";
import type { MarkerKind } from "@/lib/types";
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

// ---------------------------------------------------------------------------
// Surcouches adaptatives
//
// À partir de `lg`, le rail d'outils est une colonne au bord de départ : le
// panneau choisi s'ouvre à côté de lui, et la fiche de l'élément sélectionné
// vit au bord de fin, sous les commandes de vue — les deux se lisent ensemble.
//
// En dessous, la carte n'a plus la place de porter 340 px de panneau : à
// 390 px il la recouvrirait. Le rail devient une rangée en haut de la carte et
// le MÊME panneau s'ancre en feuille basse ; il n'y a qu'une feuille, qui
// montre soit l'outil ouvert, soit la sélection. Les commandes natives de
// MapLibre (zoom, boussole, recentrage) sont remontées sous le rail par
// `globals.css`, hors de portée de la feuille.
// ---------------------------------------------------------------------------

/** Élément réel de la carte, listé sous sa couche. */
export interface TreeLeaf {
  id: string; label: string; kind: MarkerKind;
  /** L'élément que la ligne ouvre, quand ce n'est pas elle : un ordre ouvre son incident. */
  opens?: string;
}

/** Couche cartographique : interrupteur + éléments qu'elle contient. */
export interface TreeLayer { key: keyof LayerState; label: string; leaves: TreeLeaf[] }

export interface TreeFamily { label: string; layers: TreeLayer[] }
