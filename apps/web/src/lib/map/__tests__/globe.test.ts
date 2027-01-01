import { describe, expect, it } from "vitest";
import {
  ATMOSPHERE_STOPS,
  GLOBE_PROJECTION,
  GLOBE_SKY,
  MARKERS_MIN_ZOOM,
  NATIONAL_VIEW,
  NO_INSET,
  RELIEF_PITCH,
  SPACE_FILL,
  SPACE_VIEW,
  TERRAIN_MIN_ZOOM,
  atmosphereBlend,
  globeDiscRadius,
  globeRadiusPx,
  greatCircleLine,
  homeStartView,
  sameCamera,
  sameInset,
  spaceView,
  spaceZoom,
  startsInSpace,
  surfaceLngLat,
  terrainWanted,
  worldSize,
  type LngLat,
  type SurfaceProbe,
} from "@/lib/map/globe";
import { demZoomFor } from "@/lib/map/canvas/dem";
import { QUAKE_FAR_SCALE, QUAKE_FAR_ZOOM, QUAKE_NEAR_ZOOM, quakePulseRadius, quakeRadius } from "@/lib/map/canvas/quakes";

// ============================================================================
// Le globe : atmosphère, cadrages, surface sous un pixel, lignes.
//
// Ces valeurs décident de ce que voit l'opérateur en ouvrant la plateforme
// (la Terre entière dans la partie libre de l'écran), de ce qu'un clic dans
// le vide ne doit PAS produire (un poste posé au bord de la planète) et de ce
// qu'une mesure trace. Elles se vérifient sans moteur de carte.
// ============================================================================

describe("atmosphère", () => {
  it("pleine vue de l'espace, éteinte à l'échelle du pays", () => {
    expect(atmosphereBlend(0)).toBe(1);
    expect(atmosphereBlend(2)).toBe(1);
    expect(atmosphereBlend(4)).toBe(1);
    expect(atmosphereBlend(5.5)).toBeCloseTo(0.5, 12);
    expect(atmosphereBlend(7)).toBe(0);
    expect(atmosphereBlend(NATIONAL_VIEW.zoom)).toBeGreaterThan(0);
    expect(atmosphereBlend(12)).toBe(0);
  });

  it("décroît sans remonter entre deux paliers", () => {
    let prec = Infinity;
    for (let z = 0; z <= 10; z += 0.25) {
      const v = atmosphereBlend(z);
      expect(v).toBeLessThanOrEqual(prec);
      prec = v;
    }
  });

  it("sans palier, rien", () => {
    expect(atmosphereBlend(3, [])).toBe(0);
  });

  it("le style interpole les MÊMES paliers que la fonction", () => {
    expect(GLOBE_SKY["atmosphere-blend"]).toEqual(["interpolate", ["linear"], ["zoom"], ...ATMOSPHERE_STOPS.flat()]);
    // Le globe de loin, le plan à l'échelle d'une opération : le cadrage national est encore sur le globe.
    expect(GLOBE_PROJECTION).toEqual({ type: ["interpolate", ["linear"], ["zoom"], 7.5, "vertical-perspective", 8.5, "mercator"] });
    expect(NATIONAL_VIEW.zoom).toBeLessThan(7.5);
  });
});

