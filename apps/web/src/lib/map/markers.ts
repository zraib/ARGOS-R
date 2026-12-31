// Constructeurs de marqueurs HTML pour la carte opérationnelle — répliquent
// les glyphes stylés du prototype pour que la carte soit identique à l'export.

import type {
  AircraftRole,
  FieldHospital,
  Hospital,
  HospitalKind,
  Incident,
  TrackingStatus,
  Unit,
} from "@/lib/types";
import { dispoLabel, incidentFill, sevBadge, stBadge } from "@/lib/helpers";
import { hospKind, hospitalTypeLabel, kindDef, kindLong, type KindWording } from "@/lib/hospitals";
import { FAMILY_PICTOGRAM, hazardSvgString } from "@/lib/hazard/pictograms";
import type { CarteDict } from "@/lib/i18n/areas/carte.fr";
import { tpl } from "@/lib/i18n/format";
import type { Dict } from "@/lib/i18n/translations";
import {
  AIRCRAFT_ROLE_COLOR,
  MAP_BRAND,
  MAP_GOLD,
  MAP_GOLD_SOFT,
  MAP_INK,
  MAP_LABEL_STYLE,
  MAP_PAPER,
  MAP_SELECT_RING,
  MAP_STATE,
} from "@/lib/map/palette";
import { sideOfUnit } from "@/lib/sides";
import type { MoyensDict } from "@/lib/i18n/areas/moyens.fr";

/**
 * Anneau de sélection. Il épouse le symbole : rond par défaut, mais un carré
 * (unité) ou un losange (convoi) gardent leurs angles — c'est leur forme qui
 * dit ce qu'ils sont.
 */
export function selRing(sel: boolean, round = true): string {
  if (!sel) return "";
  return round ? `${MAP_SELECT_RING}border-radius:9999px;` : MAP_SELECT_RING;
}

/** L'étiquette sous un symbole : même pastille pour tous les marqueurs. */
function labelHTML(text: string, extra = ""): string {
  return `<span style="${MAP_LABEL_STYLE}${extra}">${text}</span>`;
}

/**
 * Poste d'opération : une étiquette pleine, de la couleur de sa nature, qui
 * porte son code (PCO, PCT, équipe, abri, parc) et, dessous, son libellé
 * ou l'entité qu'il représente.
 */
export function postMarkerHTML(code: string, fill: string, sel: boolean, caption?: string): string {
  return (
    '<div style="display:flex;flex-direction:column;align-items:center;gap:2px;">' +
    `<div style="padding:2px 6px;border-radius:6px;background:${fill};border:2px solid ${MAP_INK};color:${MAP_PAPER};font:800 9px Inter,system-ui,sans-serif;letter-spacing:.04em;text-shadow:0 1px 1px rgba(0,0,0,.55);white-space:nowrap;${selRing(sel, false)}">${esc(code)}</div>` +
    (caption ? labelHTML(esc(caption), "max-width:140px;overflow:hidden;text-overflow:ellipsis;") : "") +
    "</div>"
  );
}

/**
 * Même grammaire que la santé : une forme à angles dit « militaire » (carré
 * doré), un rond dit « civil » (rond clair).
 */
export function unitMarkerHTML(u: Unit, sel: boolean): string {
  const civil = sideOfUnit(u) === "civil";
  const forme = civil ? `background:${MAP_PAPER};border-radius:9999px;` : `background:${MAP_GOLD};`;
  return (
    '<div style="display:flex;flex-direction:column;align-items:center;gap:2px;">' +
    `<div style="width:16px;height:16px;${forme}border:2px solid ${MAP_INK};box-shadow:0 0 0 1px rgba(255,255,255,.28);${selRing(sel, civil)}"></div>` +
    `${labelHTML(esc(u.id))}</div>`
  );
}

// --- Symboles des établissements de santé ---------------------------------
// Grammaire visuelle commune aux six catégories (voir lib/hospitals.ts) :
//   FORME   hexagone = réseau militaire · cercle = réseau civil
//   TRAIT   plein = structure permanente · pointillé = hôpital de campagne
//   COULEUR or = militaire · violet = CHU · bleu = CHR · rouge = CHP / local

