// ============================================================================
// components/map/layers/pinBoard.ts — le registre des repères posés sur la carte
//
// Chaque repère a une clé (`genre:id`) : quand les données changent, on ne
// touche que ce qui a changé, et rien ne clignote. Le registre décide aussi du
// niveau de chacun (repère et nom, repère seul, point) avec `declutter` ; il le
// rejoue quand la vue bouge, sans rien reconstruire.
// ============================================================================

import maplibregl from "maplibre-gl";
import { declutter, type PinLevel, type Placed } from "@/lib/map/declutter";
import { nameWidth, pinHTML, pinHeight, type PinSpec } from "@/lib/map/pins";
import { useArgos } from "@/lib/store";
import type { MarkerKind } from "@/lib/types";

/** Classe des repères opérationnels : masqués vus de l'espace (`globe.css`, `MARKERS_MIN_ZOOM`). */
export const OPERATIONAL_MARKER_CLASS = "carte-repere";

/** En deçà, ce qui est sur zone se range sous la pointe de son opération. */
const SPREAD_MIN_ZOOM = 8.5;
/** Pendant un déplacement, les niveaux sont recalculés au plus à cette cadence. */
const RELEVEL_MS = 160;

export interface Pin {
  /** `point` : le lieu désigné d'un clic ou par la recherche ; il ne se choisit pas, il l'est déjà. */
  kind: MarkerKind | "point";
  id: string;
  ll: [number, number];
  spec: PinSpec;
  /** Le nom lu par les lecteurs d'écran. */
  name: string;
  rank: number;
  /** Place à l'écran, en pixels, par rapport au lieu : une unité arrivée sur zone. */
  offset?: [number, number];
  /** En deçà de ce zoom, le repère n'est pas posé : les noms des zones, vus de loin. */
  minZoom?: number;
  /** Se saisit et se déplace ; lâché, il appelle ceci. */
  onDrop?: (mk: maplibregl.Marker) => void;
}

interface Entry extends Pin {
  mk: maplibregl.Marker;
  el: HTMLElement;
  html: string;
  scope: string;
  level: PinLevel | null;
}

export function mkEl(html: string, kind: Pin["kind"], id: string): HTMLElement {
  const el = document.createElement("div");
  el.className = OPERATIONAL_MARKER_CLASS;
  el.innerHTML = html;
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    if (kind !== "point") useArgos.getState().select(kind, id);
  });
  return el;
}

/**
 * Nomme un repère pour les lecteurs d'écran : une image, avec son nom. À
 * appeler APRÈS `addTo` — MapLibre y écrit son propre nom, le même pour tous
 * les repères.
 */
export function nameMarker(mk: maplibregl.Marker, nom: string): void {
  const el = mk.getElement();
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", nom);
}

/** La goutte est posée sur sa pointe, le nom d'une zone au-dessus de son bord ; le reste est centré. */
const anchorOf = (spec: PinSpec): maplibregl.PositionAnchor => (spec.shape === "drop" || spec.shape === "name" ? "bottom" : "center");

export class PinBoard {
  private entries = new Map<string, Entry>();
  private map: maplibregl.Map | null = null;
  private timer: number | undefined;
  private last = 0;

  get size(): number {
    return this.entries.size;
  }

  /** La carte a été retirée avec ses repères : le registre repart de rien. */
  clear(): void {
    window.clearTimeout(this.timer);
    this.timer = undefined;
    this.entries.clear();
    this.map = null;
  }

  /** Pose, met à jour ou retire les repères d'un lot (`scope`) ; les autres lots ne bougent pas. */
  sync(map: maplibregl.Map, scope: string, pins: readonly Pin[]): void {
    this.follow(map);
    const seen = new Set<string>();
    for (const p of pins) {
      const key = `${p.kind}:${p.id}`;
      seen.add(key);
      this.place(map, scope, key, p);
    }
    for (const [key, e] of this.entries) {
      if (e.scope !== scope || seen.has(key)) continue;
      e.mk.remove();
      this.entries.delete(key);
    }
    this.relevel();
  }

