import { describe, expect, it, vi } from "vitest";
import type maplibregl from "maplibre-gl";
import { apply3d, applyBase, terrainFollower } from "@/components/map/layers/base";
import { RELIEF_PITCH, TERRAIN_MIN_ZOOM } from "@/lib/map/globe";

// ============================================================================
// Bascules du fond et du terrain — elles ne dépendent que du style, pas des
// tuiles ; une demande faite avant l'analyse du style est rejouée, jamais perdue.
// ============================================================================

/**
 * Une carte factice : juste ce que les bascules touchent. Ses couches : les
 * raster `sat`/`plan`/`lbl` (mode souverain) et deux couches du fond
 * vectoriel, une du groupe `plan`, une du groupe `labels` (mode externe).
 */
const COUCHES = [
  { id: "sat", type: "raster" },
  { id: "plan", type: "raster" },
  { id: "lbl", type: "raster" },
  { id: "landuse", type: "fill", metadata: { "argos:group": "plan" } },
  { id: "boundary_2", type: "line", metadata: { "argos:group": "labels" } },
  { id: "routes-line", type: "line" },
];
function fausseCarte(stylePret: boolean, zoom = 6.3) {
  const handlers: Record<string, (() => void)[]> = {};
  let relief: object | null = null;
  const carte = {
    zoom,
    getZoom: () => carte.zoom,
    getStyle: vi.fn(() => (stylePret ? { version: 8, layers: COUCHES } : undefined)),
    getLayer: (id: string) => COUCHES.find((l) => l.id === id),
    once: (ev: string, cb: () => void) => {
      (handlers[ev] ??= []).push(cb);
    },
    setLayoutProperty: vi.fn(),
    getTerrain: () => relief,
    getPitch: () => 0,
    getSource: (id: string) => (id === "dem" ? {} : undefined),
    setTerrain: vi.fn((t: object | null) => {
      relief = t;
    }),
    easeTo: vi.fn(),
  };
  const idle = () => {
    for (const cb of handlers.styledata ?? []) cb();
    handlers.styledata = [];
  };
  return { carte: carte as unknown as maplibregl.Map, idle, setLayoutProperty: carte.setLayoutProperty, setTerrain: carte.setTerrain };
}

describe("bascules pendant le chargement", () => {
  it("style prêt : la bascule s'applique tout de suite", () => {
    const { carte, setLayoutProperty } = fausseCarte(true);
    applyBase(carte, false);
    expect(setLayoutProperty).toHaveBeenCalledWith("plan", "visibility", "visible");
    expect(setLayoutProperty).toHaveBeenCalledWith("sat", "visibility", "none");
  });

  it("fond vectoriel : le plan suit le mode, les repères restent dans les deux, le reste n'est pas touché", () => {
    const { carte, setLayoutProperty } = fausseCarte(true);
    applyBase(carte, true);
    expect(setLayoutProperty).toHaveBeenCalledWith("landuse", "visibility", "none");
    expect(setLayoutProperty).toHaveBeenCalledWith("boundary_2", "visibility", "visible");
    expect(setLayoutProperty.mock.calls.some((c) => c[0] === "routes-line")).toBe(false);
    setLayoutProperty.mockClear();
    applyBase(carte, false);
    expect(setLayoutProperty).toHaveBeenCalledWith("landuse", "visibility", "visible");
    expect(setLayoutProperty).toHaveBeenCalledWith("boundary_2", "visibility", "visible");
  });

  it("une couche absente du style n'est pas touchée (mode externe sans raster plan/lbl)", () => {
    const { carte, setLayoutProperty } = fausseCarte(true);
    (carte as unknown as { getLayer: (id: string) => unknown }).getLayer = (id: string) => (id === "sat" ? { id } : undefined);
    applyBase(carte, true);
    expect(setLayoutProperty).toHaveBeenCalledWith("sat", "visibility", "visible");
    expect(setLayoutProperty.mock.calls.some((c) => c[0] === "plan" || c[0] === "lbl")).toBe(false);
  });

  it("style pas encore analysé : rien n'est perdu, la bascule est rejouée à styledata", () => {
    const { carte, idle, setLayoutProperty, setTerrain } = fausseCarte(false);
    applyBase(carte, true);
    apply3d(carte, true);
    expect(setLayoutProperty).not.toHaveBeenCalled();
    expect(setTerrain).not.toHaveBeenCalled();
    idle();
    expect(setLayoutProperty).toHaveBeenCalledWith("sat", "visibility", "visible");
    expect(setTerrain).toHaveBeenCalledWith({ source: "dem", exaggeration: 1.4 });
  });

  it("deux demandes contradictoires : la dernière gagne", () => {
    const { carte, idle, setLayoutProperty } = fausseCarte(false);
    applyBase(carte, true);
    applyBase(carte, false);
    idle();
    const derniers = setLayoutProperty.mock.calls.filter((c) => c[0] === "sat").map((c) => c[2]);
    expect(derniers[derniers.length - 1]).toBe("none");
  });

  it("idempotente : à plat sans relief, revenir en 2D ne touche à rien (pas de mise à jour de style en boucle)", () => {
    const { carte, setTerrain } = fausseCarte(true);
    const easeTo = (carte as unknown as { easeTo: ReturnType<typeof vi.fn> }).easeTo;
    apply3d(carte, false);
    expect(setTerrain).not.toHaveBeenCalled();
    expect(easeTo).not.toHaveBeenCalled();
  });

  it("sans carte, aucun appel", () => {
    expect(() => apply3d(null, true)).not.toThrow();
  });
});

