"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { labelValue } from "@/lib/i18n/format";
import { TILES_AVAILABLE } from "@/lib/map/tiles";
import { MAP_BTN_ON, MAP_SURFACE, MAP_WELL } from "@/lib/map/overlay";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { UI_ICONS, TYPE_ICONS } from "@/lib/icons";
import { canEditMap } from "@/lib/roles";
import { mayRead } from "@/lib/permissions";
import { isPlumeCandidate } from "@/lib/derive";
import { AircraftPanel } from "@/components/map/AircraftPanel";
import { PlacePostModal } from "@/components/map/PlacePostModal";
import { PostToolbox } from "@/components/map/PostToolbox";
import { TracingCard, TracingGestures } from "@/components/tracings/TracingCard";
import { TracingStatus } from "@/components/tracings/TracingStatus";
import { TracingsPanel } from "@/components/tracings/TracingsPanel";
import { WindRose } from "@/components/map/WindRose";
import { MapCanvas } from "@/components/map/parts/MapCanvas";
import { MapPanel, PanelBody, PanelFooter, SimBadge } from "@/components/map/parts/Panel";
import { ChromeButton, ChromeNote, Segments, ToolRail, type RailTool } from "@/components/map/parts/chrome";
import { FirePanel } from "@/components/map/parts/FirePanel";
import { FloodPanel } from "@/components/map/parts/FloodPanel";
import { LayersPanel } from "@/components/map/parts/LayersPanel";
import { LegendPanel } from "@/components/map/parts/LegendPanel";
import { NrbcPanel } from "@/components/map/parts/NrbcPanel";
import { useEtroit } from "@/components/map/parts/useEtroit";
import { useSelection } from "@/components/map/parts/useSelection";
import { useHomeDescent } from "@/components/map/parts/homeDescent";
import { SideMark } from "@/components/console/SideMark";

/** Les panneaux du rail d'outils ; un simulateur ouvre le sien d'entrée. */
export type MapPanelKey = "layers" | "air" | "legend" | "nrbc" | "edit" | "flood" | "fire" | "trace";

/** Une entrée du rail : un outil, ou — sous `lg` — la fiche de l'élément sélectionné. */
type RailKey = MapPanelKey | "selection";

/**
 * Le MÊME panneau, placé deux fois par le CSS seul : feuille ancrée en bas de
 * la carte sous `lg`, bulle flottante au-delà. La feuille passe devant les
 * boutons flottants de la coquille (`z-40`) — sinon ils se posent au milieu de
 * son contenu — et reste sous les modales (`z-50`). Elle ne prend pas la
 * moitié de l'écran — la carte doit rester lisible au-dessus d'elle — et ne
 * monte jamais jusqu'à la rangée de commandes du haut de la carte ni à l'avis
 * posé dessous.
 */
const FEUILLE =
  "absolute inset-x-0 bottom-0 z-[45] max-h-[max(45%,min(48dvh,calc(100%_-_116px)))] rounded-t-2xl border-x-0 border-b-0 lg:inset-x-auto lg:bottom-auto lg:z-20 lg:rounded-xl lg:border";

/**
 * La carte opérationnelle et ses panneaux. C'est le MÊME espace de travail qui
 * sert l'écran « Carte opérationnelle » et les simulateurs de la section
 * Simulation : `initialPanel` ouvre alors d'entrée le panneau du simulateur
 * (feux, crues, panache NRBC, suivi aérien) et la carte porte, en permanence,
 * la mention de ce qui y est calculé plutôt qu'observé.
 */