describe("cadrages", () => {
  it("l'espace vise le Maroc, de biais, sous le seuil des repères", () => {
    // Le centre de l'espace reste dans le pays (au sud-ouest du centre national,
    // pour embrasser les Provinces du Sud) ; vu de biais, jamais à la verticale.
    expect(Math.abs(SPACE_VIEW.center[0] - NATIONAL_VIEW.center[0])).toBeLessThan(2);
    expect(Math.abs(SPACE_VIEW.center[1] - NATIONAL_VIEW.center[1])).toBeLessThan(2);
    expect(SPACE_VIEW.pitch).toBeGreaterThan(0);
    expect(SPACE_VIEW.pitch).toBeLessThan(RELIEF_PITCH);
    expect(SPACE_VIEW.zoom).toBeLessThan(MARKERS_MIN_ZOOM);
    expect(NATIONAL_VIEW.zoom).toBeGreaterThan(TERRAIN_MIN_ZOOM);
  });

  it("le rayon de la sphère suit la convention MapLibre et grossit hors de l'équateur", () => {
    expect(globeRadiusPx(3, 0)).toBeCloseTo(worldSize(3) / (2 * Math.PI), 9);
    expect(globeRadiusPx(3, 45)).toBeGreaterThan(globeRadiusPx(3, 0));
    expect(globeRadiusPx(4, 30)).toBeCloseTo(2 * globeRadiusPx(3, 30), 9);
  });

  it("vu en perspective, le disque est plus petit que le rayon de la sphère", () => {
    const r = globeRadiusPx(2, 31.9);
    expect(globeDiscRadius(2, 31.9, 900)).toBeLessThan(r);
    expect(globeDiscRadius(2, 31.9, 900)).toBeGreaterThan(0.5 * r);
  });

  it("caméra inclinée : plus près du centre de la sphère, le disque grandit", () => {
    // À une focale du point visé, une caméra qui penche quitte la verticale
    // de ce point : elle se rapproche du centre de la Terre.
    const aplomb = globeDiscRadius(2.5, 30.5, 900, 0);
    expect(globeDiscRadius(2.5, 30.5, 900)).toBe(aplomb);
    expect(globeDiscRadius(2.5, 30.5, 900, 35)).toBeGreaterThan(aplomb);
    expect(globeDiscRadius(2.5, 30.5, 900, 60)).toBeGreaterThan(globeDiscRadius(2.5, 30.5, 900, 35));
  });

  it("le zoom de l'espace donne au globe la taille voulue dans la partie libre (inverse exacte du disque)", () => {
    const inset = { top: 0, right: 0, bottom: 0, left: 580 };
    const libre = Math.min(1440 - 580, 900);
    for (const pitch of [0, SPACE_VIEW.pitch, 50]) {
      const z = spaceZoom(1440, 900, inset, SPACE_VIEW.center[1], pitch);
      expect(globeDiscRadius(z, SPACE_VIEW.center[1], 900, pitch)).toBeCloseTo((SPACE_FILL * libre) / 2, 6);
    }
    // Par défaut, l'inclinaison de l'espace.
    expect(spaceZoom(1440, 900, inset)).toBe(spaceZoom(1440, 900, inset, SPACE_VIEW.center[1], SPACE_VIEW.pitch));
  });

  it("le globe déborde la partie libre : la planète vue de près, pas une bille", () => {
    expect(SPACE_FILL).toBeGreaterThan(1);
    // Mais le Maroc reste sous le seuil des repères sur les écrans courants.
    expect(spaceZoom(1440, 900, { top: 0, right: 0, bottom: 0, left: 448 })).toBeLessThan(MARKERS_MIN_ZOOM);
    expect(spaceZoom(390, 844, { top: 0, right: 0, bottom: 520, left: 0 })).toBeLessThan(MARKERS_MIN_ZOOM);
  });

  it("la fenêtre des sections réduit le globe ; un écran plus grand l'agrandit", () => {
    const plein = spaceZoom(1440, 900);
    const reduit = spaceZoom(1440, 900, { top: 0, right: 0, bottom: 0, left: 900 });
    expect(reduit).toBeLessThan(plein);
    expect(spaceZoom(2560, 1440)).toBeGreaterThan(plein);
  });

  it("bornes : jamais au-delà du plafond, jamais sous zéro", () => {
    expect(spaceZoom(100000, 100000)).toBe(3.5);
    expect(spaceZoom(20, 20)).toBe(0);
  });

  it("sans partie libre (écran nul ou recouvert), le cadrage de repli", () => {
    expect(spaceZoom(0, 900)).toBe(SPACE_VIEW.zoom);
    expect(spaceZoom(1440, 900, { top: 0, right: 0, bottom: 0, left: 1440 })).toBe(SPACE_VIEW.zoom);
  });

  it("spaceView : le centre de l'espace, le zoom calculé", () => {
    const v = spaceView(1440, 900, NO_INSET);
    expect(v.center).toEqual(SPACE_VIEW.center);
    expect(v.zoom).toBe(spaceZoom(1440, 900));
    expect(v.pitch).toBe(SPACE_VIEW.pitch);
    expect(v.bearing).toBe(0);
  });

  it("l'espace, une seule fois par session : fenêtre ouverte, caméra jamais descendue", () => {
    expect(startsInSpace({ launcherOpen: true, homeLanded: false, homeCamera: null })).toBe(true);
    expect(startsInSpace({ launcherOpen: true, homeLanded: true, homeCamera: null })).toBe(false);
    expect(startsInSpace({ launcherOpen: false, homeLanded: false, homeCamera: null })).toBe(false);
  });

  it("ouverture de l'accueil : l'espace, puis la vue laissée, à défaut le pays", () => {
    const inset = { top: 0, right: 0, bottom: 0, left: 448 };
    const laissee = { center: [-5.0, 34.0] as LngLat, zoom: 8.2, pitch: 60, bearing: 12 };
    expect(homeStartView({ launcherOpen: true, homeLanded: false, homeCamera: null }, 1440, 900, inset)).toEqual(spaceView(1440, 900, inset));
    // Une vue gardée d'une session précédente n'empêche pas la première orbite.
    expect(homeStartView({ launcherOpen: true, homeLanded: false, homeCamera: laissee }, 1440, 900, inset).zoom).toBeLessThan(MARKERS_MIN_ZOOM);
    expect(homeStartView({ launcherOpen: true, homeLanded: true, homeCamera: laissee }, 1440, 900, inset)).toBe(laissee);
    expect(homeStartView({ launcherOpen: false, homeLanded: true, homeCamera: laissee }, 1440, 900)).toBe(laissee);
    expect(homeStartView({ launcherOpen: true, homeLanded: true, homeCamera: null }, 1440, 900, inset)).toBe(NATIONAL_VIEW);
    expect(homeStartView({ launcherOpen: false, homeLanded: false, homeCamera: null }, 1440, 900)).toBe(NATIONAL_VIEW);
  });

  it("deux marges égales au pixel près ; un côté absent vaut zéro", () => {
    expect(sameInset({ top: 0, right: 0, bottom: 0, left: 580 }, { left: 580.4 })).toBe(true);
    expect(sameInset({ left: 580 }, { left: 582 })).toBe(false);
    expect(sameInset({}, NO_INSET)).toBe(true);
  });
});

