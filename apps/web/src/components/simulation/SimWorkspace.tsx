"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Dock, MeasureCard, type DockTool } from "@/components/map/ops/Dock";
import { LayerChips } from "@/components/map/ops/LayerChips";
import { LayersSheet } from "@/components/map/ops/LayersSheet";
import { MapSearch } from "@/components/map/ops/MapSearch";
import { PlaceCard, usePlacePin } from "@/components/map/ops/PlaceCard";
import { ViewButtons, ZoomButtons } from "@/components/map/ops/ViewControls";
import { PinIcon } from "@/components/map/PinIcon";
import { ChromeNote } from "@/components/map/parts/chrome";
import { LegendPanel } from "@/components/map/parts/LegendPanel";
import { MapCanvas } from "@/components/map/parts/MapCanvas";
import { MapPanel, SimBadge } from "@/components/map/parts/Panel";
import { useSelection } from "@/components/map/parts/useSelection";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { MAP_SURFACE } from "@/lib/map/overlay";
import { TILES_AVAILABLE } from "@/lib/map/tiles";
import { useArgos, useDict, useModules } from "@/lib/store";

type Sheet = "layers" | "legend";

/**
 * Le même panneau, placé deux fois par le CSS seul : sous le champ de recherche
 * au bureau, feuille ancrée en bas au doigt (comme sur la carte opérationnelle).
 */
const BOTTOM_SHEET = "absolute inset-x-0 bottom-0 z-[45] max-h-[max(45%,min(52dvh,calc(100%_-_124px)))] rounded-t-2xl border-x-0 border-b-0 lg:inset-x-auto lg:bottom-auto lg:z-20 lg:rounded-2xl lg:border";
const LEFT = `${BOTTOM_SHEET} lg:start-3 lg:top-[68px] lg:w-[392px] lg:max-h-[calc(100%-84px)]`;
const RIGHT = `${BOTTOM_SHEET} lg:end-[62px] lg:top-3 lg:w-[330px] lg:max-h-[calc(100%-96px)]`;

/**
 * L'espace de modélisation : un modèle se joue sur la carte, dans le même
 * habillage que la carte opérationnelle (ADR 0101).
 *
 * La carte occupe l'écran. En haut, la recherche et ce qui se voit ; au milieu
 * du bas, le modèle et la mesure. À gauche, UN panneau : celui du modèle, ou
 * la fiche de ce qu'on choisit sur la carte. La carte dit en permanence que ce
 * qu'elle montre du modèle est calculé, pas observé.
 */