/** Croix + croissant (emblèmes humanitaires jumelés), dans la couleur donnée. */
function crossCrescentSVG(color: string, w = 15): string {
  return (
    `<svg width="${w}" height="${Math.round((w * 20) / 26)}" viewBox="0 0 26 20" aria-hidden="true">` +
    `<path fill-rule="evenodd" fill="${color}" d="M8,10 m-8,0 a8,8 0 1,0 16,0 a8,8 0 1,0 -16,0 M10.8,10 m-5.8,0 a5.8,5.8 0 1,0 11.6,0 a5.8,5.8 0 1,0 -11.6,0"/>` +
    `<path fill="${color}" d="M19 5.5h4v3h3v4h-3v3h-4v-3h-3v-4h3z"/></svg>`
  );
}

/** Tente de campagne surmontée d'une croix — structure déployée. */
function tentSVG(color: string, w = 15): string {
  return (
    `<svg width="${w}" height="${w}" viewBox="0 0 20 20" aria-hidden="true">` +
    `<path fill="${color}" d="M10 3.2 2.4 15.6h4.9L10 10.4l2.7 5.2h4.9z"/>` +
    `<path fill="${MAP_PAPER}" d="M9.2 11.2h1.6v1.5h1.5v1.6h-1.5v1.5H9.2v-1.5H7.7v-1.6h1.5z"/></svg>`
  );
}

/** Enveloppe hexagonale (réseau militaire) : clip-path CSS, pas d'image. */
const HEX_CLIP = "polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)";

/**
 * Marqueur d'un établissement de santé, différencié par catégorie.
 * Le libellé `title` porte le nom et l'échelon (info-bulle native).
 */
export function healthMarkerHTML(kind: HospitalKind, title: string, sel: boolean): string {
  const d = kindDef(kind);
  const mil = d.reseau === "militaire";
  const dash = d.campagne ? "dashed" : "solid";
  const glyph = d.campagne ? tentSVG(mil ? MAP_GOLD_SOFT : MAP_STATE.danger, 15) : crossCrescentSVG(mil ? MAP_GOLD_SOFT : d.color, 15);
  const bg = mil ? MAP_BRAND : MAP_PAPER;
  const size = mil ? 24 : 22;
  // Militaire : hexagone vert armée cerclé d'or. Un hexagone ne peut pas
  // porter de bordure en CSS avec clip-path → on superpose deux hexagones
  // (l'extérieur fait office de liseré).
  if (mil) {
    return (
      // L'anneau de sélection est porté par une enveloppe : `clip-path` rogne
      // toute ombre posée sur l'hexagone lui-même.
      `<div title="${esc(title)}" style="width:${size}px;height:${size}px;${selRing(sel)}">` +
      `<div style="width:${size}px;height:${size}px;clip-path:${HEX_CLIP};background:${d.color};display:flex;align-items:center;justify-content:center;">` +
      `<div style="width:${size - 5}px;height:${size - 5}px;clip-path:${HEX_CLIP};background:${bg};display:flex;align-items:center;justify-content:center;` +
      `${d.campagne ? `outline:1.5px ${dash} ${d.color};outline-offset:-2px;` : ""}">${glyph}</div></div></div>`
    );
  }
  // Civil : pastille blanche cerclée selon l'échelon (violet CHU, bleu CHR,
  // rouge CHP/local) ; bordure pointillée pour les structures de campagne.
  return (
    `<div title="${esc(title)}" style="width:${size}px;height:${size}px;background:${bg};border-radius:9999px;border:2.5px ${dash} ${d.color};` +
    `box-sizing:border-box;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,.55);${selRing(sel)}">${glyph}</div>`
  );
}

/** Échappe les guillemets/chevrons d'un attribut HTML construit à la main. */
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function hospMarkerHTML(h: Hospital, sel: boolean, w: MarkerWording): string {
  return healthMarkerHTML(hospKind(h), hospMarkerName(h, w), sel);
}

export function fieldMarkerHTML(f: FieldHospital, sel: boolean, w: MarkerWording): string {
  return healthMarkerHTML(f.kind, fieldMarkerName(f, w), sel);
}

/**
 * Chiffre de gravité d'un incident : 3 critique, 2 modérée, 1 faible. Le repère
 * le porte en toutes lettres : la gravité se lit sans la couleur du symbole.
 */
