"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DrawPanel } from "@/components/drawing/DrawPanel";
import { DrawStatus } from "@/components/drawing/DrawStatus";
import { Dock, MeasureCard, type DockTool } from "@/components/map/ops/Dock";
import { LayerChips } from "@/components/map/ops/LayerChips";
import { LayersSheet } from "@/components/map/ops/LayersSheet";
import { MapSearch } from "@/components/map/ops/MapSearch";
import { PlaceCard, usePlacePin } from "@/components/map/ops/PlaceCard";
import { SimNotes } from "@/components/map/ops/SimNotes";
import { ViewButtons, ZoomButtons } from "@/components/map/ops/ViewControls";
import { PinIcon } from "@/components/map/PinIcon";
import { PlacePostModal } from "@/components/map/PlacePostModal";
import { PostToolbox } from "@/components/map/PostToolbox";
import { ChromeNote } from "@/components/map/parts/chrome";
import { useHomeDescent } from "@/components/map/parts/homeDescent";
import { LegendPanel } from "@/components/map/parts/LegendPanel";
import { MapCanvas } from "@/components/map/parts/MapCanvas";
import { MapPanel } from "@/components/map/parts/Panel";
import { useSelection } from "@/components/map/parts/useSelection";
import { WindRose } from "@/components/map/WindRose";
import { mosaicOrder } from "@/components/incidents/incidentView";
import { useFollowed } from "@/components/operations/useFollowed";
import { Icon } from "@/components/ui/Icon";
import { filterActiveIncidents } from "@/lib/derive";
import { UI_ICONS } from "@/lib/icons";
import { MAP_SURFACE } from "@/lib/map/overlay";
import { TILES_AVAILABLE } from "@/lib/map/tiles";
import { mayRead } from "@/lib/permissions";
import { canEditMap } from "@/lib/roles";
import { useArgos, useDict, useModules } from "@/lib/store";

/** L'outil ouvert à gauche ; la mesure, elle, tient dans sa petite carte au-dessus de la barre. */
type Tool = "draw" | "posts";
type Sheet = "layers" | "legend";

/**
 * Le même panneau, placé deux fois par le CSS seul : sous le champ de recherche
 * au bureau, feuille ancrée en bas au doigt. La feuille passe devant les
 * boutons flottants de la coquille (`z-40`) et reste sous les modales (`z-50`).
 */
const BOTTOM_SHEET = "absolute inset-x-0 bottom-0 z-[45] max-h-[max(45%,min(52dvh,calc(100%_-_124px)))] rounded-t-2xl border-x-0 border-b-0 lg:inset-x-auto lg:bottom-auto lg:z-20 lg:rounded-2xl lg:border";
const LEFT = `${BOTTOM_SHEET} lg:start-3 lg:top-[68px] lg:w-[392px] lg:max-h-[calc(100%-84px)]`;
const RIGHT = `${BOTTOM_SHEET} lg:end-[62px] lg:top-3 lg:w-[330px] lg:max-h-[calc(100%-96px)]`;

/**
 * La carte opérationnelle : la pièce maîtresse de la section.
 *
 * On l'ouvre sur la carte seule. En haut, un champ cherche tout ; à côté, des
 * pastilles disent ce qui se voit. Au milieu du bas, les outils, nommés. Choisir
 * un repère, une commune ou un point ouvre SA fiche sous la recherche, avec ce
 * qu'on peut en faire. Un seul panneau de chaque côté, jamais deux.
 *
 * `home` : la même carte sert d'accueil. Elle part du globe vu de l'espace tant
 * que la fenêtre des sections est ouverte, puis descend sur le pays ; son
 * habillage ne revient qu'au terme de la descente.
 */
