// ============================================================================
// lib/map/markers.ts — ce que chaque objet de la carte devient en repère
//
// Le dessin est dans `pins.ts` ; ici, on dit pour chaque chose sa forme, sa
// couleur, son signe, son nom, et sa place quand la carte est chargée
// (`PIN_RANK`, lu par `declutter.ts`). Les noms complets, lus par les lecteurs
// d'écran, suivent la langue de l'écran.
// ============================================================================

import type { Shelter } from "@/lib/data/modules";
import type { AircraftRole, FieldHospital, Hospital, HospitalKind, Incident, MorgueSite, TrackingStatus, Unit } from "@/lib/types";
import { corpsOf } from "@/lib/corps";
import type { DamageAssessment } from "@/lib/damage";
import { occupancyLevel } from "@/lib/entites";
import { dispoLabel, sevBadge, stBadge } from "@/lib/helpers";
import { hospitalTypeLabel, kindLong, type KindWording } from "@/lib/hospitals";
import { FAMILY_PICTOGRAM, hazardSvgString } from "@/lib/hazard/pictograms";
import type { CarteDict } from "@/lib/i18n/areas/carte.fr";
import { tpl } from "@/lib/i18n/format";
import type { Dict } from "@/lib/i18n/translations";
import { AIRCRAFT_ROLE_COLOR, MAP_STATE, SKETCH_COLOR, TRACING_COLOR } from "@/lib/map/palette";
import { DAMAGE_ICONS } from "@/lib/icons";
import { GLYPH, PIN_COLOR, SKETCH_GLYPH, pinHTML, strokeGlyph, typeGlyph, type PinShape, type PinSpec } from "@/lib/map/pins";
import type { SketchView } from "@/lib/sketches";
import type { TracingView } from "@/lib/tracings";
import { sideOfShelter, sideOfUnit, type Side } from "@/lib/sides";
import type { MoyensDict } from "@/lib/i18n/areas/moyens.fr";

/** La forme dit le côté : carré arrondi pour un moyen militaire, rond pour un moyen civil. */
export const shapeOf = (side: Side): PinShape => (side === "military" ? "square" : "round");

/**
 * Qui garde sa place quand la carte est pleine : les opérations d'abord, puis
 * ce qui s'y trouve ou y va, puis ce qui attend. Le reste devient un point.
 */
export const PIN_RANK = { incident: 900, post: 700, convoy: 650, track: 640, roadblock: 630, onSite: 620, unit: 600, field: 560, hospMil: 550, shelter: 500, morgue: 450, hospUniv: 420, hospReg: 400, damage: 380, hosp: 300, sketch: 250, closed: 200, zone: 150 } as const;

// ---------------------------------------------------------------------------
// Opérations
// ---------------------------------------------------------------------------

/**
 * Chiffre de gravité d'un incident : 3 critique, 2 modérée, 1 faible. Le repère
 * le porte en toutes lettres : la gravité se lit sans la couleur du symbole.
 */
export function sevDigit(sev: Incident["sev"]): 1 | 2 | 3 {
  return sev === "high" ? 3 : sev === "medium" ? 2 : 1;
}

export function severityColor(sev: Incident["sev"], closed = false): string {
  return closed ? PIN_COLOR.closed : sev === "high" ? PIN_COLOR.critical : sev === "medium" ? PIN_COLOR.moderate : PIN_COLOR.low;
}

/**
 * Une opération : la goutte, pointe sur le lieu. Son signe dit de quoi il
 * s'agit ; un incident NRBC porte le pictogramme réglementaire, parce que c'est
 * la NATURE du danger qui décide des distances et de la tenue.
 */
export function incidentPin(i: Pick<Incident, "sev" | "st" | "type" | "nrbc" | "titre" | "id">, icon: string | undefined, selected = false): PinSpec {
  const closed = i.st === "closed";
  const hazard = i.nrbc ? FAMILY_PICTOGRAM[i.nrbc.family] : undefined;
  return {
    shape: "drop",
    color: severityColor(i.sev, closed),
    glyph: hazard ? `<circle cx="12" cy="12" r="14" fill="#fff"/><g transform="translate(-1.5 -1.5)">${hazardSvgString(hazard, 27)}</g>` : typeGlyph(i.type, icon),
    size: closed ? 26 : 34,
    label: i.titre || i.id,
    ...(closed ? { done: true } : { badge: { text: String(sevDigit(i.sev)), color: "#111827", sev: true }, live: true }),
    selected,
  };
}

