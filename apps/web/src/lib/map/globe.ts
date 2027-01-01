// ============================================================================
// lib/map/globe.ts — le globe : projection, atmosphère, fond d'espace et
// cadrages de caméra.
//
// La carte n'est plus une feuille à plat : c'est la Terre, vue de l'espace à
// l'accueil, qui se rapproche jusqu'au Maroc. MapLibre la dessine en
// projection « globe » (perspective verticale qui se fond dans le Mercator
// au-delà du zoom 12, là où la courbure ne se voit plus) ; tout ce qui
// décide de son apparence et des cadrages vit ici, en valeurs et en fonctions
// PURES — testables sans moteur de carte.
//
// Le réalisme vient de l'imagerie et de l'atmosphère, de rien d'autre : pas
// d'étoiles, pas de halo ajouté. L'atmosphère est le seul liseré lumineux, et
// elle s'éteint en descendant vers le pays, où elle ne ferait que voiler
// l'image.
// ============================================================================

import type { LightSpecification, ProjectionSpecification, SkySpecification } from "maplibre-gl";

export type LngLat = [number, number];

/**
 * Projection de la carte opérationnelle et du globe d'accueil : le globe vu de
 * loin, le plan dès qu'on travaille sur une région. Sur la sphère, la position
 * d'un trait se calcule avec des sinus que certaines cartes graphiques arrondissent :
 * à l'échelle d'une opération, une zone tombait à 400 m des points posés. La
 * courbure, à ce zoom, ne se voit plus ; le passage se fait sans saut.
 */
export const GLOBE_PROJECTION: ProjectionSpecification = { type: ["interpolate", ["linear"], ["zoom"], 7.5, "vertical-perspective", 8.5, "mercator"] };

/**
 * Le vide autour du globe : une encre profonde et NEUTRE. Pas le noir pur —
 * le globe s'y découperait comme sur un écran éteint — et pas le bleu-violet
 * d'un fond d'écran spatial : rien ne doit concurrencer l'imagerie.
 */
export const GLOBE_SPACE = "#0B0D10";

/**
 * Le sol du globe tant que l'imagerie n'est pas arrivée (ou quand le mode
 * souverain n'a pas de fond) : une sphère sombre et pleine plutôt que des
 * trous ouverts sur l'espace, un peu plus claire que le vide pour que le
 * disque reste lisible.
 */
export const GLOBE_GROUND = "#121A22";

/**
 * Opacité de l'atmosphère selon le zoom, en paliers [zoom, opacité] : pleine
 * tant qu'on voit la planète entière, puis elle s'efface et a disparu au
 * zoom 7 — à l'échelle du pays elle ne ferait que délaver l'image.
 */
export const ATMOSPHERE_STOPS: readonly (readonly [number, number])[] = [
  [0, 1],
  [4, 1],
  [7, 0],
];

/** L'opacité de l'atmosphère à un zoom donné (la même interpolation que le style). */
export function atmosphereBlend(zoom: number, stops: readonly (readonly [number, number])[] = ATMOSPHERE_STOPS): number {
  if (stops.length === 0) return 0;
  if (zoom <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [z1, v1] = stops[i];
    if (zoom <= z1) {
      const [z0, v0] = stops[i - 1];
      return v0 + ((v1 - v0) * (zoom - z0)) / (z1 - z0);
    }
  }
  return stops[stops.length - 1][1];
}

/**
 * Ciel et atmosphère. Seule l'atmosphère se voit sur le globe ; le ciel et
 * la brume ne paraissent qu'en vue inclinée une fois le globe passé à plat
 * (zoom > 12), et la caméra n'y lève jamais assez la tête pour atteindre
 * l'horizon. On les accorde pourtant au vide : si un jour l'horizon entre
 * dans le champ, il prolonge l'espace au lieu d'ouvrir un ciel bleu clair.
 */
export const GLOBE_SKY: SkySpecification = {
  "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], ...ATMOSPHERE_STOPS.flat()],
  "sky-color": GLOBE_SPACE,
  "horizon-color": GLOBE_SPACE,
  "fog-color": GLOBE_SPACE,
  "sky-horizon-blend": 0,
  "horizon-fog-blend": 0,
  "fog-ground-blend": 1,
};

/**
 * La lumière qui éclaire l'atmosphère (et les volumes extrudés) : celle du
 * moteur par défaut, écrite ici pour ne pas changer en silence avec lui.
 * Attachée à l'écran, elle vient du haut à gauche, du côté de l'observateur :
 * le liseré d'atmosphère s'allume sur le bord haut-gauche du disque — le côté
 * d'où vient aussi la lumière de l'ombrage du relief — sans voiler l'image
 * d'un terminateur jour / nuit qui ne dirait rien d'exact.
 */