export function OpsMap({ home = false }: { home?: boolean }) {
  const t = useDict();
  const { carte: c, croquis, briefing } = useModules();
  const role = useArgos((s) => s.role);
  const permissions = useArgos((s) => s.permissions);
  const selMarker = useArgos((s) => s.selMarker);
  const mapPoint = useArgos((s) => s.mapPoint);
  const clearSelection = useArgos((s) => s.clearSelection);
  const chatWindows = useArgos((s) => s.chatOpen.length);
  const armedPost = useArgos((s) => s.armedPost);
  const armPost = useArgos((s) => s.armPost);
  const setMapEdit = useArgos((s) => s.setMapEdit);
  const measuring = useArgos((s) => s.measure.on);
  const setMeasure = useArgos((s) => s.setMeasure);
  const loadTracings = useArgos((s) => s.loadTracings);
  const loadSketches = useArgos((s) => s.loadSketches);
  const loadDamage = useArgos((s) => s.loadDamage);
  const draws = useArgos((s) => s.sketchesBoard?.draws || (s.tracingsBoard?.drawsFor.length ?? 0) > 0);
  const drawing = useArgos((s) => s.tracingDraft !== null || s.sketchDraft !== null);
  const tracingFor = useArgos((s) => s.tracingFor);
  const openTracingTool = useArgos((s) => s.openTracingTool);
  const setMapCenter = useArgos((s) => s.setMapCenter);
  const launcherOpen = useArgos((s) => s.launcherOpen);
  const descent = useHomeDescent();
  const veiled = home && (launcherOpen || descent);

  const sel = useSelection();
  const pin = usePlacePin();
  const placed = sel !== null || mapPoint !== null;

  const [full, setFull] = useState(false);
  const [tool, setTool] = useState<Tool | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  /** Au doigt : la feuille est repliée, on regarde la carte ; son panneau reste ouvert derrière une pastille. */
  const [folded, setFolded] = useState(false);
  const [drawOn, setDrawOn] = useState<string | null>(null);

  const panelRef = useRef<HTMLElement | null>(null);
  const pageRef = useRef<HTMLElement | null>(null);

  // Conduire se fait sur le plan, où les noms et les routes se lisent ; l'accueil descend sur l'imagerie.
  const openOnBase = useArgos((s) => s.openOnBase);
  useLayoutEffect(() => openOnBase(home), [openOnBase, home]);

  useEffect(() => {
    void loadTracings();
    void loadSketches();
    void loadDamage();
  }, [loadTracings, loadSketches, loadDamage, permissions]);

  // Un seul outil à la fois prend les clics de la carte.
  const openTool = (next: Tool | null) => {
    setTool(next);
    setFolded(false);
    setMapEdit(next === "posts");
    if (next) {
      setMeasure(() => ({ on: false, pts: [], route: null }));
      clearSelection();
      setSheet(null);
      requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
    } else {
      setDrawOn(null);
    }
  };
  // Quitter la carte rend les clics : ni pose de poste, ni mesure laissée allumée.
  useEffect(
    () => () => {
      const st = useArgos.getState();
      st.setMapEdit(false);
      st.setMeasure(() => ({ on: false, pts: [], route: null }));
    },
    [],
  );

  // « Dessiner autour », ici ou depuis la fiche d'une opération : l'outil s'ouvre sur son lieu, elle est proposée.
  const drawAround = (incidentId: string) => {
    openTool("draw");
    setDrawOn(incidentId);
    const { tracingDraft: begun, incidents } = useArgos.getState();
    // Un tracé déjà posé (autour d'un bâtiment, sur une route coupée) se regarde de près : il tient dans une rue.
    const at = begun?.pts[0];
    if (at) return setMapCenter([at[0], at[1]], 16);
    const ll = incidents.find((i) => i.id === incidentId)?.ll;
    if (ll) setMapCenter(ll, 11.5);
  };
  const drawAroundRef = useRef(drawAround);
  drawAroundRef.current = drawAround;
  useEffect(() => {
    if (!tracingFor) return;
    openTracingTool(null);
    drawAroundRef.current(tracingFor);
  }, [tracingFor, openTracingTool]);

  const briefingFor = useArgos((s) => s.briefingFor);
  const openBriefing = useArgos((s) => s.openBriefing);
  const operations = useArgos((s) => s.incidents.length);

  // Une opération est suivie : la carte s'ouvre sur elle, sauf si l'on y vient pour autre chose. Une fois.
  const followed = useFollowed();
  const focusIncident = useArgos((s) => s.focusIncident);
  const came = useRef(home);
  useEffect(() => {
    if (came.current || !followed) return;
    came.current = true;
    const st = useArgos.getState();
    if (!st.selMarker && !st.mapPoint && !st.mapCenterRequest && !st.tracingFor && !st.sketchDraft && !st.tracingDraft) focusIncident(followed);
  }, [followed, focusIncident]);

  // Un dessin commence (nouveau, ou la forme d'un tracé reprise depuis sa fiche) : son panneau s'ouvre.
  // Au doigt, il se replie : on dessine sur la carte, et la pastille ramène au panneau.
  useEffect(() => {
    if (drawing) setTool("draw");
    setFolded(drawing);
  }, [drawing]);
  useEffect(() => {
    if (armedPost) setFolded(true);
  }, [armedPost]);
  useEffect(() => {
    if (chatWindows > 0) setFolded(true);
  }, [chatWindows]);
  useEffect(() => {
    if (selMarker || mapPoint) {
      setFolded(false);
      setSheet(null);
    }
  }, [selMarker, mapPoint]);

  // Échap ferme ce qui est ouvert, du plus proche au plus large.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const st = useArgos.getState();
      if (st.measure.on) st.setMeasure(() => ({ on: false, pts: [], route: null }));
      else if (st.selMarker || st.mapPoint) st.clearSelection();
      else if (sheet) setSheet(null);
      else if (full) setFull(false);
    };
    const page = pageRef.current;
    page?.addEventListener("keydown", onKey);
    return () => page?.removeEventListener("keydown", onKey);
  }, [sheet, full]);

  const closeTool = () => {
    const k = tool;
    openTool(null);
    if (k) pageRef.current?.querySelector<HTMLButtonElement>(`[data-tool="${k}"]`)?.focus({ preventScroll: true });
  };

  const tools: DockTool[] = [
    ...(mayRead(permissions, "sketches:view") || mayRead(permissions, "tracings:view") ? [{ key: "draw", icon: UI_ICONS.pencil, label: c.dock_draw, on: tool === "draw", onPick: () => openTool(tool === "draw" ? null : "draw") }] : []),
    {
      key: "measure",
      icon: UI_ICONS.ruler,
      label: c.dock_measure,
      on: measuring,
      onPick: () => {
        if (!measuring) openTool(null);
        clearSelection();
        setMeasure(() => ({ on: !measuring, pts: [], route: null }));
      },
    },
    // Le briefing de l'opération choisie, sinon de celle qu'on suit, sinon de la plus grave.
    ...(mayRead(permissions, "logbook:view") && operations > 0
      ? [{
          key: "briefing",
          icon: UI_ICONS.easel,
          label: briefing.title,
          on: briefingFor !== null,
          onPick: () => {
            const all = filterActiveIncidents(useArgos.getState().incidents);
            const chosen = selMarker?.kind === "inc" ? all.find((i) => i.id === selMarker.id) : undefined;
            openBriefing(briefingFor ? null : ((chosen ?? followed ?? [...all].sort(mosaicOrder)[0])?.id ?? null));
          },
          compact: true,
        }]
      : []),
    // Poser un poste est réservé à qui l'API laisse écrire sur la carte.
    ...(canEditMap(role) ? [{ key: "posts", icon: UI_ICONS.flag, label: c.dock_posts, on: tool === "posts", onPick: () => openTool(tool === "posts" ? null : "posts"), compact: true }] : []),
  ];

  const toolPanel = tool !== null && !placed;
  const place = placed ? (sel?.titre ?? mapPoint?.label ?? c.place_point) : "";
  const hide = folded ? "max-lg:hidden" : "";
  const frame = full ? "fixed inset-x-0 bottom-0 top-[var(--bandeau)] z-[45]" : "relative h-full min-h-0 flex-1";

  return (
    <section ref={pageRef} aria-label={c.map_canvas} className={`carte-page flex flex-col ${frame} ${toolPanel || placed ? "carte-panneau-ouvert" : ""}`}>
      <div className="relative min-h-0 flex-1">
        {/* L'habillage précède la carte dans le document : au clavier, on l'atteint avant le canevas.
            Sous la fenêtre de l'accueil il s'efface et ne prend ni clic ni focus. */}
        <div inert={veiled} className={`pointer-events-none absolute inset-0 transition-opacity duration-150 motion-reduce:transition-none ${veiled ? "opacity-0" : ""}`}>
          <div className="absolute inset-x-2 top-2 z-30 flex flex-col gap-2 lg:inset-x-3 lg:top-3">
            <div className="flex items-start gap-2">
              <MapSearch onPicked={() => openTool(null)} />
              <div className="hidden min-w-0 flex-1 lg:flex lg:pt-1">
                <LayerChips />
              </div>
              <ViewButtons layersOpen={sheet !== null} onLayers={() => { setFolded(false); setSheet((s) => (s ? null : "layers")); }} full={full} onFull={() => setFull((v) => !v)} />
            </div>
            <div className="lg:hidden">
              <LayerChips />
            </div>
            {/* Les avis : ce qui est calculé, un dessin ou une pose en cours au doigt, l'absence de fond de carte. */}
            <div className="flex flex-col items-start gap-1.5 lg:max-w-[calc(100%-480px)] lg:self-center">
              <SimNotes />
              {drawing && tool === "draw" && folded && <DrawStatus onOpen={() => setFolded(false)} />}
              {armedPost && folded && (
                <div role="status" className={`pointer-events-auto flex max-w-full items-center gap-1 rounded-xl py-1 pe-1 ps-3 lg:hidden ${MAP_SURFACE}`}>
                  <Icon path={UI_ICONS.target} size={15} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 ps-1 text-[12.5px] font-medium text-fg">{t.map_edit_armed}</span>
                  <button type="button" onClick={() => { armPost(null); setFolded(false); }} title={c.sim_cancel_pick} aria-label={c.sim_cancel_pick} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg">
                    <Icon path={UI_ICONS.close} size={15} strokeWidth={2} />
                  </button>
                </div>
              )}
              {!TILES_AVAILABLE && <ChromeNote icon={UI_ICONS.shield}>{t.map_tiles_none}</ChromeNote>}
            </div>
          </div>

          {/* À gauche : la fiche de ce qui est choisi, sinon l'outil ouvert. */}
          {placed ? (
            <MapPanel key={`place-${selMarker?.kind}-${selMarker?.id ?? mapPoint?.ll.join()}`} title={place} lead={<PinIcon spec={pin} size={26} />} onClose={clearSelection} closeLabel={c.deselect} onFold={() => setFolded(true)} className={`${LEFT} ${hide}`}>
              <PlaceCard sel={sel} onDraw={draws ? (id) => drawAround(id) : undefined} />
            </MapPanel>
          ) : (
            tool && (
              <MapPanel key={tool} panelRef={panelRef} title={tool === "draw" ? croquis.tool : t.map_edit_mode} icon={tool === "draw" ? UI_ICONS.pencil : UI_ICONS.flag} onClose={closeTool} onFold={() => setFolded(true)} className={`${LEFT} ${hide}`}>
                {tool === "draw" ? <DrawPanel incidentId={drawOn ?? undefined} onDone={() => setDrawOn(null)} /> : <PostToolbox />}
              </MapPanel>
            )
          )}

          {/* À droite : ce que la carte montre. */}
          {sheet && (
            <MapPanel key={sheet} title={sheet === "layers" ? t.layers : t.legend} icon={sheet === "layers" ? UI_ICONS.layers : UI_ICONS.legend} onClose={() => setSheet(sheet === "legend" ? "layers" : null)} className={`${RIGHT} lg:!z-[35]`}>
              {sheet === "layers" ? <LayersSheet onLegend={() => setSheet("legend")} /> : <LegendPanel />}
            </MapPanel>
          )}

          <div className={`absolute bottom-[84px] end-2 z-10 lg:bottom-[88px] lg:end-3 ${chatWindows > 0 ? "lg:hidden" : ""}`}>
            <ZoomButtons />
          </div>

          {/* Rose des vents : visible quand un panache se lit en relief ou en lecture animée. */}
          <WindRose />
        </div>

        <MapCanvas
          home={home}
          bare
          dock={
            <>
              <MeasureCard />
              <Dock tools={tools} />
            </>
          }
        />
        <PlacePostModal />
      </div>
    </section>
  );
}