describe("le relief suit le zoom (globe)", () => {
  it("vue 3D vue de l'espace : la carte s'incline, aucun relief n'est demandé", () => {
    const { carte, setTerrain } = fausseCarte(true, TERRAIN_MIN_ZOOM - 3);
    const easeTo = (carte as unknown as { easeTo: ReturnType<typeof vi.fn> }).easeTo;
    apply3d(carte, true);
    expect(setTerrain).not.toHaveBeenCalled();
    expect(easeTo).toHaveBeenCalledWith({ pitch: RELIEF_PITCH, duration: 900 });
  });

  it("accueil sous la fenêtre des sections : la vue 3D ne fait pas basculer le globe", () => {
    const { carte } = fausseCarte(true, 2.2);
    const easeTo = (carte as unknown as { easeTo: ReturnType<typeof vi.fn> }).easeTo;
    apply3d(carte, true, false);
    expect(easeTo).not.toHaveBeenCalled();
  });

  it("en descendant sous le seuil le relief se pose, en remontant il se retire — une fois chacun", () => {
    const { carte, setTerrain } = fausseCarte(true, 2);
    const c = carte as unknown as { zoom: number };
    const suivre = terrainFollower(carte);
    suivre(true);
    expect(setTerrain).not.toHaveBeenCalled();
    c.zoom = TERRAIN_MIN_ZOOM + 0.5;
    suivre(true);
    suivre(true);
    expect(setTerrain).toHaveBeenCalledTimes(1);
    expect(setTerrain).toHaveBeenLastCalledWith({ source: "dem", exaggeration: 1.4 });
    c.zoom = 3;
    suivre(true);
    suivre(true);
    expect(setTerrain).toHaveBeenCalledTimes(2);
    expect(setTerrain).toHaveBeenLastCalledWith(null);
  });

  it("à chaque image d'un zoom, rien n'est relu du style", () => {
    const { carte } = fausseCarte(true, 6);
    const c = carte as unknown as { zoom: number; getStyle: ReturnType<typeof vi.fn>; getTerrain: () => unknown };
    const lectures = vi.spyOn(c, "getTerrain");
    const suivre = terrainFollower(carte);
    for (let z = 6; z < 9; z += 0.05) {
      c.zoom = z;
      suivre(true);
    }
    expect(c.getStyle).not.toHaveBeenCalled();
    // Une seule consultation, au premier appel ; plus rien tant que le seuil n'est pas franchi.
    expect(lectures).toHaveBeenCalledTimes(1);
  });

  it("style pas prêt au franchissement : retenté au zoom suivant", () => {
    const { carte, setTerrain } = fausseCarte(true, 8);
    const c = carte as unknown as { getSource: (id: string) => unknown };
    const vraie = c.getSource;
    c.getSource = () => {
      throw new Error("Style is not done loading");
    };
    const suivre = terrainFollower(carte);
    suivre(true);
    expect(setTerrain).not.toHaveBeenCalled();
    c.getSource = vraie;
    suivre(true);
    expect(setTerrain).toHaveBeenCalledTimes(1);
  });

  it("vue 2D : le zoom ne pose jamais de relief", () => {
    const { carte, setTerrain } = fausseCarte(true, 9);
    terrainFollower(carte)(false);
    expect(setTerrain).not.toHaveBeenCalled();
  });
});