export const GLOBE_LIGHT: LightSpecification = { anchor: "viewport", position: [1.15, 210, 30] };

// --- cadrages ----------------------------------------------------------------

export interface CameraView {
  center: LngLat;
  zoom: number;
  pitch: number;
  bearing: number;
}

/**
 * Cadrage NATIONAL : celui d'ouverture de la carte opérationnelle, et celui
 * où ramènent le bouton « recentrer » et la fermeture de la fenêtre des
 * sections. Sur le globe, MapLibre garde à zoom égal l'échelle du Mercator au
 * centre de la vue : 6,3 couvre le même pays qu'avant.
 */
export const NATIONAL_VIEW: CameraView = { center: [-7.6, 31.9], zoom: 6.3, pitch: 0, bearing: 0 };

/** Inclinaison de la vue « 3D » (relief) : celle que posent la bascule, le recentrage et la descente sur le pays. */
export const RELIEF_PITCH = 60;

/**
 * La caméra est-elle (encore) sur ce cadrage ? Centre, zoom, cap et
 * inclinaison — la marge n'en fait pas partie : la changer ne déplace pas le
 * centre visé. Un redimensionnement de la carte ne touche à rien de tout
 * cela ; un geste de l'opérateur ou un vol, si.
 */
export function sameCamera(a: CameraView, b: CameraView): boolean {
  const lng = Math.abs(((a.center[0] - b.center[0] + 540) % 360) - 180);
  return (
    lng < 1e-6 &&
    Math.abs(a.center[1] - b.center[1]) < 1e-6 &&
    Math.abs(a.zoom - b.zoom) < 1e-4 &&
    Math.abs(a.pitch - b.pitch) < 1e-3 &&
    Math.abs(a.bearing - b.bearing) < 1e-3
  );
}

/**
 * Cadrage de l'ESPACE : la Terre vue de haut et de biais, le Maroc au centre
 * de la partie libre. Le centre est un peu au sud-ouest du cadrage national
 * pour que les Provinces du Sud et la côte atlantique tiennent ensemble dans
 * le regard ; l'inclinaison montre une planète, pas une carte posée à plat.
 * Le zoom inscrit ici n'est qu'un repli : le vrai se calcule sur la taille de
 * l'écran (`spaceZoom`), pour que le globe remplisse la partie que la fenêtre
 * des sections laisse libre.
 */
export const SPACE_VIEW: CameraView = { center: [-6.5, 30.5], zoom: 2, pitch: 35, bearing: 0 };

/**
 * Diamètre apparent du globe, en part du côté le plus court de la zone libre.
 * Au-delà de 1, la planète déborde : on la voit de près, le Maroc assez grand
 * pour se lire, le bord du disque coupé par l'écran plutôt qu'une bille au
 * milieu du vide.
 */
export const SPACE_FILL = 1.35;

/** Bornes du zoom de l'espace : un écran minuscule ou immense ne doit pas perdre la planète. */
const SPACE_ZOOM_MIN = 0;
const SPACE_ZOOM_MAX = 3.5;

/**
 * Focale de la caméra MapLibre en hauteurs de canevas : champ vertical de
 * 36,87° (valeur par défaut du moteur), soit une focale d'une fois et demie
 * la hauteur.
 */
const FOCALE = 0.5 / Math.tan((36.86989765 * Math.PI) / 360);

/** Taille du monde en pixels au zoom donné (tuiles de 512 px, convention MapLibre). */
export function worldSize(zoom: number): number {
  return 512 * 2 ** zoom;
}

/**
 * Rayon de la sphère en pixels au zoom donné, pour une vue centrée sur la
 * latitude `lat`. MapLibre grossit la sphère en s'éloignant de l'équateur
 * pour garder au centre de la vue l'échelle du Mercator.
 */
export function globeRadiusPx(zoom: number, lat: number): number {
  return worldSize(zoom) / (2 * Math.PI) / Math.cos((lat * Math.PI) / 180);
}

/**
 * Rayon à l'écran du disque du globe (sa silhouette), pour une caméra
 * inclinée de `pitch` degrés. La caméra est à une focale `f` du point visé,
 * qui est à un rayon `r` du centre de la sphère ; entre les deux segments,
 * l'angle vaut 180° − pitch, d'où d² = f² + r² + 2fr·cos(pitch). La
 * silhouette est approchée par un disque de rayon angulaire asin(r/d), ce
 * qui suffit à dimensionner un cadrage (la vraie est un peu ovale quand la
 * caméra penche).
 */
export function globeDiscRadius(zoom: number, lat: number, height: number, pitch: number = 0): number {
  const f = FOCALE * height;
  const r = globeRadiusPx(zoom, lat);
  const c = Math.cos((pitch * Math.PI) / 180);
  const d2 = f * f + r * r + 2 * f * r * c; // distance² de la caméra au centre de la sphère
  return (f * r) / Math.sqrt(d2 - r * r);
}