// ---------------------------------------------------------------------------
// Moyens
// ---------------------------------------------------------------------------

export function unitPin(u: Pick<Unit, "id" | "nom" | "corps">, selected = false): PinSpec {
  const side = sideOfUnit(u);
  const corps = corpsOf(u);
  return { shape: shapeOf(side), color: side === "military" ? PIN_COLOR.military : PIN_COLOR.civil, glyph: corps === "none" ? GLYPH.unit : GLYPH[corps], size: 28, label: u.nom || u.id, selected };
}

/** Un établissement de santé : H pour l'hôpital, la tente pour l'hôpital de campagne ; plus il est important, plus il est grand. */
export function healthPin(kind: HospitalKind, label?: string, selected = false): PinSpec {
  const size = kind === "mil" || kind === "civ_univ" ? 28 : kind === "civ" ? 22 : 25;
  return { shape: kind.startsWith("mil") ? "square" : "round", color: PIN_COLOR.health, glyph: kind.endsWith("field") ? GLYPH.field : GLYPH.hospital, size, ...(label ? { label } : {}), selected };
}

const SATURATION = { ok: null, tendu: PIN_COLOR.tight, critique: PIN_COLOR.full } as const;

/** Un abri : sa pastille dit son remplissage dès qu'il est sous tension. */
export function shelterPin(s: Pick<Shelter, "nom" | "capacity" | "occupants" | "side">, selected = false): PinSpec {
  const pct = s.capacity > 0 ? (100 * Math.max(0, s.occupants)) / s.capacity : s.occupants > 0 ? 100 : 0;
  const color = SATURATION[occupancyLevel(pct)];
  return { shape: shapeOf(sideOfShelter(s)), color: PIN_COLOR.shelter, glyph: GLYPH.shelter, size: 26, label: s.nom, ...(color ? { badge: { text: `${Math.round(pct)}%`, color } } : {}), selected };
}

export function morguePin(m: Pick<MorgueSite, "nom" | "statut">, side: Side, selected = false): PinSpec {
  return { shape: shapeOf(side), color: PIN_COLOR.morgue, glyph: GLYPH.morgue, size: 24, label: m.nom, ...(m.statut === "full" ? { badge: { text: "!", color: PIN_COLOR.full } } : {}), selected };
}

const DAMAGE_STATE = { ok: PIN_COLOR.ok, restricted: PIN_COLOR.tight, no: PIN_COLOR.full } as const;

/**
 * Un bâtiment ou un ouvrage touché : ce n'est pas un moyen, il n'en a ni la
 * forme ni l'aplat. Sa pastille dit l'état sans la couleur : une croix quand il
 * est hors d'usage, un point d'exclamation quand on n'y va qu'avec précaution.
 */
export function damagePin(d: Pick<DamageAssessment, "kind" | "habitability" | "building">, selected = false): PinSpec {
  const color = DAMAGE_STATE[d.habitability];
  return { shape: "spot", color, glyph: strokeGlyph(DAMAGE_ICONS[d.kind]), size: 24, label: d.building, ...(d.habitability === "ok" ? {} : { badge: { text: d.habitability === "no" ? "×" : "!", color } }), selected };
}

/** Poste d'opération : une plaque de la couleur de sa nature, qui porte son code. */
export function postPin(code: string, color: string, caption?: string, selected = false): PinSpec {
  return { shape: "tag", color, glyph: code, size: 22, ...(caption ? { label: caption } : {}), selected };
}

/**
 * Un convoi en route, à sa position du moment ; en retard, sa pastille le dit.
 * Une position seulement estimée est dessinée en contour : elle n'engage pas.
 */
export function convoyPin(v: { id: string; label?: string; delayMin: number; position: { source: string } | null }, selected = false): PinSpec {
  const late = v.delayMin > 0;
  return { shape: "round", color: late ? PIN_COLOR.late : PIN_COLOR.convoy, glyph: GLYPH.convoy, size: 26, label: v.label || v.id, hollow: v.position?.source === "estimate", ...(late ? { badge: { text: "!", color: PIN_COLOR.late } } : {}), selected };
}