export function sevDigit(sev: Incident["sev"]): 1 | 2 | 3 {
  return sev === "high" ? 3 : sev === "medium" ? 2 : 1;
}

/** Coche d'un incident clôturé, tracée dans une boîte de 10 unités de côté. */
const CHECK_PATH = "M2 5.4l2 2 4-4.6";

export function incMarkerHTML(i: Incident, sel: boolean): string {
  const closed = i.st === "closed";
  const fill = incidentFill(i.sev, closed);
  const ping = !closed
    ? `<div style="position:absolute;inset:-4px;border-radius:9999px;background:${fill};opacity:.5;animation:cgc-ping 1.8s ease-out infinite;"></div>`
    : "";

  // --- INCIDENT NRBC : le pictogramme réglementaire, pas le triangle générique
  //
  // Tous les incidents portaient le même triangle « ! » : sur la carte, une
  // fuite de chlore ne se distinguait pas d'une crue. Or c'est la NATURE du
  // danger qui décide des distances d'isolement, de la tenue de protection et
  // du sens d'approche — l'information la plus coûteuse à ne pas voir.
  //
  // L'anneau reste teinté par la GRAVITÉ : le symbole dit de quoi il s'agit,
  // l'anneau dit à quel point c'est grave. Une pastille en coin porte le
  // chiffre de gravité (ou la coche d'un incident clôturé) : la gravité ne
  // repose pas sur la seule couleur.
  const kind = i.nrbc ? FAMILY_PICTOGRAM[i.nrbc.family] : undefined;
  if (kind) {
    const glyph = hazardSvgString(kind, 22);
    const mark = closed
      ? `<svg width="9" height="9" viewBox="0 0 10 10" style="display:block;margin:2px;"><path d="${CHECK_PATH}" fill="none" stroke="${MAP_PAPER}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"></path></svg>`
      : String(sevDigit(i.sev));
    return (
      `<div style="position:relative;width:30px;height:30px;${selRing(sel)}">${ping}` +
      `<div style="position:relative;width:30px;height:30px;border-radius:9999px;background:${fill};` +
      `border:2px solid ${MAP_INK};box-sizing:border-box;display:flex;align-items:center;justify-content:center;` +
      `box-shadow:0 1px 4px rgba(0,0,0,.6);">${glyph}</div>` +
      `<span data-sev style="position:absolute;top:-5px;right:-5px;width:13px;height:13px;border-radius:9999px;background:${MAP_INK};color:${MAP_PAPER};` +
      `font:800 9px/13px Inter,system-ui,sans-serif;text-align:center;box-shadow:0 0 0 1px rgba(255,255,255,.7);">${mark}</span></div>`
    );
  }

  // Triangle d'incident : le chiffre de gravité en son centre, la coche quand
  // l'incident est clôturé. La teinte redouble le chiffre, elle ne le remplace pas.
  const mark = closed
    ? `<path data-sev transform="translate(6 9.4)" d="${CHECK_PATH}" fill="none" stroke="${MAP_INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path>`
    : `<text data-sev x="11" y="16.6" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="10.5" font-weight="900" fill="${MAP_INK}">${sevDigit(i.sev)}</text>`;
  return (
    `<div style="position:relative;width:22px;height:20px;${selRing(sel)}">${ping}` +
    `<svg width="22" height="20" viewBox="0 0 22 20" style="position:relative;overflow:visible;filter:drop-shadow(0 0 1px rgba(255,255,255,.55));"><path d="M11,1 L21,19 L1,19 Z" fill="${fill}" stroke="${MAP_INK}" stroke-width="1.5" stroke-linejoin="round"></path>` +
    `${mark}</svg></div>`
  );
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

/**
 * Un convoi en route, à sa position du moment : losange bleu, ambre s'il est en
 * retard sur l'arrivée prévue. Une position seulement estimée (ni boîtier ni
 * point de situation récent) est dessinée en contour : elle n'engage pas.
 */
export function vehMarkerHTML(v: { id: string; delayMin: number; position: { source: string } | null }, sel: boolean): string {
  const color = v.delayMin > 0 ? MAP_STATE.warn : MAP_STATE.info;
  const estimee = v.position?.source === "estimate";
  const fill = estimee ? "transparent" : color;
  const border = estimee ? color : MAP_INK;
  return (
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px;">' +
    `<div style="width:14px;height:14px;background:${fill};border:2px solid ${border};box-shadow:0 0 0 1px rgba(255,255,255,.28);transform:rotate(45deg);${selRing(sel, false)}"></div>` +
    `${labelHTML(esc(v.id), "margin-top:2px;")}</div>`
  );
}

/**
 * Moyen suivi au sol (boîtier ou téléphone) : une flèche posée au dernier cap,
 * dorée si le moyen est militaire, claire s'il est civil, grise quand sa
 * position est ancienne. L'étiquette reste droite.
 */
export function trackMarkerHTML(v: { label: string; civil: boolean; old: boolean; headingDeg: number }, sel: boolean): string {
  const fill = v.old ? MAP_STATE.neutral : v.civil ? MAP_PAPER : MAP_GOLD;
  return (
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px;">' +
    `<div style="width:20px;height:20px;transform:rotate(${Math.round(v.headingDeg) % 360}deg);filter:drop-shadow(0 0 1px rgba(255,255,255,.6));${selRing(sel)}">` +
    `<svg width="20" height="20" viewBox="0 0 24 24" style="display:block"><path d="M12 2.5l7.6 18.6L12 17l-7.6 4.1z" fill="${fill}" stroke="${MAP_INK}" stroke-width="1.8" stroke-linejoin="round"/></svg></div>` +
    `${labelHTML(esc(v.label), "max-width:110px;overflow:hidden;text-overflow:ellipsis;")}</div>`
  );
}

/**
 * Marqueur d'aéronef suivi : silhouette orientée au cap réel.
 *
 * Le cap porte une information opérationnelle — savoir qu'un bombardier fait
 * route vers le front ou en revient vaut autant que sa position. La silhouette
 * pivote donc, mais l'étiquette reste horizontale pour rester lisible.
 *
 * Trois états : en vol (plein), au sol (atténué), sans signal (contour seul).
 */
export function acftMarkerHTML(
  label: string,
  role: AircraftRole,
  status: TrackingStatus,
  heading: number | null,
  sel: boolean,
  /** Dernier contact réel trop ancien : la position affichée n'engage plus. */
  stale = false,
): string {
  const fill = status === "no_signal" ? "none" : AIRCRAFT_ROLE_COLOR[role];
  const stroke = AIRCRAFT_ROLE_COLOR[role];
  // Contact périmé : la silhouette s'estompe. Un appareil dont on n'a plus de
  // nouvelles depuis une minute ne doit pas s'afficher aussi franchement qu'un
  // appareil suivi en continu.
  const opacity = status === "ground" ? "0.55" : stale ? "0.4" : "1";
  // Sans écho, on n'invente pas de cap : la silhouette reste au nord.
  const rot = status === "no_signal" ? 0 : Math.round(heading ?? 0);
  // Un appareil sans signal est signalé explicitement plutôt que masqué :
  // l'absence d'écho est elle-même une information pour le commandement.
  const glyph =
    role === "helicopter"
      ? '<path d="M12,3 L12,21 M4,6 L20,6 M8,21 L16,21" stroke-width="2.2" stroke-linecap="round" fill="none"/>'
      : '<path d="M12,2 L14,10 L22,14 L22,16 L14,14 L13.5,20 L16,22 L16,23 L12,22 L8,23 L8,22 L10.5,20 L10,14 L2,16 L2,14 L10,10 Z"/>';

  return (
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px;">' +
    // Le cerne d'encre détache la silhouette d'un fond clair comme de l'imagerie.
    `<div style="width:24px;height:24px;opacity:${opacity};transform:rotate(${rot}deg);filter:drop-shadow(0 0 1.5px ${MAP_INK}) drop-shadow(0 0 1px ${MAP_INK});${selRing(sel)}">` +
    `<svg width="24" height="24" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="1.4">${glyph}</svg></div>` +
    `${labelHTML(escapeHtml(label))}</div>`
  );
}

/** Le libellé vient d'une saisie opérateur : il est inséré dans du HTML. */
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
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