/** Marges d'un cadrage, en pixels, côté par côté (ce qu'attend MapLibre en `padding`). */
export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSET: Inset = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Le zoom auquel le globe occupe `SPACE_FILL` de la partie libre de l'écran —
 * le conteneur moins la marge `inset` que recouvre la fenêtre des sections —
 * vu sous l'inclinaison `pitch`. Inverse exacte de `globeDiscRadius` : on
 * cherche le rayon de sphère dont la silhouette vaut la moitié du diamètre
 * voulu.
 */
export function spaceZoom(
  width: number,
  height: number,
  inset: Inset = NO_INSET,
  lat: number = SPACE_VIEW.center[1],
  pitch: number = SPACE_VIEW.pitch,
): number {
  const libreW = width - inset.left - inset.right;
  const libreH = height - inset.top - inset.bottom;
  const cote = Math.min(libreW, libreH);
  if (!(cote > 0) || !(height > 0)) return SPACE_VIEW.zoom;
  const s = (SPACE_FILL * cote) / 2;
  const f = FOCALE * height;
  const c = Math.cos((pitch * Math.PI) / 180);
  // s² (f² + 2frc) = f² r²  →  r = (s²c + s √(s²c² + f²)) / f
  const rayon = (s * s * c + s * Math.sqrt(s * s * c * c + f * f)) / f;
  const monde = rayon * 2 * Math.PI * Math.cos((lat * Math.PI) / 180);
  const z = Math.log2(monde / 512);
  return Math.min(SPACE_ZOOM_MAX, Math.max(SPACE_ZOOM_MIN, z));
}

/** Le cadrage de l'espace pour un conteneur donné et la marge de la fenêtre des sections. */
export function spaceView(width: number, height: number, inset: Inset = NO_INSET): CameraView {
  return { ...SPACE_VIEW, zoom: spaceZoom(width, height, inset, SPACE_VIEW.center[1], SPACE_VIEW.pitch) };
}

/** Ce que l'accueil sait de sa caméra au montage (tranche `ui` du magasin). */
export interface HomeStart {
  /** La fenêtre des sections est ouverte. */
  launcherOpen: boolean;
  /** La caméra de l'accueil est déjà descendue sur le pays pendant cette session. */
  homeLanded: boolean;
  /** La vue laissée en quittant l'accueil, s'il y en a une. */
  homeCamera: CameraView | null;
}

/**
 * L'accueil part-il de l'espace ? Une seule fois par session : la fenêtre des
 * sections ouverte, la caméra jamais encore descendue. Revenir à l'accueil,
 * ou rouvrir la fenêtre, ne remonte pas en orbite.
 */
export function startsInSpace(st: HomeStart): boolean {
  return st.launcherOpen && !st.homeLanded;
}

/**
 * Le cadrage d'ouverture de l'accueil : l'espace tant que `startsInSpace`,
 * puis la vue qu'on y a laissée, à défaut le pays.
 */
export function homeStartView(st: HomeStart, width: number, height: number, inset: Inset = NO_INSET): CameraView {
  if (startsInSpace(st)) return spaceView(width, height, inset);
  return st.homeCamera ?? NATIONAL_VIEW;
}

/**
 * Deux marges sont-elles les mêmes, au pixel près ? (évite de relancer la
 * caméra pour rien). Un côté absent vaut zéro, comme pour MapLibre.
 */
export function sameInset(a: Partial<Inset>, b: Partial<Inset>): boolean {
  const cotes = ["top", "right", "bottom", "left"] as const;
  return cotes.every((k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) < 1);
}

// --- la surface du globe sous un pixel -----------------------------------------

/** Ce dont `surfaceLngLat` a besoin de la carte (voir `components/map/parts/surface.ts`). */
export interface SurfaceProbe {
  /**
   * Le pixel (px CSS du canevas) tombe-t-il sur la planète ? La sphère seule,
   * sans le relief : la question est « la Terre ou l'espace », pas « quelle
   * altitude ».
   */
  onPlanet(x: number, y: number): boolean;
  /** Le point visé, relief compris quand il est posé. */
  unproject(p: [number, number]): { lng: number; lat: number };
}

/**
 * Le point de la Terre sous un pixel de l'écran — `null` quand le pixel
 * tombe dans l'espace, à côté du globe.
 *
 * Hors du disque, MapLibre ne renvoie pas d'erreur : il rend le point de
 * l'horizon le plus proche. Un clic dans le vide poserait alors un poste, un
 * point de mesure ou un départ de feu sur le bord de la planète. La question
 * « Terre ou espace » est donc posée À PART, sur la sphère nue : un aller-retour
 * écran → terrain → écran la trancherait mal en vue 3D, où le relief décale la
 * re-projection de quelques pixels et ferait rejeter des clics bien posés.
 */