/**
 * Moyen suivi au sol (boîtier ou téléphone) : une flèche au dernier cap, sur
 * un disque blanc ; estompée quand sa position est ancienne.
 */
export function trackPin(v: { label: string; civil: boolean; old: boolean; headingDeg: number }, selected = false): PinSpec {
  return { shape: "puck", color: v.old ? MAP_STATE.neutral : v.civil ? PIN_COLOR.civil : PIN_COLOR.military, glyph: GLYPH.heading, size: 24, label: v.label, heading: v.headingDeg, faded: v.old, selected };
}

const AIRCRAFT_GLYPH = {
  plane: '<path fill="currentColor" d="M12 1.8c.9 0 1.5.9 1.5 2.2v4.6l8 4.9v2.1l-8-2.5v4.7l2.4 1.9v1.7L12 20.3l-3.9 1.1v-1.7l2.4-1.9v-4.7l-8 2.5v-2.1l8-4.9V4c0-1.3.6-2.2 1.5-2.2z"/>',
  helicopter: '<path fill="currentColor" d="M12 6.3c1.9 0 3.1 1.6 3.1 4 0 2.2-.8 3.9-2 4.7v4.6h2.6v1.7H8.3v-1.7h2.6V15c-1.2-.8-2-2.5-2-4.7 0-2.4 1.2-4 3.1-4z"/><path d="M4 4l16 13 M20 4L4 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
} as const;

/**
 * Aéronef suivi, orienté à son cap réel : savoir s'il va au front ou en revient
 * vaut autant que sa position. Au sol ou sans nouvelles, il s'estompe ; sans
 * signal, il n'est plus qu'un contour, et l'on n'invente pas de cap.
 */
export function aircraftPin(label: string, role: AircraftRole, status: TrackingStatus, heading: number | null, selected = false, stale = false): PinSpec {
  const lost = status === "no_signal";
  return { shape: "round", color: AIRCRAFT_ROLE_COLOR[role], glyph: role === "helicopter" ? AIRCRAFT_GLYPH.helicopter : AIRCRAFT_GLYPH.plane, size: 26, label, heading: lost ? 0 : (heading ?? 0), hollow: lost, faded: status === "ground" || stale, selected };
}

export function acftMarkerHTML(label: string, role: AircraftRole, status: TrackingStatus, heading: number | null, sel: boolean, stale = false): string {
  return pinHTML(aircraftPin(label, role, status, heading, sel, stale));
}

// --- Noms des repères, lus par les lecteurs d'écran --------------------------
// Chaque repère porte un nom : ce qu'il est, comment il s'appelle, dans quel
// état il est. Les libellés viennent des dictionnaires reçus : le nom suit la
// langue de l'écran.

/** Les dictionnaires dont les noms de repères ont besoin. */
export interface MarkerWording {
  t: Dict;
  c: CarteDict;
  sante: KindWording;
  moyens: Pick<MoyensDict, "side">;
}

export function incidentMarkerName(i: Incident, w: MarkerWording): string {
  return tpl(w.c.mk_incident, { nom: i.titre || i.id, sev: sevBadge(i.sev, w.t).label, etat: stBadge(i.st, w.t).label });
}

export function unitMarkerName(u: Unit, w: MarkerWording): string {
  return tpl(w.c.mk_unit, { nom: u.nom || u.id, side: w.moyens.side[sideOfUnit(u)].toLocaleLowerCase(), etat: dispoLabel(u.dispo, w.t) });
}

export function hospMarkerName(h: Hospital, w: MarkerWording): string {
  return tpl(w.c.mk_health, { nom: h.nom, type: hospitalTypeLabel(h, w.sante) });
}

export function fieldMarkerName(f: FieldHospital, w: MarkerWording): string {
  return tpl(w.c.mk_health, { nom: f.nom, type: kindLong(f.kind, w.sante) });
}

