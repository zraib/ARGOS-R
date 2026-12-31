// ============================================================================
// IRIS — les services communs d'un abri, dimensionnés au repère
//
// La fiche ne dit pas où sont les latrines ni combien il y en a : la maquette
// montre ce qu'il FAUT au repère Sphère pour la capacité de l'abri, et marque
// à part ce que demandent les hébergés du moment. Les besoins cochés sur la
// fiche (« eau », « sanitaires »…) signalent le service qui manque.
// ============================================================================

import { shelterNeeds } from "@/lib/entites";
import type { ShelterNeed } from "@/lib/shelter-needs";
import { DRAW_LIMITS, NEED_SERVICE, SITE_NORMS } from "./norms";
import type { ServiceKind, ServiceUnit, ShelterConfig, SiteSizing } from "./types";

const tapsFor = (people: number) => Math.ceil(Math.max(0, people) / SITE_NORMS.peoplePerTap);

/** Les places sous tente d'un abri. */
const tented = (c: ShelterConfig) => (c.kind === "tentes" ? Math.max(0, c.capacity) : c.kind === "hybride" ? Math.max(0, c.capacity - (c.hardCapacity ?? 0)) : 0);

export function siteSizing(c: ShelterConfig): SiteSizing {
  const full = shelterNeeds(c.capacity, 0);
  const now = shelterNeeds(c.occupants, 0);
  return {
    toilets: { full: full.toilets, now: now.toilets },
    taps: { full: tapsFor(c.capacity), now: tapsFor(c.occupants) },
    waterM3: { full: full.waterM3, now: now.waterM3 },
    coveredM2: Math.round(Math.max(0, c.capacity) * SITE_NORMS.coveredM2PerPerson),
    // Un bâtiment a déjà son terrain : seuls ceux qui dorment sous la tente en demandent.
    landM2: tented(c) > 0 ? tented(c) * SITE_NORMS.landM2PerPerson : null,
  };
}

/** Les services que la fiche dit manquer, avec les besoins qui le disent. */
export function missingServices(needs: readonly ShelterNeed[]): Partial<Record<ServiceKind, ShelterNeed[]>> {
  const out: Partial<Record<ServiceKind, ShelterNeed[]>> = {};
  for (const n of needs) (out[NEED_SERVICE[n]] ??= []).push(n);
  return out;
}

/** Palettes en stock : l'approvisionnement déclaré, rendu visible. */
export const PALLETS: Record<ShelterConfig["supplies"], number> = { ok: 12, low: 5, critical: 1 };

/** Largeur et profondeur des tentes de service, en mètres. */
export const SERVICE_SIZE = { reception: [6, 5], kitchen: [10, 6.5], store: [9, 6], medical: [7, 6], children: [12, 9] } as const;

/** Un service à poser : ses unités dans un repère local centré, façade vers +z. */
export interface ServiceBlock {
  w: number;
  d: number;
  units: Omit<ServiceUnit, "rot">[];
}

const single = (kind: keyof typeof SERVICE_SIZE, count = 1): ServiceBlock => {
  const [w, d] = SERVICE_SIZE[kind];
  return { w, d, units: [{ kind, x: 0, z: 0, w, d, count }] };
};
/** Une place de stationnement par véhicule. */
export const parkingLength = (vehicles: number) => vehicles * 3.4 + 0.6;

/** Le point d'eau : les réservoirs d'une journée de stock, et les bornes devant. */
export function waterBlock(sizing: SiteSizing): ServiceBlock {
  const day = sizing.waterM3.full;
  // Citernes souples de 5 m³ pour un petit site, réservoirs de 45 m³ au-delà.
  const tankM3 = day <= 40 ? 5 : 45;
  return waterUnits(Math.min(DRAW_LIMITS.tanks, Math.max(1, Math.ceil(day / tankM3))), tankM3, Math.min(24, Math.max(1, sizing.taps.full)));
}

/** Des réservoirs en file, leurs robinets devant ; l'un ou l'autre peut manquer. */
export function waterUnits(tanks: number, tankM3: number, taps: number): ServiceBlock {
  const side = tanks === 0 ? 0 : tankM3 === 5 ? 2.6 : 7;
  const tankStep = side + 0.8;
  const w = Math.max(tanks * tankStep, taps * 1.7) + 1;
  const d = tanks === 0 ? 1.7 : taps === 0 ? side + 0.8 : side + 4.4;
  const units: ServiceBlock["units"] = [];
  for (let i = 0; i < tanks; i++) units.push({ kind: "water", x: (i - (tanks - 1) / 2) * tankStep, z: -d / 2 + side / 2 + 0.4, w: side, d: side, count: 1, tankM3 });
  for (let i = 0; i < taps; i++) units.push({ kind: "water", x: (i - (taps - 1) / 2) * 1.7, z: tanks === 0 ? 0 : d / 2 - 1.5, w: 1.1, d: 1.1, count: 1 });
  return { w, d, units };
}

/**
 * L'accueil, la distribution et le stock d'un côté du portail ; les soins et
 * l'eau de l'autre ; à part, ce qui prend de la place : enfants, véhicules.
 */
export function commonBlocks(c: ShelterConfig, sizing: SiteSizing): { near: ServiceBlock[]; far: ServiceBlock[]; children: ServiceBlock | null; parking: ServiceBlock | null } {
  const vehicles = Math.min(DRAW_LIMITS.vehicles, Math.max(0, Math.round(c.vehicles ?? 0)));
  const children = c.children > 0 || c.needItems.includes("enfance");
  return {
    near: [single("reception"), single("kitchen"), single("store", PALLETS[c.supplies])],
    far: [single("medical"), waterBlock(sizing)],
    children: children ? single("children") : null,
    parking: vehicles > 0 ? { w: parkingLength(vehicles), d: 7.5, units: [{ kind: "parking", x: 0, z: 0, w: parkingLength(vehicles), d: 7.5, count: vehicles }] } : null,
  };
}

export const rowLength = (blocks: readonly ServiceBlock[], gap: number) => blocks.reduce((s, b) => s + b.w + gap, 0);

/**
 * Pose des blocs en file sur une ligne est-ouest, de `x` vers `dir`. `rot`
 * tourne chaque bloc sur lui-même (0 : façade au sud, PI : façade au nord).
 */
export function placeRow(blocks: readonly ServiceBlock[], x: number, z: number, dir: 1 | -1, gap: number, rot: 0 | typeof Math.PI): ServiceUnit[] {
  const out: ServiceUnit[] = [];
  const flip = rot === 0 ? 1 : -1;
  let at = x;
  for (const b of blocks) {
    const cx = at + (dir * b.w) / 2;
    for (const u of b.units) out.push({ ...u, rot, x: cx + flip * u.x, z: z + flip * u.z });
    at += dir * (b.w + gap);
  }
  return out;
}

/** Un bloc de `n` cabines : sa longueur suit ses portes. */
export const toiletBlockLength = (n: number) => n * 1.25 + 0.5;
export const TOILET_DEPTH = 2.6;

/** Marque, bloc après bloc, les cabines que demandent les hébergés du moment. */
export function markToiletsNow(units: ServiceUnit[], now: number): void {
  let rest = now;
  for (const u of units) {
    if (u.kind !== "toilets") continue;
    u.now = Math.min(u.count, rest);
    rest -= u.now;
  }
}