export function surfaceLngLat(map: SurfaceProbe, x: number, y: number): LngLat | null {
  if (!map.onPlanet(x, y)) return null;
  const ll = map.unproject([x, y]);
  if (!Number.isFinite(ll.lng) || !Number.isFinite(ll.lat)) return null;
  return [ll.lng, ll.lat];
}

// --- lignes ------------------------------------------------------------------

/** Longueur maximale, en degrés d'arc, d'un tronçon de ligne tracée en grand cercle. */
export const GREAT_CIRCLE_STEP_DEG = 1;

const RAD = Math.PI / 180;

/**
 * La ligne `pts` redessinée le long des grands cercles — le plus court chemin
 * sur la Terre, celui que mesure une distance « à vol d'oiseau ».
 *
 * MapLibre trace un segment en ligne droite dans le plan de Mercator, puis le
 * pose sur la sphère : de Casablanca à Moscou, le trait suivrait une loxodromie
 * qui ne dit pas la distance affichée. Chaque segment plus long que
 * `stepDeg` est découpé en tronçons sur son grand cercle ; les plus courts —
 * tous ceux d'une mesure à l'échelle du pays — restent tels quels. Les
 * longitudes sont déroulées (au-delà de ±180°) pour que la ligne franchisse
 * l'antiméridien par le court chemin.
 */
export function greatCircleLine(pts: readonly LngLat[], stepDeg: number = GREAT_CIRCLE_STEP_DEG): LngLat[] {
  if (pts.length === 0) return [];
  const out: LngLat[] = [[pts[0][0], pts[0][1]]];
  for (let i = 1; i < pts.length; i++) {
    const [lng0, lat0] = out[out.length - 1];
    let [lng1, lat1] = pts[i];
    // Déroulé : la longitude suivante reste à moins de 180° de la précédente.
    lng1 += 360 * Math.round((lng0 - lng1) / 360);
    const p0 = lat0 * RAD, p1 = lat1 * RAD, dl = (lng1 - lng0) * RAD;
    const h = Math.sin((p1 - p0) / 2) ** 2 + Math.cos(p0) * Math.cos(p1) * Math.sin(dl / 2) ** 2;
    const d = 2 * Math.asin(Math.min(1, Math.sqrt(h))); // angle au centre
    const n = Math.ceil(d / RAD / stepDeg);
    // Court, ou deux points opposés (une infinité de grands cercles) : tel quel.
    if (n > 1 && Math.sin(d) > 1e-9) {
      const ax = Math.cos(p0) * Math.cos(lng0 * RAD), ay = Math.cos(p0) * Math.sin(lng0 * RAD), az = Math.sin(p0);
      const bx = Math.cos(p1) * Math.cos(lng1 * RAD), by = Math.cos(p1) * Math.sin(lng1 * RAD), bz = Math.sin(p1);
      let prec = lng0;
      for (let k = 1; k < n; k++) {
        const f = k / n;
        const A = Math.sin((1 - f) * d) / Math.sin(d);
        const B = Math.sin(f * d) / Math.sin(d);
        const x = A * ax + B * bx, y = A * ay + B * by, z = A * az + B * bz;
        let lng = Math.atan2(y, x) / RAD;
        lng += 360 * Math.round((prec - lng) / 360);
        prec = lng;
        out.push([lng, Math.atan2(z, Math.hypot(x, y)) / RAD]);
      }
    }
    out.push([lng1, lat1]);
  }
  return out;
}

// --- repères ------------------------------------------------------------------

/**
 * En deçà de ce zoom, les repères opérationnels (unités, établissements,
 * incidents, postes, convois, aéronefs, sites mortuaires, stations de crue)
 * et les traits qui les relient (itinéraires, boucles de mission) ne sont pas
 * montrés : vu de l'espace, le Maroc tient en quelques dizaines de pixels et
 * des dizaines de pastilles s'y empileraient en un amas illisible. Les
 * étiquettes météo des grandes villes du monde, clairsemées, restent.
 */
export const MARKERS_MIN_ZOOM = 4;

// --- relief ------------------------------------------------------------------

/**
 * En deçà de ce zoom le relief ne se voit pas : la vue « 3D » s'incline sans
 * poser le terrain, et rien n'est demandé au serveur d'altitude. Le globe
 * vu de l'espace chargerait sinon le modèle de terrain de la moitié de la
 * planète pour un relief invisible à l'œil.
 */
export const TERRAIN_MIN_ZOOM = 5;

/** Le relief doit-il être posé ? (vue 3D demandée ET zoom où il se voit) */
export function terrainWanted(map3d: boolean, zoom: number): boolean {
  return map3d && zoom >= TERRAIN_MIN_ZOOM;
}