export function MapWorkspace({
  initialPanel = null,
  home = false,
}: {
  initialPanel?: MapPanelKey | null;
  /**
   * La carte sert d'ACCUEIL (`/`) : elle part du globe vu de l'espace tant
   * que la fenêtre des sections est ouverte (`launcherOpen`), puis descend
   * sur le Maroc quand on la referme.
   */
  home?: boolean;
}) {
  const t = useDict();
  const { carte: c, traces } = useModules();
  const etroit = useEtroit();
  const role = useArgos((s) => s.role);
  const permissions = useArgos((s) => s.permissions);
  const incidents = useArgos((s) => s.incidents);
  const selMarker = useArgos((s) => s.selMarker);
  const clearSelection = useArgos((s) => s.clearSelection);
  const map3d = useArgos((s) => s.map3d);
  const mapSat = useArgos((s) => s.mapSat);
  const setMap3d = useArgos((s) => s.setMap3d);
  const setMapSat = useArgos((s) => s.setMapSat);
  const wxLayers = useArgos((s) => s.wxLayers);
  const wxGrid = useArgos((s) => s.wxGrid);
  const chatWindows = useArgos((s) => s.chatOpen.length);
  const floodArming = useArgos((s) => s.floodArming);
  const fireArming = useArgos((s) => s.fireArming);
  const armedPost = useArgos((s) => s.armedPost);
  const setFloodArming = useArgos((s) => s.setFloodArming);
  const setFireArming = useArgos((s) => s.setFireArming);
  const armPost = useArgos((s) => s.armPost);
  const loadTracings = useArgos((s) => s.loadTracings);
  const dessine = useArgos((s) => s.tracingDraft !== null);
  const tracingFor = useArgos((s) => s.tracingFor);
  const openTracingTool = useArgos((s) => s.openTracingTool);
  const setMapCenter = useArgos((s) => s.setMapCenter);
  const plumeIncidentId = useArgos((s) => s.plumeIncidentId);
  const hidePlume = useArgos((s) => s.hidePlume);
  // Accueil, fenêtre des sections ouverte : la carte n'est que le globe sous
  // la fenêtre — son habillage s'efface et ne prend ni clic ni focus. Il ne
  // revient qu'au terme de la descente sur le pays : des outils qui
  // apparaissent pendant le vol se poseraient sur une Terre encore lointaine.
  const launcherOpen = useArgos((s) => s.launcherOpen);
  const descente = useHomeDescent();
  const voile = home && (launcherOpen || descente);
  const sel = useSelection();
  /** Le tracé sélectionné a-t-il un geste pour ce compte ? Sinon, pas de pied de fiche vide. */
  const traceActs = useArgos((s) => Boolean(sel?.trace && s.tracingsBoard?.tracings.some((t) => t.id === sel.trace && t.may.length > 0)));

  const [full, setFull] = useState(false);
  /** Panneau d'outil ouvert — un seul à la fois, fermé par défaut. */
  const [openPanel, setOpenPanel] = useState<MapPanelKey | null>(initialPanel);
  /** Sous `lg`, il n'y a qu'une feuille : elle montre l'outil ouvert OU la fiche de sélection. */
  const [vueFeuille, setVueFeuille] = useState<"outil" | "selection">("outil");
  /** Feuille repliée (sous `lg`) : la carte d'abord, le panneau reste ouvert derrière son bouton. */
  const [pliee, setPliee] = useState(false);
  /** Sous `lg`, les commandes de vue (relief, fond, plein écran) se rangent derrière le bouton « Plus ». */
  const [plus, setPlus] = useState(false);
  const plusId = useId();

  // Le focus suit le panneau d'outil : ouvert depuis le rail, il le reçoit ;
  // fermé, il le rend au bouton du rail qui l'avait ouvert.
  const railRef = useRef<HTMLDivElement | null>(null);
  const panneauRef = useRef<HTMLElement | null>(null);
  const focusDemande = useRef(false);

  // Sous lg, la sélection vit dans la feuille du bas, qui se replie quand une
  // bulle de conversation s'ouvre — c'est depuis elle qu'on vient de presser
  // « Contacter ». Au bureau, c'est le panneau de sélection qui se borne
  // (voir plus bas) : la bulle s'ouvre au niveau des têtes, il s'écarte.
  useEffect(() => {
    if (chatWindows > 0) setPliee(true);
  }, [chatWindows]);

  // La carte attend un clic (point de départ d'un simulateur, pose d'un
  // poste) : sous lg, la feuille se replie pour la laisser voir — c'est depuis
  // elle qu'on vient d'armer le geste — et revient une fois le point posé.
  const armement = floodArming || fireArming || armedPost !== null;
  const plieeParArmement = useRef(false);
  useEffect(() => {
    if (armement) {
      plieeParArmement.current = true;
      setPliee(true);
    } else if (plieeParArmement.current) {
      plieeParArmement.current = false;
      setPliee(false);
    }
  }, [armement]);

  // Les périmètres, barrages et itinéraires se lisent avec la carte ; un
  // changement fait ailleurs arrive ensuite par le direct.
  useEffect(() => {
    void loadTracings();
  }, [loadTracings, permissions]);

  // « Tracer sur la carte », demandé depuis la fiche d'un incident : l'outil
  // s'ouvre sur son lieu, et cette opération est proposée.
  const [traceIncident, setTraceIncident] = useState<string | null>(null);
  useEffect(() => {
    if (!tracingFor) return;
    setTraceIncident(tracingFor);
    openTracingTool(null);
    clearSelection();
    setOpenPanel("trace");
    setVueFeuille("outil");
    setPliee(false);
    const ll = useArgos.getState().incidents.find((i) => i.id === tracingFor)?.ll;
    if (ll) setMapCenter(ll, 11.5);
  }, [tracingFor, openTracingTool, clearSelection, setMapCenter]);

  // Un dessin commence (nouveau, ou la forme d'un tracé reprise depuis sa
  // fiche) : son panneau s'ouvre. Au doigt, il se replie : on dessine sur la
  // carte, et la pastille du haut ramène au panneau.
  const dessinait = useRef(dessine);
  useEffect(() => {
    if (dessine === dessinait.current) return;
    dessinait.current = dessine;
    if (dessine) {
      setOpenPanel("trace");
      setVueFeuille("outil");
    }
    setPliee(dessine);
  }, [dessine]);

  /** Incidents chimiques actifs : rendent le bouton NRBC découvrable depuis la carte. */
  const nrbcIncidents = useMemo(() => incidents.filter(isPlumeCandidate), [incidents]);

  // L'opérateur arrive depuis « Voir le panache » : le panneau s'ouvre seul
  // (et se referme si la couche est éteinte pendant qu'il est affiché).
  // Venu du simulateur NRBC, le panneau reste ouvert sans panache : c'est lui
  // qui liste les incidents chimiques à simuler.
  const ouvert = useRef(openPanel);
  useEffect(() => {
    ouvert.current = openPanel;
  }, [openPanel]);
  // Un simulateur ouvert sur son propre panneau (feux, crues, trafic aérien) le
  // garde : un panache resté affiché d'une visite précédente ne le remplace
  // pas. Seul un panache demandé une fois l'écran ouvert amène le panneau NRBC.
  const panacheConnu = useRef(initialPanel && initialPanel !== "nrbc" ? plumeIncidentId : null);
  useEffect(() => {
    if (plumeIncidentId) {
      if (panacheConnu.current === plumeIncidentId) return;
      panacheConnu.current = plumeIncidentId;
      // Panache demandé depuis une fiche d'incident : au doigt, on vient VOIR
      // la carte — la feuille reste repliée, la pastille du panache y mène.
      if (ouvert.current !== "nrbc") setPliee(true);
      setOpenPanel("nrbc");
    } else {
      panacheConnu.current = null;
      setOpenPanel((o) => (o === "nrbc" && initialPanel !== "nrbc" ? null : o));
    }
  }, [plumeIncidentId, initialPanel]);

  // Échap quitte le plein écran.
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  // Toucher un marqueur doit montrer son détail : la feuille passe sur la
  // fiche, et rend la place à l'outil ouvert dès que la sélection est levée
  // (sinon l'opérateur garde une feuille vide en travers de la carte).
  useEffect(() => {
    if (selMarker) {
      setVueFeuille("selection");
      setPliee(false);
    } else {
      setVueFeuille("outil");
    }
  }, [selMarker]);

  // ---- ce que la feuille montre (sous lg) ----
  const ficheEnFeuille = sel !== null && vueFeuille === "selection";
  const feuille: RailKey | null = pliee ? null : ficheEnFeuille ? "selection" : openPanel;
  /** Le panneau d'outil est-il sous les yeux ? Au bureau, toujours ; au doigt, s'il tient la feuille. */
  const outilVisible = (k: MapPanelKey) => openPanel === k && (!etroit || feuille === k);

  const choisir = (k: RailKey) => {
    if (k === "selection") {
      // Second appui : la fiche se replie, la sélection reste.
      setPliee(feuille === "selection");
      setVueFeuille("selection");
      return;
    }
    const ouvre = !outilVisible(k);
    focusDemande.current = ouvre;
    setOpenPanel(ouvre ? k : null);
    setVueFeuille("outil");
    setPliee(false);
  };

  // Le panneau qu'on vient d'ouvrir depuis le rail reçoit le focus : le clavier
  // et le lecteur d'écran y sont, sans avoir à traverser le reste du rail. Un
  // panneau ouvert d'office (simulateur, panache demandé ailleurs) ne le prend pas.
  useEffect(() => {
    if (!focusDemande.current) return;
    focusDemande.current = false;
    panneauRef.current?.focus({ preventScroll: true });
  }, [openPanel, pliee, vueFeuille]);

  /** Ferme le panneau d'outil et rend le focus à son bouton du rail. */
  const fermerOutil = () => {
    const k = openPanel;
    setOpenPanel(null);
    setTraceIncident(null);
    if (k) railRef.current?.querySelector<HTMLButtonElement>(`[data-tool="${k}"]`)?.focus({ preventScroll: true });
  };

  const OUTILS: Record<MapPanelKey, { icon: string; label: string }> = {
    layers: { icon: UI_ICONS.layers, label: t.layers },
    air: { icon: UI_ICONS.plane, label: t.acft_panel },
    legend: { icon: UI_ICONS.legend, label: t.legend },
    // Crues : prévisions Flood Hub et simulateur d'inondation (ADR 0010).
    flood: { icon: TYPE_ICONS.flood, label: t.flood_panel },
    // Feux de forêt : simulateur de propagation du front (ADR 0011).
    fire: { icon: TYPE_ICONS.wildfire, label: t.fire_panel },
    edit: { icon: UI_ICONS.edit, label: t.map_edit_mode },
    nrbc: { icon: UI_ICONS.nrbc, label: t.nrbc_panel },
    // Périmètres, barrages et itinéraires de la conduite (ADR 0057).
    trace: { icon: UI_ICONS.outline, label: traces.tool },
  };
  // Un outil dont le serveur refuserait la lecture n'est pas proposé : le
  // suivi aérien (`aviation:view`), le panache (`nrbc:view`). Les simulateurs
  // de crue et de feu, calculés sur le poste, restent à qui voit la carte.
  const cles: MapPanelKey[] = ["layers"];
  if (mayRead(permissions, "tracings:view")) cles.push("trace");
  if (mayRead(permissions, "aviation:view")) cles.push("air");
  cles.push("legend", "flood", "fire");
  // Le mode édition n'existe que pour qui peut poser un poste : l'API le
  // refuserait de toute façon aux autres.
  if (canEditMap(role)) cles.push("edit");
  // Le bouton NRBC existe dès qu'un incident chimique est en cours (ou qu'un
  // panache est déjà affiché) : la capacité se découvre depuis la carte, sans
  // passer par la fiche incident.
  if (mayRead(permissions, "nrbc:view") && (plumeIncidentId || nrbcIncidents.length > 0 || initialPanel === "nrbc")) cles.push("nrbc");
  const outils: RailTool<RailKey>[] = cles.map((k) => ({ key: k, ...OUTILS[k] }));
  // Au doigt, la fiche de sélection partage la feuille avec les outils : elle a son bouton.
  if (sel) outils.push({ key: "selection", icon: UI_ICONS.target, label: labelValue(t, c.selection, sel.titre), className: "lg:hidden" });

  // Un écran de simulation dit ce qui, sur cette carte, est calculé.
  const noteSim =
    initialPanel === "fire" ? c.sim_note_fire : initialPanel === "flood" ? c.sim_note_flood : initialPanel === "nrbc" ? c.sim_note_nrbc : initialPanel === "air" ? c.sim_note_air : null;

  // La ligne de temps météo occupe le bas de la carte, côté départ : le
  // panneau d'outil s'arrête au-dessus d'elle plutôt que de la recouvrir.
  const frise = (wxLayers.temp || wxLayers.wind || wxLayers.precip) && wxGrid !== null && wxGrid.times.length > 1;

  const desarmer = () => {
    if (floodArming) setFloodArming(false);
    if (fireArming) setFireArming(false);
    if (armedPost) armPost(null);
  };

  // La carte est un écran « plein cadre » (`bleed` dans lib/nav.ts) : la
  // coquille ne lui met ni marge ni en-tête, elle prend toute la surface. En
  // plein écran, elle couvre la coquille mais reste sous les modales. Hors
  // plein écran, le cadre ne doit PAS former de contexte d'empilement (ni
  // animation, ni transformation) : la feuille des panneaux ne pourrait plus
  // passer devant les boutons flottants de la coquille.
  const cadre = full ? "fixed inset-x-0 bottom-0 top-[var(--bandeau)] z-[45]" : "relative h-full min-h-0 flex-1";

  return (
    <section aria-label={c.title} className={`carte-page flex flex-col ${cadre}`}>
      {noteSim && (
        <p role="note" className="relative z-20 flex shrink-0 items-center gap-2.5 border-b border-sec/40 bg-surface px-3 py-1.5 text-[12px] leading-snug text-fg-2 lg:px-4">
          <SimBadge label={c.sim_chip} />
          <span className="min-w-0">{noteSim}</span>
        </p>
      )}

      <div className="relative min-h-0 flex-1">
        {/* Surcouches : tout ce qui flotte sur la carte. Elles précèdent la
            carte dans le document — au clavier, on atteint les outils et leur
            panneau avant le canevas — et chacune porte son rang d'empilement :
            le conteneur n'en fixe pas, la feuille doit pouvoir passer devant
            les boutons flottants de la coquille. */}
        {/* Le voile de l'accueil passe par l'opacité : à 1, elle ne forme pas de
            contexte d'empilement, la feuille garde son rang sur la coquille. */}
        <div
          inert={voile}
          className={`pointer-events-none absolute inset-0 transition-opacity duration-150 motion-reduce:transition-none ${voile ? "opacity-0" : ""}`}
        >
          {/* Rail d'outils : colonne au bord de départ (≥ lg), rangée en haut de la carte en dessous.
              Sous lg, c'est la SEULE rangée de commandes : le bouton « Plus » range les commandes
              de vue, pour laisser la carte visible. */}
          <div ref={railRef} className="absolute start-2 top-2 z-20 flex max-w-[calc(100%-1rem)] items-start gap-1.5 lg:start-3 lg:top-3">
            <ToolRail
              label={c.tools}
              tools={outils}
              active={etroit ? feuille : openPanel}
              folded={etroit && openPanel !== null && feuille !== openPanel ? openPanel : null}
              onPick={choisir}
            />
            <button
              type="button"
              onClick={() => setPlus((p) => !p)}
              aria-expanded={plus}
              aria-controls={plusId}
              title={c.more_menu}
              className={`pointer-events-auto relative box-content flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold transition-colors duration-150 lg:hidden ${MAP_SURFACE} ${
                plus ? `${MAP_BTN_ON} !border-accent` : "text-fg-2 hover:bg-surface-3 hover:text-fg"
              }`}
            >
              {c.more}
              <Icon path={UI_ICONS.caretDown} size={11} strokeWidth={2.4} className={`transition-transform motion-reduce:transition-none ${plus ? "rotate-180" : ""}`} />
              {/* Relief ou plein écran actifs derrière le bouton fermé : un point le rappelle. */}
              {!plus && (map3d || full) && <span aria-hidden="true" className="absolute end-1 top-1 h-2 w-2 rounded-full bg-accent-fill ring-2 ring-surface" />}
            </button>
          </div>

          {/* Panneau de l'outil ouvert. `key` rejoue l'ouverture à chaque changement d'outil. */}
          {openPanel && (
            <MapPanel
              key={openPanel}
              title={OUTILS[openPanel].label}
              icon={OUTILS[openPanel].icon}
              badge={openPanel === "fire" || openPanel === "nrbc" ? <SimBadge label={c.sim_chip} /> : undefined}
              onClose={fermerOutil}
              onFold={() => setPliee(true)}
              panelRef={panneauRef}
              className={`${FEUILLE} lg:start-[62px] lg:top-3 lg:w-[340px] ${frise ? "lg:max-h-[calc(100%-250px)]" : "lg:max-h-[calc(100%-124px)]"} ${
                pliee || ficheEnFeuille ? "max-lg:hidden" : ""
              }`}
            >
              {openPanel === "layers" ? (
                <LayersPanel />
              ) : openPanel === "air" ? (
                <AircraftPanel />
              ) : openPanel === "legend" ? (
                <LegendPanel />
              ) : openPanel === "flood" ? (
                <FloodPanel defaultView={initialPanel === "flood" ? "sim" : "feed"} />
              ) : openPanel === "fire" ? (
                <FirePanel />
              ) : openPanel === "trace" ? (
                <TracingsPanel incidentId={traceIncident ?? undefined} onDone={() => setTraceIncident(null)} />
              ) : openPanel === "edit" ? (
                <PostToolbox />
              ) : (
                <NrbcPanel />
              )}
            </MapPanel>
          )}

          {/* Bord de fin : commandes de vue, avis de la carte, puis fiche de
              l'élément sélectionné. Au bureau, la colonne s'arrête au-dessus
              des commandes natives — et plus haut encore quand une bulle de
              conversation est ouverte : elle monte jusqu'à 532 px du bas, la
              fiche défile plutôt que de passer dessous. */}
          <div className={`lg:absolute lg:end-3 lg:top-3 lg:z-20 lg:flex lg:w-[340px] lg:flex-col lg:items-end lg:gap-2 ${chatWindows > 0 ? "lg:bottom-[544px]" : "lg:bottom-[288px]"}`}>
            {/* Sous lg : une pile sous la rangée du rail. Au bureau, ses éléments sont ceux de la
                colonne elle-même (`contents`) : absents, ils n'y laissent aucun vide. */}
            <div className="absolute inset-x-2 top-[60px] z-20 flex flex-col items-start gap-1.5 lg:contents">
              {/* Commandes de vue : relief, fond de carte, plein écran. Toujours là au bureau ;
                  sous lg, ouvertes par le bouton « Plus » du rail. */}
              <div
                id={plusId}
                role="group"
                aria-label={c.more_menu}
                className={`${plus ? "flex" : "hidden"} max-w-full shrink-0 flex-wrap items-start gap-1.5 lg:flex lg:justify-end lg:gap-2`}
              >
                <Segments
                  label={c.view_group}
                  value={map3d ? "3d" : "2d"}
                  onChange={(v) => setMap3d(v === "3d")}
                  options={[
                    { value: "2d", label: c.view_2d, hint: c.view_2d_hint },
                    { value: "3d", label: c.view_3d, hint: c.view_3d_hint },
                  ]}
                />
                <Segments
                  label={c.basemap}
                  value={mapSat ? "sat" : "plan"}
                  onChange={(v) => setMapSat(v === "sat")}
                  options={[
                    { value: "sat", label: t.base_sat },
                    { value: "plan", label: t.base_plan },
                  ]}
                />
                <ChromeButton label={full ? t.wz_exit_full : t.wz_fullscreen} icon={full ? UI_ICONS.close : UI_ICONS.expand} active={full} onClick={() => setFull((f) => !f)} />
              </div>

              {/* Un panache affiché sans son panneau sous les yeux garde sa mention
                  d'honnêteté — un gabarit n'est jamais montré comme une mesure —
                  avec l'accès à ses réglages et son extinction. */}
              {plumeIncidentId && !outilVisible("nrbc") && (
                <div className={`pointer-events-auto flex max-w-full items-center gap-1 rounded-xl py-1 pe-1 ps-3 ${MAP_SURFACE}`}>
                  <Icon path={UI_ICONS.nrbc} size={15} className="shrink-0 text-amber-800 dark:text-amber-400" />
                  <span className="min-w-0 flex-1 truncate ps-1 text-[12px] font-semibold text-amber-800 dark:text-amber-400">{t.nrbc_estimate}</span>
                  <button
                    type="button"
                    onClick={() => choisir("nrbc")}
                    title={t.nrbc_panel}
                    aria-label={t.nrbc_panel}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg lg:h-8 lg:w-8"
                  >
                    <Icon path={UI_ICONS.sliders} size={15} strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={hidePlume}
                    title={c.nrbc_hide}
                    aria-label={c.nrbc_hide}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg lg:h-8 lg:w-8"
                  >
                    <Icon path={UI_ICONS.close} size={15} strokeWidth={2} />
                  </button>
                </div>
              )}

              {/* La carte attend un clic. Au bureau le panneau, resté ouvert, le
                  dit déjà ; au doigt la feuille s'est repliée — la consigne suit. */}
              {armement && (
                <div role="status" className={`pointer-events-auto flex max-w-full items-center gap-1 rounded-xl py-1 pe-1 ps-3 lg:hidden ${MAP_SURFACE}`}>
                  <Icon path={UI_ICONS.target} size={15} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 ps-1 text-[12.5px] font-medium text-fg">{armedPost ? t.map_edit_armed : t.sim_picking}</span>
                  <button
                    type="button"
                    onClick={desarmer}
                    title={c.sim_cancel_pick}
                    aria-label={c.sim_cancel_pick}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg"
                  >
                    <Icon path={UI_ICONS.close} size={15} strokeWidth={2} />
                  </button>
                </div>
              )}

              {/* Un dessin en cours, son panneau replié : combien de points, et le retour au panneau. */}
              {dessine && openPanel === "trace" && !outilVisible("trace") && (
                <TracingStatus
                  onOpen={() => {
                    setVueFeuille("outil");
                    setPliee(false);
                  }}
                />
              )}

              {/* AUCUN fond de carte configuré : la carte est vide, et il faut le
                  dire — sans ce message, un opérateur croit à une zone sans donnée.
                  L'origine du fond (externe ou souverain) n'est pas signalée à
                  l'écran ; elle est figée à la construction (`NEXT_PUBLIC_MAP_TILES`,
                  ADR 0014). */}
              {!TILES_AVAILABLE && <ChromeNote icon={UI_ICONS.shield}>{t.map_tiles_none}</ChromeNote>}
            </div>

            {sel && (
              <MapPanel
                title={sel.titre}
                icon={UI_ICONS.target}
                onClose={clearSelection}
                closeLabel={c.deselect}
                onFold={() => setPliee(true)}
                className={`${FEUILLE} lg:static lg:max-h-full lg:min-h-[200px] lg:w-full ${pliee || !ficheEnFeuille ? "max-lg:hidden" : ""}`}
              >
                <PanelBody>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Badge type={sel.badgeType} label={sel.badgeLabel} />
                    {sel.side && <SideMark side={sel.side} />}
                    {/* Ville, région, intitulé d'incident : du texte de données, qui garde son sens de lecture. */}
                    <bdi className="min-w-0 text-fg-2">{sel.sub}</bdi>
                  </div>
                  <dl className={`divide-y divide-line ${MAP_WELL}`}>
                    {sel.lines.map((ln, i) => (
                      <div key={`${i}-${ln.k}`} className="flex items-baseline justify-between gap-3 px-2.5 py-1.5">
                        <dt className="min-w-0 text-fg-2">{ln.k}</dt>
                        <dd className="min-w-0 text-end font-semibold text-fg">
                          {ln.href ? (
                            <Link href={ln.href} onClick={clearSelection} className="underline decoration-line underline-offset-4 hover:decoration-current">
                              <bdi>{ln.v}</bdi>
                            </Link>
                          ) : (
                            <bdi>{ln.v}</bdi>
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {sel.trace && <TracingCard id={sel.trace} />}
                  {sel.responsible && <ResponsibleCard {...sel.responsible} hideIfNone={sel.responsible.kind === "hospital"} />}
                </PanelBody>
                {(sel.action || sel.remove || traceActs) && (
                  <PanelFooter>
                    {sel.trace && <TracingGestures key={sel.trace} id={sel.trace} />}
                    {sel.action && (
                      <button type="button" className="btn-secondaire min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={sel.action}>
                        {t.view}
                      </button>
                    )}
                    {sel.remove && (
                      <button type="button" className="btn-danger min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={sel.remove}>
                        {t.post_remove}
                      </button>
                    )}
                  </PanelFooter>
                )}
              </MapPanel>
            )}
          </div>

          {/* Rose des vents : visible dès que le relief est actif ou que la lecture
              animée tourne — c'est là que le panneau NRBC est replié et que la
              dérive de la fumée a besoin d'être expliquée. */}
          <WindRose />
        </div>

        <MapCanvas home={home} />
        <PlacePostModal />
      </div>
    </section>
  );
}
