// ============================================================================
// IRIS — la maquette d'un abri : le PLAN DE SITE (ADR 0038)
//
// Un plan de site est une description en mètres, sans rien de three.js : où
// est chaque tente, chaque salle, chaque borne d'eau. `planShelter` le calcule
// d'après la fiche ; la scène 3D et le plan en deux dimensions le dessinent.
//
// Repère : x vers l'est, z vers le sud, y vers le haut, l'origine au centre du
// site. Une rotation `rot` se lit comme celle de three.js autour de y : à 0, la
// façade (la porte) regarde le sud ; à PI/2, l'est.
// ============================================================================

import type { ShelterNeed } from "@/lib/shelter-needs";
import type { ShelterLayout } from "./parts";

export type ShelterBuilding = "dedie" | "ecole" | "college" | "lycee" | "autre";

/** Ce que la maquette lit d'une fiche d'abri — ou d'une saisie en cours. */
export interface ShelterConfig {
  id: string;
  nom: string;
  kind?: "tentes" | "dur" | "hybride" | null;
  building?: ShelterBuilding | null;
  tents?: number | null;
  perTent?: number | null;
  /** Hybride : places du bâtiment. */
  hardCapacity?: number | null;
  capacity: number;
  occupants: number;
  adults: number;
  children: number;
  elderly: number;
  staff: number;
  supplies: "ok" | "low" | "critical";
  needItems: readonly ShelterNeed[];
  /** Véhicules du parc de l'abri, quand le compte lit cette liste. */
  vehicles?: number;
  /** Le plan composé par le responsable (ADR 0054) ; absent, l'implantation est calculée. */
  layout?: ShelterLayout | null;
}

/** Un rectangle posé au sol : centre, dimensions dans son repère, rotation. */
export interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
  rot?: number;
}

/** `hybrid` : des bâtiments et des tentes sur le même site. */
export type SiteForm = "camp" | "school" | "residence" | "hall" | "hybrid" | "unknown";

/** Une cellule où l'on dort : une tente, une salle, un box d'une grande salle. */
export interface Place extends Rect {
  /** Repère écrit sur le plan : « A-07 », « 1.04 », « H1-12 ». */
  code: string;
  kind: "tent" | "room" | "bay";
  /** Rang dans `groups` (îlot, aile, salle). */
  group: number;
  /** 0 : rez-de-chaussée. */
  level: number;
  rot: number;
  beds: number;
  /** Places prises dans la répartition CALCULÉE (la fiche ne dit pas qui dort où). */
  used: number;
  /** Une tente : le rang de son gabarit dans `tentModels`. */
  model?: number;
}

export type GroupKind = "tents" | "wing" | "dorm" | "hall";

export interface PlaceGroup extends Rect {
  code: string;
  kind: GroupKind;
  /** Hauteur du faîte ou du toit, en mètres. */
  top: number;
  /** Îlot de tentes : largeur de l'allée entre les deux rangs, 0 sans allée. */
  lane: number;
  beds: number;
  used: number;
  cells: number;
}

export type TentForm = "family" | "collective" | "marquee";

/** Le gabarit des tentes du camp, déduit du nombre de personnes par tente. */
export interface TentModel {
  form: TentForm;
  w: number;
  d: number;
  /** Hauteur des parois et du faîte. */
  wall: number;
  ridge: number;
  areaM2: number;
}

/** Une aile de bâtiment : des salles alignées, sur un ou deux côtés d'une circulation. */
export interface Wing extends Rect {
  rot: number;
  /** Salles par côté et par niveau. */
  rooms: number;
  sides: 1 | 2;
  levels: number;
  roomW: number;
  roomD: number;
  /** Largeur de la galerie (un côté) ou du couloir (deux côtés). */
  walk: number;
  /** Longueur de la cage d'escalier en bout d'aile, 0 de plain-pied. */
  stairs: number;
}

/** Une grande salle : des box de huit lits séparés par des allées. */
export interface Hall extends Rect {
  rot: number;
  rows: number;
  cols: number;
  eaves: number;
  crown: number;
}

export type ServiceKind = "reception" | "water" | "toilets" | "kitchen" | "store" | "medical" | "children" | "lighting" | "parking";

export interface ServiceUnit extends Rect {
  kind: ServiceKind;
  rot: number;
  /** Cabines, robinets, véhicules, palettes : ce que l'objet contient. */
  count: number;
  /** Parmi `count`, ce que demandent les hébergés d'aujourd'hui (latrines). */
  now?: number;
  /** `water` : une borne ou un réservoir (volume en m³). */
  tankM3?: number;
}

export type PersonKind = "children" | "adults" | "elderly" | "unknown" | "staff";

export interface Figure {
  x: number;
  z: number;
  rot: number;
  level: number;
  kind: PersonKind;
  /** Sous un toit : visible seulement quand on l'ouvre. */
  inside: boolean;
  /** Ce toit est une toile, pas un plafond. */
  tent: boolean;
}

/** Ce que le plan dimensionne au repère, à pleine capacité et pour les hébergés du moment. */
export interface SiteSizing {
  toilets: { full: number; now: number };
  taps: { full: number; now: number };
  waterM3: { full: number; now: number };
  /** Surface couverte au repère de 3,5 m² par personne, à pleine capacité. */
  coveredM2: number;
  /** Camp : terrain à prévoir au repère de 45 m² par personne ; `null` pour un bâtiment. */
  landM2: number | null;
}

export interface SitePlan {
  form: SiteForm;
  building: ShelterBuilding | null;
  name: string;
  code: string;
  /** Les composants ont été posés à la main (ADR 0054) : rien n'est une implantation type. */
  composed: boolean;
  /** L'enceinte, centrée sur l'origine. */
  site: { w: number; d: number };
  /** Le portail, au sud. */
  gateX: number;
  levels: number;
  /** Les gabarits de tentes du site : un seul pour un camp calculé, plusieurs dans un plan composé. */
  tentModels: TentModel[];
  /** Camp : tentes de l'abri, toutes, même celles qu'on ne dessine pas ; `recorded` : la fiche en donne le nombre. */
  tents: { count: number; recorded: boolean } | null;
  places: Place[];
  groups: PlaceGroup[];
  wings: Wing[];
  halls: Hall[];
  services: ServiceUnit[];
  /** Mâts d'éclairage. */
  masts: { x: number; z: number }[];
  roads: Rect[];
  /** Les sols en dur : tout le terrain d'un bâtiment, le tour des bâtiments ailleurs. */
  paved: Rect[];
  /** Terrain de sport d'un complexe sportif ou d'un stade. */
  pitch: Rect | null;
  trees: { x: number; z: number; size: number; tall: boolean }[];
  figures: Figure[];
  /** Personnes représentées par une silhouette (1, sauf très grands sites). */
  perFigure: number;
  sizing: SiteSizing;
  capacity: number;
  occupants: number;
  /** Hébergés au-delà des places. */
  overflow: number;
  /** Places dessinées quand le site dépasse ce que la maquette peut montrer. */
  drawnBeds: number;
  /** Services dont la fiche déclare le manque, avec les besoins cochés qui le disent. */
  missing: Partial<Record<ServiceKind, ShelterNeed[]>>;
  supplies: ShelterConfig["supplies"];
}