/** Un abri se nomme avec ses places : c'est ce qu'on vient y chercher. */
export function shelterMarkerName(s: Pick<Shelter, "nom" | "capacity" | "occupants">, w: MarkerWording): string {
  return tpl(w.c.mk_health, { nom: s.nom, type: tpl(w.c.lg_shelter_places, { n: Math.max(0, s.capacity - s.occupants), c: s.capacity }) });
}

export function morgueMarkerName(m: Pick<MorgueSite, "nom">, side: Side, w: MarkerWording): string {
  return tpl(w.c.mk_health, { nom: m.nom, type: w.moyens.side[side].toLocaleLowerCase() });
}

/** Un poste se nomme par son code (PCO, ABRI…) et, s'il en a un, son libellé. */
export function postMarkerName(code: string, caption: string | undefined, w: MarkerWording): string {
  return tpl(w.c.mk_post, { nom: caption ? `${code} ${caption}` : code });
}

/** Un convoi en route se nomme par son libellé (ou son numéro). */
export function vehMarkerName(v: { id: string; label: string }, w: MarkerWording): string {
  return tpl(w.c.mk_vehicle, { nom: v.label || v.id });
}

export function acftMarkerName(label: string, status: TrackingStatus, w: MarkerWording): string {
  const etat = status === "airborne" ? w.c.acft_airborne : status === "ground" ? w.c.acft_ground : w.t.acft_no_signal;
  return tpl(w.c.mk_aircraft, { nom: label, etat });
}

const FIELD_LL_FALLBACK: Record<string, [number, number]> = {
  "HMC Amizmiz": [-8.25, 31.22],
  "HMC Talat N'Yaaqoub": [-8.26, 30.98],
  "HMC Taroudant": [-8.88, 30.47],
  "HCC Asni": [-7.98, 31.25],
  "HCC Ouirgane": [-8.09, 31.17],
};

export function fieldLL(f: FieldHospital): [number, number] {
  return f.ll ?? FIELD_LL_FALLBACK[f.nom] ?? [-8.3, 31.1];
}

// ---------------------------------------------------------------------------
// Tracés de la conduite
// ---------------------------------------------------------------------------

type TracingLook = Pick<TracingView, "kind" | "rule" | "state" | "name">;

export const tracingColor = (t: Pick<TracingView, "rule" | "state">): string => (t.state === "lifted" ? MAP_STATE.neutral : TRACING_COLOR[t.rule]);

/** Sur la carte : le panneau d'un barrage, en contour tant qu'il n'est que prévu ; d'une zone ou d'un itinéraire, le nom. */
export function tracingPin(t: TracingLook, selected = false): PinSpec {
  if (t.kind !== "roadblock") return { shape: "name", color: tracingColor(t), glyph: "", size: 16, label: t.name, selected };
  return { ...tracingIcon(t), label: t.name, selected };
}

/** Dans une liste ou en tête d'une fiche : la consigne en couleur, le genre en pictogramme. */
export function tracingIcon(t: Omit<TracingLook, "name">): PinSpec {
  const glyph = t.kind === "perimeter" ? GLYPH.zone : t.kind === "route" ? GLYPH.route : t.rule === "rescue" ? GLYPH.rescueRoad : GLYPH.closedRoad;
  return { shape: "round", color: tracingColor(t), glyph, size: 28, hollow: t.state === "planned" };
}

// ---------------------------------------------------------------------------
// Croquis
// ---------------------------------------------------------------------------

type SketchLook = Pick<SketchView, "kind" | "color" | "label">;

/** Sur la carte : un point est une épingle à drapeau, un texte s'écrit, le reste porte son nom. */
export function sketchPin(s: SketchLook, selected = false): PinSpec {
  if (s.kind === "point") return { ...sketchIcon(s), size: 26, selected, ...(s.label ? { label: s.label } : {}) };
  return { shape: "name", color: SKETCH_COLOR[s.color], glyph: "", size: 16, label: s.label, selected, written: s.kind === "text" };
}

/** Dans une liste ou en tête d'une fiche. */
export const sketchIcon = (s: Pick<SketchView, "kind" | "color">): PinSpec => ({ shape: "round", color: SKETCH_COLOR[s.color], glyph: SKETCH_GLYPH[s.kind], size: 24 });