describe("surface sous un pixel", () => {
  // Un globe d'écran de rayon 100 px centré en (200, 200). Hors du disque, la
  // dé-projection rend le point d'horizon le plus proche — comme MapLibre.
  const globe: SurfaceProbe = {
    onPlanet: (x, y) => Math.hypot(x - 200, y - 200) <= 100,
    unproject([x, y]) {
      const dx = x - 200, dy = y - 200;
      const d = Math.hypot(dx, dy);
      const k = d > 100 ? 100 / d : 1;
      return { lng: dx * k, lat: -dy * k };
    },
  };

  it("sur la Terre, le point visé", () => {
    expect(surfaceLngLat(globe, 230, 180)).toEqual([30, 20]);
  });

  it("dans le vide, rien — pas le bord de la planète", () => {
    expect(surfaceLngLat(globe, 400, 200)).toBeNull();
  });

  it("vue 3D : le relief décale la re-projection, le clic reste bon", () => {
    // Le relief rend un point qui, re-projeté, tomberait à quelques pixels du
    // clic : la question « Terre ou espace » ne passe pas par là.
    const relief: SurfaceProbe = { onPlanet: () => true, unproject: ([x, y]) => ({ lng: x / 10 + 0.37, lat: y / 10 - 0.21 }) };
    expect(surfaceLngLat(relief, 50, 60)).toEqual([5.37, 5.79]);
  });

  it("une dé-projection impossible ne donne rien", () => {
    const casse: SurfaceProbe = { onPlanet: () => true, unproject: () => ({ lng: NaN, lat: 0 }) };
    expect(surfaceLngLat(casse, 0, 0)).toBeNull();
  });
});

describe("caméra au repos", () => {
  const espace = { center: [-7.6, 31.9] as LngLat, zoom: 2.24, pitch: 0, bearing: 0 };

  it("la même caméra (aux arrondis près) est au repos", () => {
    expect(sameCamera(espace, { ...espace, center: [-7.6 + 1e-9, 31.9], zoom: 2.24 + 1e-6 })).toBe(true);
    expect(sameCamera({ ...espace, center: [180, 0] }, { ...espace, center: [-180, 0] })).toBe(true);
  });

  it("un glissé, un zoom, une inclinaison ou un cap la sortent du repos", () => {
    expect(sameCamera(espace, { ...espace, center: [-7.5, 31.9] })).toBe(false);
    expect(sameCamera(espace, { ...espace, zoom: 2.3 })).toBe(false);
    expect(sameCamera(espace, { ...espace, pitch: 10 })).toBe(false);
    expect(sameCamera(espace, { ...espace, bearing: 5 })).toBe(false);
  });

  it("la vue 3D s'incline comme la bascule de relief", () => {
    expect(RELIEF_PITCH).toBe(60);
  });
});