  private place(map: maplibregl.Map, scope: string, key: string, p: Pin): void {
    const html = pinHTML(p.spec);
    const old = this.entries.get(key);
    // Un repère qui devient saisissable, ou change de forme d'ancrage, est refait : MapLibre fixe l'ancre à la création.
    if (old && anchorOf(old.spec) === anchorOf(p.spec)) {
      if (old.html !== html) old.el.innerHTML = html;
      if (old.name !== p.name) nameMarker(old.mk, p.name);
      if (old.ll[0] !== p.ll[0] || old.ll[1] !== p.ll[1]) old.mk.setLngLat(p.ll);
      if (!!old.onDrop !== !!p.onDrop) old.mk.setDraggable(!!p.onDrop);
      old.el.classList.toggle("est-mobile", !!p.onDrop);
      this.entries.set(key, { ...old, ...p, offset: p.offset, onDrop: p.onDrop, html, level: old.level });
      return;
    }
    old?.mk.remove();
    const el = mkEl(html, p.kind, p.id);
    el.classList.toggle("est-mobile", !!p.onDrop);
    const mk = new maplibregl.Marker({ element: el, anchor: anchorOf(p.spec), draggable: !!p.onDrop }).setLngLat(p.ll).addTo(map);
    mk.on("dragend", () => this.entries.get(key)?.onDrop?.(mk));
    nameMarker(mk, p.name);
    this.entries.set(key, { ...p, mk, el, html, scope, level: null });
  }

  /** La vue bouge : les niveaux suivent, au plus toutes les `RELEVEL_MS`. */
  private follow(map: maplibregl.Map): void {
    if (this.map === map) return;
    this.map = map;
    const later = () => {
      if (this.timer !== undefined) return;
      this.timer = window.setTimeout(() => {
        this.timer = undefined;
        this.relevel();
      }, Math.max(0, RELEVEL_MS - (performance.now() - this.last)));
    };
    map.on("zoom", later);
    map.on("moveend", () => this.relevel());
    map.on("resize", later);
  }

  relevel(): void {
    const map = this.map;
    if (!map) return;
    this.last = performance.now();
    const box = map.getContainer();
    const spread = map.getZoom() >= SPREAD_MIN_ZOOM;
    const placed: Placed[] = [];
    for (const [key, e] of this.entries) {
      const away = e.minZoom !== undefined && map.getZoom() < e.minZoom && !e.spec.selected;
      if (e.el.hidden !== away) e.el.hidden = away;
      if (away) continue;
      const at = map.project(e.ll);
      const [dx, dy] = (spread && e.offset) || [0, 0];
      const now = e.mk.getOffset();
      if (now.x !== dx || now.y !== dy) e.mk.setOffset([dx, dy]);
      placed.push({
        id: key,
        x: at.x,
        y: at.y,
        dx,
        dy,
        size: e.spec.shape === "tag" ? 14 + 7.5 * e.spec.glyph.length : e.spec.shape === "name" ? nameWidth(e.spec.label ?? "") : e.spec.size,
        height: pinHeight(e.spec),
        tip: anchorOf(e.spec) === "bottom",
        // Rangées sous leur opération, les unités se nomment au survol : leurs noms se marcheraient dessus.
        label: e.spec.shape === "name" || (e.offset && !e.spec.selected) ? undefined : e.spec.label,
        rank: e.rank,
        pinned: e.spec.selected,
        named: e.kind === "inc" && !e.spec.done,
      });
    }
    const levels = declutter(placed, { width: box.clientWidth, height: box.clientHeight });
    for (const [key, e] of this.entries) {
      const level = levels.get(key) ?? "icon";
      if (e.el.dataset.niveau !== level) e.el.dataset.niveau = level;
      const z = String(e.spec.selected ? 1900 : level === "dot" ? Math.round(e.rank / 10) : e.rank);
      if (e.el.style.zIndex !== z) e.el.style.zIndex = z;
      e.level = level;
    }
  }
}