export function SimWorkspace({
  title,
  icon,
  note,
  observed = false,
  armed = false,
  onDisarm,
  children,
}: {
  /** Le nom du modèle : titre du panneau et bouton de la barre d'outils. */
  title: string;
  icon: string;
  /** Ce que la carte montre de calculé, dit en une ligne. */
  note: string;
  /** L'écran suit du réel (le trafic aérien) : rien n'y porte la marque « Simulation », la ligne dit seulement ce qui est estimé. */
  observed?: boolean;
  /** La carte attend un clic du modèle (un point à poser) : au doigt, la feuille se replie pour la laisser voir. */
  armed?: boolean;
  onDisarm?: () => void;
  /** Le panneau du modèle. */
  children: ReactNode;
}) {
  const t = useDict();
  const c = useModules().carte;
  const selMarker = useArgos((s) => s.selMarker);
  const mapPoint = useArgos((s) => s.mapPoint);
  const clearSelection = useArgos((s) => s.clearSelection);
  const chatWindows = useArgos((s) => s.chatOpen.length);
  const measuring = useArgos((s) => s.measure.on);
  const setMeasure = useArgos((s) => s.setMeasure);
  const sel = useSelection();
  const pin = usePlacePin();
  const placed = sel !== null || mapPoint !== null;

  const [full, setFull] = useState(false);
  /** Le panneau du modèle : ouvert d'entrée, c'est pour lui qu'on vient. */
  const [open, setOpen] = useState(true);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  /** Au doigt : la feuille est repliée, on regarde la carte ; le panneau reste ouvert derrière son bouton. */
  const [folded, setFolded] = useState(false);
  const panelRef = useRef<HTMLElement | null>(null);
  const pageRef = useRef<HTMLElement | null>(null);

  // Modéliser se fait sur le plan, où les noms et les côtes se lisent.
  const openOnBase = useArgos((s) => s.openOnBase);
  useLayoutEffect(() => openOnBase(false), [openOnBase]);

  // Quitter l'espace rend les clics de la carte : ni mesure, ni point attendu.
  const disarm = useRef(onDisarm);
  disarm.current = onDisarm;
  useEffect(
    () => () => {
      useArgos.getState().setMeasure(() => ({ on: false, pts: [], route: null }));
      disarm.current?.();
    },
    [],
  );

  useEffect(() => {
    if (armed) setFolded(true);
  }, [armed]);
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
      if (armed) onDisarm?.();
      else if (st.measure.on) st.setMeasure(() => ({ on: false, pts: [], route: null }));
      else if (st.selMarker || st.mapPoint) st.clearSelection();
      else if (sheet) setSheet(null);
      else if (full) setFull(false);
    };
    const page = pageRef.current;
    page?.addEventListener("keydown", onKey);
    return () => page?.removeEventListener("keydown", onKey);
  }, [sheet, full, armed, onDisarm]);

  const showModel = () => {
    clearSelection();
    setMeasure(() => ({ on: false, pts: [], route: null }));
    setOpen(true);
    setFolded(false);
    setSheet(null);
    requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
  };
  const closeModel = () => {
    setOpen(false);
    pageRef.current?.querySelector<HTMLButtonElement>('[data-tool="model"]')?.focus({ preventScroll: true });
  };

  const tools: DockTool[] = [
    { key: "model", icon, label: title, on: open && !placed, onPick: () => (open && !placed ? closeModel() : showModel()) },
    {
      key: "measure",
      icon: UI_ICONS.ruler,
      label: c.dock_measure,
      on: measuring,
      onPick: () => {
        if (!measuring) {
          onDisarm?.();
          setFolded(true);
        }
        clearSelection();
        setMeasure(() => ({ on: !measuring, pts: [], route: null }));
      },
    },
  ];

  const modelPanel = open && !placed;
  const place = placed ? (sel?.titre ?? mapPoint?.label ?? c.place_point) : "";
  const hide = folded ? "max-lg:hidden" : "";
  const frame = full ? "fixed inset-x-0 bottom-0 top-[var(--bandeau)] z-[45]" : "relative h-full min-h-0 flex-1";

  return (
    <section ref={pageRef} aria-label={title} className={`carte-page flex flex-col ${frame} ${modelPanel || placed ? "carte-panneau-ouvert" : ""}`}>
      <div className="relative min-h-0 flex-1">
        {/* L'habillage précède la carte dans le document : au clavier, on l'atteint avant le canevas. */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-x-2 top-2 z-30 flex flex-col gap-2 lg:inset-x-3 lg:top-3">
            <div className="flex items-start gap-2">
              <MapSearch />
              <div className="hidden min-w-0 flex-1 lg:flex lg:pt-1">
                <LayerChips />
              </div>
              <ViewButtons
                layersOpen={sheet !== null}
                onLayers={() => {
                  setFolded(false);
                  setSheet((s) => (s ? null : "layers"));
                }}
                full={full}
                onFull={() => setFull((v) => !v)}
              />
            </div>
            <div className="lg:hidden">
              <LayerChips />
            </div>
            {/* Les avis : ce qui est calculé, un point attendu au doigt, l'absence de fond de carte. */}
            {/* Au bureau ils se rangent sous les pastilles, au bord du panneau : le milieu de la carte reste à la carte. */}
            <div className="flex flex-col items-start gap-1.5 lg:absolute lg:start-[400px] lg:top-[50px] lg:max-w-[calc(100%-470px)]">
              <div className={`pointer-events-auto flex max-w-full items-center gap-2 rounded-xl px-3 py-1.5 ${MAP_SURFACE}`}>
                {observed ? <Icon path={UI_ICONS.info} size={14} className="shrink-0 text-fg-3" /> : <SimBadge label={c.sim_chip} />}
                <span className="min-w-0 text-[12px] font-medium text-fg-2">{note}</span>
              </div>
              {armed && folded && (
                <div role="status" className={`pointer-events-auto flex max-w-full items-center gap-1 rounded-xl py-1 pe-1 ps-3 lg:hidden ${MAP_SURFACE}`}>
                  <Icon path={UI_ICONS.target} size={15} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 ps-1 text-[12.5px] font-medium text-fg">{t.sim_picking}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onDisarm?.();
                      setFolded(false);
                    }}
                    title={c.sim_cancel_pick}
                    aria-label={c.sim_cancel_pick}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg"
                  >
                    <Icon path={UI_ICONS.close} size={15} strokeWidth={2} />
                  </button>
                </div>
              )}
              {!TILES_AVAILABLE && <ChromeNote icon={UI_ICONS.shield}>{t.map_tiles_none}</ChromeNote>}
            </div>
          </div>

          {/* À gauche : la fiche de ce qui est choisi, sinon le modèle. */}
          {placed ? (
            <MapPanel key={`place-${selMarker?.kind}-${selMarker?.id ?? mapPoint?.ll.join()}`} title={place} lead={<PinIcon spec={pin} size={26} />} onClose={clearSelection} closeLabel={c.deselect} onFold={() => setFolded(true)} className={`${LEFT} ${hide}`}>
              <PlaceCard sel={sel} />
            </MapPanel>
          ) : (
            open && (
              <MapPanel panelRef={panelRef} title={title} icon={icon} badge={observed ? undefined : <SimBadge label={c.sim_chip} />} onClose={closeModel} onFold={() => setFolded(true)} className={`${LEFT} ${hide}`}>
                {children}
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
        </div>

        <MapCanvas
          bare
          dock={
            <>
              <MeasureCard />
              <Dock tools={tools} />
            </>
          }
        />
      </div>
    </section>
  );
}