describe("relief", () => {
  it("posé seulement en vue 3D et au zoom où il se voit", () => {
    expect(terrainWanted(true, TERRAIN_MIN_ZOOM)).toBe(true);
    expect(terrainWanted(true, TERRAIN_MIN_ZOOM - 0.01)).toBe(false);
    expect(terrainWanted(false, 12)).toBe(false);
  });

  it("l'altitude sous le curseur ne demande aucune tuile vue de loin", () => {
    expect(demZoomFor(2)).toBeNull();
    expect(demZoomFor(TERRAIN_MIN_ZOOM - 0.1)).toBeNull();
    expect(demZoomFor(NaN)).toBeNull();
    expect(demZoomFor(5)).toBe(7);
    expect(demZoomFor(6.3)).toBe(8);
    // Plafonnée au zoom natif utile des tuiles d'altitude.
    expect(demZoomFor(15)).toBe(11);
  });
});

describe("séismes vus de l'espace", () => {
  it("rayons réduits au loin, pleine taille à l'échelle du pays", () => {
    const base = ["get", "r"] as unknown as Parameters<typeof quakeRadius>[0];
    expect(quakeRadius(base)).toEqual(["interpolate", ["linear"], ["zoom"], QUAKE_FAR_ZOOM, ["*", QUAKE_FAR_SCALE, base], QUAKE_NEAR_ZOOM, ["*", 1, base]]);
    expect(QUAKE_FAR_SCALE).toBeLessThan(1);
    expect(QUAKE_NEAR_ZOOM).toBeLessThanOrEqual(MARKERS_MIN_ZOOM + 1);
  });

  it("la pulsation garde la réduction au loin", () => {
    const r = quakePulseRadius(2) as unknown as unknown[];
    expect(r[3]).toBe(QUAKE_FAR_ZOOM);
    expect((r[4] as unknown[])[1]).toBeCloseTo(2 * QUAKE_FAR_SCALE, 12);
    expect((r[6] as unknown[])[1]).toBe(2);
  });
});

describe("lignes en grand cercle", () => {
  const surCercle = (ligne: LngLat[]) => {
    // Tous les points d'un grand cercle sont dans un même plan passant par le
    // centre de la Terre : le produit mixte avec les extrémités est nul.
    const v = ([lng, lat]: LngLat) => {
      const p = (lat * Math.PI) / 180, l = (lng * Math.PI) / 180;
      return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
    };
    const a = v(ligne[0]), b = v(ligne[ligne.length - 1]);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    return ligne.every((pt) => {
      const c = v(pt);
      return Math.abs(n[0] * c[0] + n[1] * c[1] + n[2] * c[2]) < 1e-9;
    });
  };

  it("vide ou un seul point : tel quel", () => {
    expect(greatCircleLine([])).toEqual([]);
    expect(greatCircleLine([[-7.6, 33.6]])).toEqual([[-7.6, 33.6]]);
  });

  it("une mesure à l'échelle du pays reste un simple segment", () => {
    const pts: LngLat[] = [[-7.6, 33.6], [-6.84, 34.02]];
    expect(greatCircleLine(pts)).toEqual(pts);
  });

  it("un long segment est découpé SUR son grand cercle, extrémités conservées", () => {
    const pts: LngLat[] = [[-7.6, 33.6], [37.6, 55.75]];
    const l = greatCircleLine(pts);
    expect(l.length).toBeGreaterThan(20);
    expect(l[0]).toEqual(pts[0]);
    expect(l[l.length - 1]).toEqual(pts[1]);
    expect(surCercle(l)).toBe(true);
    // Le grand cercle Casablanca → Moscou passe plus au nord que la ligne droite de Mercator.
    const milieu = l[Math.floor(l.length / 2)];
    expect(milieu[1]).toBeGreaterThan((33.6 + 55.75) / 2);
  });

  it("sur l'équateur, le grand cercle est l'équateur", () => {
    const l = greatCircleLine([[0, 0], [90, 0]]);
    for (const [, lat] of l) expect(lat).toBeCloseTo(0, 9);
    expect(l.map(([lng]) => lng)).toEqual([...l.map(([lng]) => lng)].sort((a, b) => a - b));
  });

  it("l'antiméridien se franchit par le court chemin, longitudes déroulées", () => {
    const l = greatCircleLine([[170, 0], [-170, 0]]);
    expect(l[l.length - 1][0]).toBeCloseTo(190, 9);
    for (let i = 1; i < l.length; i++) expect(Math.abs(l[i][0] - l[i - 1][0])).toBeLessThan(5);
  });

  it("deux points opposés : pas de chemin privilégié, le segment reste tel quel", () => {
    expect(greatCircleLine([[0, 0], [180, 0]])).toHaveLength(2);
  });
});
