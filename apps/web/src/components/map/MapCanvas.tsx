"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "@/components/map/globe.css";
import { useArgos, useDict, useModules } from "@/lib/store";
import { POST_DRAG_MIME, parsePostPick } from "@/lib/posts";
import { FLUX } from "@/lib/i18n/flux";
import { useCan } from "@/lib/usePermissions";
import { mayRead } from "@/lib/permissions";
import { GLOBE_MAP_STYLE } from "@/lib/map/style";
import { GLOBE_SPACE, MARKERS_MIN_ZOOM, NATIONAL_VIEW, NO_INSET } from "@/lib/map/globe";
import { lngLatOnPlanet } from "@/components/map/parts/surface";
import { TILES_MODE } from "@/lib/map/tiles";
import { installPlanStyle, loadPlanStyle } from "@/lib/map/plan";
import { routeThrough, type RouteResult } from "@/lib/map/routing";
import { MAP_BTN_ON, MAP_SURFACE } from "@/lib/map/overlay";
import { unitsInPlace } from "@/lib/engagements";
import { fieldLL } from "@/lib/map/markers";
import { publishMapCenter } from "@/lib/map/vue";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { WeatherPopup } from "@/components/flux/WeatherPopup";
import { cityName, nearestCity } from "@/lib/map/cities";
import { demElevation, demZoomFor } from "@/lib/map/canvas/dem";
import { WX_GRADIENT, WX_T_MAX, WX_T_MIN, wxDays, wxFmtTime } from "@/lib/map/canvas/weather-raster";
import { ACFT_POLL_MS, ACFT_FRAME_MS } from "@/lib/map/canvas/weather-render";
import { apply3d, applyBase, terrainFollower } from "@/components/map/layers/base";
import { MarkersRuntime, setupRoutesLayer, syncMarkers } from "@/components/map/layers/markers";
import { initialCamera, useHomeCamera } from "@/components/map/parts/useHomeCamera";
import { useHomeDescent } from "@/components/map/parts/homeDescent";
import { SituationLabel } from "@/components/map/parts/SituationLabel";
import { mapLocale } from "@/components/map/parts/mapLocale";
import { dropAircraft, renderAircraft, type AircraftRegistry } from "@/components/map/layers/aircraft";
import { pulseQuakes, quakePopup, setupQuakeLayers, syncQuakes } from "@/components/map/layers/quakes";
import { applyMissions, setupMissionLayers } from "@/components/map/layers/missions";
import { drawMeasure, setupMeasureLayer } from "@/components/map/layers/measure";
import { PlumeRuntime, applyPlume, playPlume, setupPlumeLayers } from "@/components/map/layers/plume";
import {
  FloodRuntime,
  applyFloodGauges,
  applyFloodMaps,
  applyFloodSeed,
  applyFloodSim,
  fitFloodExtent,
  focusFloodStart,
  playFlood,
  setupFloodLayers,
} from "@/components/map/layers/floods";
import { FireRuntime, applyFireSeed, applyFireSim, fitFireExtent, focusFireStart, playFire, setupFireLayers } from "@/components/map/layers/fire";
import { applyMorgues, setupMorgueLayers } from "@/components/map/layers/morgues";
import { applyShelters, setupShelterLayers } from "@/components/map/layers/shelters";
import { NAMES_MIN_ZOOM, TracingsRuntime, applyDraft, applyTracings, focusTracing, setupTracingLayers, tracingAt } from "@/components/map/layers/tracings";
import { applyTrackers, setupTrackerLayers, type TrackersRegistry } from "@/components/map/layers/trackers";
import { addPoint, type TracingView } from "@/lib/tracings";
import { TRACKERS_POLL_MS } from "@/lib/tracking/tracker";
import { onTheRoad, shownByConvoy } from "@/lib/transport";
import type { Shelter } from "@/lib/data/modules";
import { applySituationIncidents, applySituationLevel, setupSituationLayers } from "@/components/map/layers/situation";
import {
  WeatherRuntime,
  applyWeatherVisibility,
  loadNationalSeries,
  loadWorldSeries,
  mountWindCanvas,
  renameCities,
  setupWeatherLayers,
  sizeWxsCanvas,
  syncCityVisibility,
  tickWeather,
  weatherAnimating,
} from "@/components/map/layers/weather";
import { sideOfMorgue, sideOfShelter } from "@/lib/sides";
import type { MorgueSite } from "@/lib/types";

/**
 * La carte opérationnelle (MapLibre).
 *
 * Ce composant tient la carte, ses contrôles et la boucle d'animation ; chaque
 * COUCHE vit dans `components/map/layers/` (marqueurs, aéronefs, séismes,
 * ordres en cours, mesure, panache NRBC, météo) sous forme de fonctions
 * impératives qui reçoivent la carte et leur objet d'état — testables et
 * lisibles une par une. Les calculs purs sont dans `lib/map/canvas/`.
 *
 * La carte est un GLOBE (`lib/map/globe.ts`). En mode accueil (`home`), elle
 * part de l'espace à la première ouverture de la session (`useHomeCamera`),
 * l'étiquette de situation posée sur le pays ; son habillage (mesure,
 * position du curseur, commandes natives) s'efface derrière la fenêtre des
 * sections et ne revient qu'au terme de la descente sur le pays.
 */
export function MapCanvas({ home = false }: { home?: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const readyRef = useRef(false);
  const rafRef = useRef<number>(0);
  /** Relance la boucle d'animation (elle s'arrête d'elle-même quand plus rien ne bouge). */
  const relancerRef = useRef<() => void>(() => {});
  // Un objet d'état par couche : ce que le rendu garde entre deux images.
  const markersRt = useRef(new MarkersRuntime());
  const acftRegistry = useRef<AircraftRegistry>(new Map());
  const trackRegistry = useRef<TrackersRegistry>(new Map());
  const plumeRt = useRef(new PlumeRuntime());
  const wxRt = useRef(new WeatherRuntime());
  const floodRt = useRef(new FloodRuntime());
  const fireRt = useRef(new FireRuntime());
  const tracingsRt = useRef(new TracingsRuntime());
  const quakeBound = useRef(false); // handlers hover/clic de la couche séismes posés une fois
  const quakePopupRef = useRef<maplibregl.Popup | null>(null); // bandeau collé au séisme
  const [wxTimeIdx, setWxTimeIdx] = useState(0);
  const [wxPlaying, setWxPlaying] = useState(true);
  // --- menu contextuel (Maj + clic droit) + pop-up météo du point ---
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; ll: [number, number] } | null>(null);
  const [wxPopup, setWxPopup] = useState<{ ll: [number, number]; place: string | null } | null>(null);
  const canDeclare = useCan("incidents:create");
  const openWizard = useArgos((s) => s.openWizard);
  // Accueil, fenêtre des sections ouverte — et pendant la descente qui suit
  // sa fermeture : l'habillage de la carte s'efface, il revient avec le pays.
  const launcherOpen = useArgos((s) => s.launcherOpen);
  const descente = useHomeDescent();
  const voile = home && (launcherOpen || descente);
  /** L'étiquette de situation n'existe qu'avant la première descente de la session. */
  const homeLanded = useArgos((s) => s.homeLanded);
  /** La carte une fois créée, pour ce qui se pose dessus en React (étiquette de situation). */
  const [carte, setCarte] = useState<maplibregl.Map | null>(null);
  /** Lu par les rappels de la carte (hors rendu React) : l'accueil est-il sous sa fenêtre ? */
  const voileRef = useRef(voile);
  voileRef.current = voile;
  /**
   * L'accueil s'ouvre sous la fenêtre des sections — de l'espace, ou de la
   * vue qu'on y avait laissée : ce que le magasin porte déjà à ce montage —
   * une sélection (« voir sur la carte »), un panache, une course de feu ou
   * de crue, une lecture laissés par un autre écran — est un RESTE, pas une
   * demande. La caméra ne plonge pas les chercher derrière la fenêtre, ni
   * maintenant ni à sa fermeture (qui descend sur le pays ou garde la vue).
   * Une sélection, une course ou un panache NOUVEAUX sont suivis comme
   * ailleurs. Instantané pris une fois, au montage.
   */
  const [restes] = useState(() => {
    const st = useArgos.getState();
    if (!home || !st.launcherOpen) return null;
    return { sel: st.selMarker, fire: st.fireSim, flood: st.floodSim, plume: st.plumeIncidentId, lecture: st.plumePlaying };
  });
  /** Une lecture de panache déjà en cours au montage de l'accueil : elle continue, sans cadrage. */
  const lectureRestante = useRef(restes?.lecture ?? false);
  // Coordonnées + altitude sous le curseur, écrites directement dans le DOM
  // (aucun re-rendu React à chaque mouvement de souris).
  const latRef = useRef<HTMLSpanElement | null>(null);
  const lngRef = useRef<HTMLSpanElement | null>(null);
  const altRef = useRef<HTMLSpanElement | null>(null);
  const altSeqRef = useRef(0);
  // Outil de mesure : points saisis, itinéraire calculé, curseur en croix.
  const [measureOn, setMeasureOn] = useState(false);
  const [pts, setPts] = useState<[number, number][]>([]);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const measureOnRef = useRef(false);
  measureOnRef.current = measureOn;
  /** Repeint le dessin en cours ; tenu par référence pour la mise en place du style. */
  const syncDraftRef = useRef<() => void>(() => {});

  // abonnements qui doivent déclencher une re-synchro des marqueurs
  const layers = useArgos((s) => s.layers);
  const selMarker = useArgos((s) => s.selMarker);
  const incidents = useArgos((s) => s.incidents);
  const alertLevel = useArgos((s) => s.alertLevel);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  // Postes d'opération (lot #12) : la liste ET le mode — un poste devient
  // saisissable quand le mode s'allume, il faut donc rebâtir les marqueurs.
  const posts = useArgos((s) => s.posts);
  // Convois : la carte se retrace quand les mouvements sont relus (positions du moment).
  const movements = useArgos((s) => s.movements);
  const mapEdit = useArgos((s) => s.mapEdit);
  const armedPost = useArgos((s) => s.armedPost);
  const map3d = useArgos((s) => s.map3d);
  const mapSat = useArgos((s) => s.mapSat);
  // Couche sismique (EMSC) : points colorés/dimensionnés par magnitude.
  const quakes = useArgos((s) => s.quakes);
  const quakesOn = useArgos((s) => s.quakesOn);
  const quakeFocus = useArgos((s) => s.quakeFocus);
  const focusQuake = useArgos((s) => s.focusQuake);
  const incidentFocus = useArgos((s) => s.incidentFocus);
  const incidentFocusAt = useArgos((s) => s.incidentFocusAt);
  const focusIncident = useArgos((s) => s.focusIncident);
  const mapCenterRequest = useArgos((s) => s.mapCenterRequest);
  const setMapCenter = useArgos((s) => s.setMapCenter);
  const quakeSelected = useArgos((s) => s.quakeSelected);
  // Ordres en cours (ADR 0007, P1-c) : liens unité → incident.
  const engagements = useArgos((s) => s.engagements);
  // Panache NRBC (ADR 0005) : données + style de combinaison des référentiels.
  const plumeData = useArgos((s) => s.plumeData);
  const plumeModels = useArgos((s) => s.plumeModels);
  const plumeEnvelope = useArgos((s) => s.plumeEnvelope);
  const plumeIncidentId = useArgos((s) => s.plumeIncidentId);
  const plumeSteps = useArgos((s) => s.plumeSteps);
  const plumePlaying = useArgos((s) => s.plumePlaying);
  const plume3d = useArgos((s) => s.plume3d);
  const plumeSmoke = useArgos((s) => s.plumeSmoke);
  const plumeVigilance = useArgos((s) => s.plumeVigilance);
  // --- crues : jauges Flood Hub, cartes d'inondation, simulateur (ADR 0010) ---
  const floodGauges = useArgos((s) => s.floodGauges);
  const floodGaugesOn = useArgos((s) => s.floodGaugesOn);
  const floodSel = useArgos((s) => s.floodSel);
  const floodPolygons = useArgos((s) => s.floodPolygons);
  const floodMapsOn = useArgos((s) => s.floodMapsOn);
  const floodSeed = useArgos((s) => s.floodSeed);
  const floodSim = useArgos((s) => s.floodSim);
  const floodFrames = useArgos((s) => s.floodFrames);
  const floodDone = useArgos((s) => s.floodDone);
  const floodProgress = useArgos((s) => s.floodProgress);
  const floodPlaying = useArgos((s) => s.floodPlaying);
  const floodArming = useArgos((s) => s.floodArming);
  // --- feux de forêt : point d'allumage et front simulé (ADR 0011) ---
  const fireSeed = useArgos((s) => s.fireSeed);
  const fireSim = useArgos((s) => s.fireSim);
  const fireFrames = useArgos((s) => s.fireFrames);
  const fireDone = useArgos((s) => s.fireDone);
  const fireProgress = useArgos((s) => s.fireProgress);
  const firePlaying = useArgos((s) => s.firePlaying);
  const fireArming = useArgos((s) => s.fireArming);
  const morgues = useArgos((s) => s.morgues);
  const shelters = useArgos((s) => s.shelters);
  // --- périmètres, barrages et itinéraires de la conduite, dessin en cours (ADR 0057) ---
  const tracingsBoard = useArgos((s) => s.tracingsBoard);
  const tracingDraft = useArgos((s) => s.tracingDraft);
  const trackers = useArgos((s) => s.trackers);
  const tracingArmed = useArgos((s) => s.tracingArmed);
  const wxGrid = useArgos((s) => s.wxGrid);
  const wxWorld = useArgos((s) => s.wxWorld);
  const wxLayers = useArgos((s) => s.wxLayers);
  const lang = useArgos((s) => s.lang);
  const permissions = useArgos((s) => s.permissions);
  const t = useDict();
  const m = useModules();
  const c = m.carte;
  const f = useFormat();
  // Le libellé d'un abri au survol (« 120 places libres sur 300 »), dans la
  // langue de l'écran ; tenu par référence pour la mise en place de la carte.
  const placesLabelRef = useRef<(s: Shelter) => string>(() => "");
  placesLabelRef.current = (s: Shelter) => `${m.moyens.side[sideOfShelter(s)]} · ${tpl(c.lg_shelter_places, { n: f.n(Math.max(0, s.capacity - s.occupants)), c: f.n(s.capacity) })}`;
  const morgueSideRef = useRef<(s: MorgueSite) => string>(() => "");
  morgueSideRef.current = (s: MorgueSite) => m.moyens.side[sideOfMorgue(s, useArgos.getState().hospitals)];
  const traces = m.traces;
  /** Ce qu'un tracé dit au survol : son nom, sa consigne, où il en est. */
  const tracingNameRef = useRef<(tr: TracingView) => string>(() => "");
  tracingNameRef.current = (tr) => `${tr.name} · ${(traces.rules[tr.kind] as Record<string, string>)[tr.rule]} · ${traces.states[tr.state]}`;
  /** Le dessin prend les clics : ouvert, commencé, l'outil passe avant tout le reste de la carte. */
  const drawing = tracingArmed && tracingDraft !== null;
  // Le bouton « recentrer » est créé hors de React (contrôle MapLibre) : on
  // garde sa référence pour que son nom suive la langue.
  const centerBtnRef = useRef<HTMLButtonElement | null>(null);

  /** Le pas horaire affiché suit la boucle d'animation et les chargements de grille. */
  const onWxStep = (i: number) => setWxTimeIdx(i);

  // --- initialisation de la carte (une fois) ---
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    // L'accueil part de l'espace à la première ouverture de la session, puis
    // de la vue qu'on y a laissée ; le reste, du pays. Le cadrage est posé dès
    // la création, sans détour.
    const depart = initialCamera(home, containerRef.current);
    const map = new maplibregl.Map({
      container: containerRef.current,
      // MapLibre nomme en anglais son canevas, ses repères et ses commandes :
      // on lui donne ces noms dans la langue de l'écran dès la création.
      locale: mapLocale(useArgos.getState().modulesDict.carte),
      // Clone profond : MapLibre MUTE l'objet style qu'on lui passe — réutiliser
      // le module tel quel casse toute reconstruction de la carte (remontage
      // React/Fast Refresh → carte sans style).
      style: structuredClone(GLOBE_MAP_STYLE),
      center: depart.view.center,
      zoom: depart.view.zoom,
      pitch: depart.view.pitch,
      bearing: depart.view.bearing,
      // Pas de mention des sources sur la carte : la légende la porte.
      attributionControl: false,
    });
    map.setPadding(depart.padding);
    mapRef.current = map;
    setCarte(map);
    // Le panache laissé par un autre écran est tenu pour déjà cadré.
    if (restes) plumeRt.current.fitFor = restes.plume;
    // Le centre de la vue se lit hors de ce composant (point de départ d'une
    // simulation posé « au centre de la carte »).
    const retirerCentre = publishMapCenter(() => {
      const ct = map.getCenter();
      return [ct.lng, ct.lat];
    });
    const wx = wxRt.current;
    mountWindCanvas(wx, map, containerRef.current);
    // Diagnostic dev : trace les erreurs internes MapLibre (style, sources) —
    // les 403 de tuiles sont attendus sous étranglement CDN, le reste non.
    if (process.env.NODE_ENV !== "production") {
      map.on("error", (e) => console.error("[MapLibre]", (e as { error?: Error }).error?.message ?? e));
    }
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

    // Bouton « recentrer » ajouté sous la boussole (revient au cadrage national).
    const centerCtrl: maplibregl.IControl = {
      onAdd() {
        const div = document.createElement("div");
        div.className = "maplibregl-ctrl maplibregl-ctrl-group";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "carte-ctrl-recentrer";
        const nom = useArgos.getState().modulesDict.carte.recenter;
        btn.title = nom;
        btn.setAttribute("aria-label", nom);
        btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin:auto"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><path d="M12 1.5v3 M12 19.5v3 M1.5 12h3 M19.5 12h3"/></svg>`;
        centerBtnRef.current = btn;
        // Retour au cadrage national, d'où qu'on soit sur le globe : un vol
        // plutôt qu'un glissé, qui depuis l'autre face traverserait la planète.
        // La vue « 3D » garde son inclinaison.
        btn.addEventListener("click", () => {
          const pitch = useArgos.getState().map3d ? map.getPitch() : NATIONAL_VIEW.pitch;
          map.flyTo({ ...NATIONAL_VIEW, pitch, padding: NO_INSET, duration: 1400, essential: false });
        });
        div.appendChild(btn);
        return div;
      },
      onRemove() {},
    };
    map.addControl(centerCtrl, "bottom-right");
    // Zoom, boussole et recentrage s'effacent derrière la fenêtre des sections
    // de l'accueil (`globe.css`).
    map.getContainer().querySelectorAll(".maplibregl-ctrl-group").forEach((el) => el.classList.add("carte-ctrl-voilable"));

    // (Maj + clic droit : géré par onContextMenu sur le conteneur React —
    // indépendant du pipeline d'événements interne de MapLibre.)

    // Lecture continue de la position du curseur (+ altitude via le MNT).
    // Dans l'espace, à côté du globe, il n'y a ni position ni altitude.
    map.on("mousemove", (e) => {
      const ll = lngLatOnPlanet(map, e.point.x, e.point.y);
      if (latRef.current) latRef.current.textContent = ll ? `${ll[1].toFixed(5)}°` : "—";
      if (lngRef.current) lngRef.current.textContent = ll ? `${ll[0].toFixed(5)}°` : "—";
      // Altitude : échantillon MNT (asynchrone, tuiles mises en cache), à la
      // finesse que le zoom justifie — rien n'est demandé vu de l'espace.
      const seq = ++altSeqRef.current;
      const z = demZoomFor(map.getZoom());
      if (!ll || z === null) {
        if (altRef.current) altRef.current.textContent = "—";
        return;
      }
      void demElevation(ll[0], ll[1], z).then((alt) => {
        if (seq !== altSeqRef.current || !altRef.current) return; // résultat périmé
        altRef.current.textContent = alt == null ? "—" : tpl(useArgos.getState().modulesDict.carte.val_m, { v: Math.round(alt) });
      });
    });

    // Clic sur la carte : en mode mesure → ajoute un point ; sinon → sélectionne
    // un séisme si le clic tombe sur un marqueur (bandeau de détail). Un clic
    // dans l'espace, à côté du globe, ne pose rien : MapLibre le ramènerait
    // sur l'horizon de la planète.
    map.on("click", (e) => {
      if (!lngLatOnPlanet(map, e.point.x, e.point.y)) return;
      // Un tracé est en cours de dessin : ce clic pose un point.
      const st0 = useArgos.getState();
      if (st0.tracingArmed && st0.tracingDraft) {
        const at: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        const next = addPoint(st0.tracingDraft, at);
        st0.setTracingDraft(next);
        // Posé de trop haut, un barrage ou un cercle ne se verrait pas : la carte s'en approche.
        if (next.pts.length === 1 && (next.kind === "roadblock" || next.shape === "circle") && next.kind !== "route" && map.getZoom() < 10) map.flyTo({ center: at, zoom: 12.5, duration: 900 });
        return;
      }
      // Un chip de la boîte à outils est armé : ce clic pose le poste ici.
      const armed = useArgos.getState().armedPost;
      if (armed) {
        useArgos.getState().setPendingPost({ ...armed, ll: [e.lngLat.lng, e.lngLat.lat] });
        useArgos.getState().armPost(null);
        return;
      }
      // Le simulateur d'inondation attend son point de départ : ce clic le pose.
      if (useArgos.getState().floodArming) {
        useArgos.getState().setFloodSeed([e.lngLat.lng, e.lngLat.lat]);
        useArgos.getState().setFloodArming(false);
        return;
      }
      // Le simulateur de feu attend son point d'allumage : ce clic le pose.
      if (useArgos.getState().fireArming) {
        useArgos.getState().setFireSeed([e.lngLat.lng, e.lngLat.lat]);
        return;
      }
      // Une jauge de crue sous le clic : sa fiche (prévision, seuils, cartes).
      if (map.getLayer("flood-gauges-circle")) {
        const jauge = map.queryRenderedFeatures(e.point, { layers: ["flood-gauges-circle"] })[0];
        const gid = jauge?.properties?.gaugeId;
        if (typeof gid === "string") {
          useArgos.getState().selectFloodGauge(gid);
          return;
        }
      }
      if (measureOnRef.current) {
        setPts((prev) => [...prev, [e.lngLat.lng, e.lngLat.lat]]);
        return;
      }
      const hit = map.getLayer("quakes-circle") ? map.queryRenderedFeatures(e.point, { layers: ["quakes-circle"] })[0] : undefined;
      const id = hit?.properties?.id;
      if (typeof id === "string") {
        const q = useArgos.getState().quakes.find((x) => x.id === id);
        if (q) useArgos.getState().selectQuake(q);
        return;
      }
      // Un site posé dans une zone passe avant la zone : sa couche a déjà pris le clic.
      const sites = ["shelters-circle", "morgues-circle"].filter((l) => map.getLayer(l));
      if (sites.length > 0 && map.queryRenderedFeatures(e.point, { layers: sites }).length > 0) return;
      const trace = tracingAt(map, e.point);
      if (trace) useArgos.getState().select("trace", trace);
    });

    // Les marqueurs sont des surcouches DOM indépendantes du chargement des
    // tuiles : on les ajoute tout de suite — la carte reste utilisable même là où
    // les tuiles de fond externes sont lentes ou injoignables (air-gap, réseaux restreints).
    // La nappe volumique apparaît/disparaît avec l'inclinaison : on écoute
    // la fin de mouvement de caméra plutôt que chaque frame.
    map.on("pitchend", () => applyPlume(plumeRt.current, map));
    readyRef.current = true;
    syncMarkers(markersRt.current, map);

    // Boucle d'animation : pulsation sismique, défilement météo. Une seule rAF
    // pour toute la carte — et seulement tant que quelque chose bouge. Sans
    // séisme affiché, sans météo, elle s'arrête : la
    // pulsation sismique réécrit un style, et chaque réécriture redessine tout
    // le globe ; à vide, la carte ne doit plus rien redessiner tant qu'on n'y
    // touche pas. Un changement du magasin la relance.
    const anime = () => {
      const st = useArgos.getState();
      const seismes = st.quakesOn && st.quakes.length > 0;
      return seismes || weatherAnimating(wx, st.wxLayers);
    };
    let last = 0;
    let lastPulse = 0;
    let tourne = false;
    const step = (now: number) => {
      // Première image après une relance : pas de saut des heures.
      const dt = last ? (now - last) / 1000 : 0;
      last = now;
      // Pulsation « ping sonar » (throttle ~15 fps).
      if (now - lastPulse > 66) {
        lastPulse = now;
        const st = useArgos.getState();
        if (st.quakesOn && st.quakes.length > 0) pulseQuakes(map, now);
      }
      tickWeather(wx, map, dt, now, onWxStep);
      if (anime()) rafRef.current = requestAnimationFrame(step);
      else tourne = false;
    };
    const relancer = () => {
      if (tourne || !anime()) return;
      tourne = true;
      last = 0;
      rafRef.current = requestAnimationFrame(step);
    };
    relancerRef.current = relancer;
    const desabonner = useArgos.subscribe(relancer);
    cancelAnimationFrame(rafRef.current);
    relancer();
    // Les étiquettes de villes et les repères opérationnels dépendent du zoom :
    // suivis au zoom, pas à l'image. Vu de l'espace, les repères se retirent
    // (une classe sur le conteneur, aucun repère reconstruit).
    const suivreZoom = () => {
      syncCityVisibility(wx, map);
      map.getContainer().classList.toggle("carte-loin", map.getZoom() < MARKERS_MIN_ZOOM);
      map.getContainer().classList.toggle("carte-sans-noms", map.getZoom() < NAMES_MIN_ZOOM);
    };
    suivreZoom();
    map.on("zoom", suivreZoom);
    // Le relief n'est posé qu'au zoom où il se voit (`TERRAIN_MIN_ZOOM`).
    const suivreRelief = terrainFollower(map);
    map.on("zoom", () => suivreRelief(useArgos.getState().map3d));

    // La ligne d'itinéraires + terrain + bascules de fond ont besoin du style
    // analysé. On s'accroche au premier signal de disponibilité (`styledata` se
    // déclenche sans tuiles).
    //
    // UNE SEULE FOIS. `styledata` se déclenche à CHAQUE changement de style —
    // y compris ceux que setupStyle provoque lui-même (terrain, visibilités).
    // Rejouer setupStyle à chaque `styledata` rebouclait sur ces changements :
    // la carte rendait 2 images par seconde et la caméra ne s'arrêtait plus.
    // Dès que les couches sont posées, le filet est retiré.
    let styleInstalle = false;
    const setupStyle = () => {
      if (styleInstalle) return;
      // Seul le style JSON doit être prêt (getStyle) — PAS les tuiles
      // (isStyleLoaded) : sous étranglement du CDN, isStyleLoaded peut rester
      // faux très longtemps alors qu'addSource fonctionne déjà. Un appel trop
      // précoce lève « Style is not done loading » : attrapé par trySetup,
      // retenté par le filet.
      if (!map.getStyle()) return;
      // Accès console dev : seule l'instance VIVANTE arrive ici (les doubles
      // montages StrictMode sont retirés avant que leur style ne charge).
      if (process.env.NODE_ENV !== "production") {
        (window as unknown as { __map?: maplibregl.Map }).__map = map;
      }
      // L'ORDRE compte : il fixe l'empilement des couches (routes, boucles,
      // mesure, météo sous les repères, séismes, panache). Le pays vu de loin
      // dessous : tout le reste se lit par-dessus.
      setupSituationLayers(map);
      setupTracingLayers(map);
      setupRoutesLayer(map);
      setupTrackerLayers(map);
      setupMissionLayers(map);
      setupMeasureLayer(map);
      setupWeatherLayers(wx, map);
      setupQuakeLayers(map, () => measureOnRef.current, quakeBound);
      setupPlumeLayers(plumeRt.current, map);
      setupFloodLayers(map);
      setupFireLayers(map);
      setupMorgueLayers(map);
      setupShelterLayers(map);
      const st = useArgos.getState();
      applySituationLevel(map, st.alertLevel);
      applySituationIncidents(map, st.incidents, st.layers.incidents);
      applyMorgues(map, st.morgues, st.layers.morgues, morgueSideRef.current);
      applyShelters(map, st.shelters, st.layers.shelters, placesLabelRef.current);
      applyTracings(tracingsRt.current, map, st.tracingsBoard?.tracings ?? [], st.layers.tracings, st.selMarker?.kind === "trace" ? st.selMarker.id : null, (tr) => tracingNameRef.current(tr));
      applyTrackers(trackRegistry.current, map, st.trackers, st.layers.trackers, st.selMarker?.kind === "track" ? st.selMarker.id : null, convoysRef.current, st.modulesDict.suivi);
      syncDraftRef.current();
      applyFireSeed(map, st.fireSeed);
      applyFireSim(fireRt.current, map, st.fireSim, st.fireProgress, st.firePlaying);
      applyFloodGauges(map, st.floodGauges, st.floodGaugesOn, st.floodSel);
      applyFloodMaps(map, st.floodPolygons, st.floodMapsOn);
      applyFloodSeed(map, st.floodSeed);
      applyFloodSim(floodRt.current, map, st.floodSim, st.floodProgress, st.floodPlaying);
      map.setLayoutProperty("routes-line", "visibility", st.layers.vehicles ? "visible" : "none");
      applyBase(map, st.mapSat);
      // Sous la fenêtre de l'accueil, le globe ne s'incline pas.
      apply3d(map, st.map3d, !voileRef.current);
      // Tout est posé : plus de re-tentative, plus d'écoute de `styledata`.
      styleInstalle = true;
      map.off("styledata", trySetup);
      clearInterval(setupTimer);
    };
    // isStyleLoaded peut basculer entre la garde et un addSource (tuiles en
    // re-tentative) : toute exécution est enveloppée, le filet retente.
    const trySetup = () => { try { setupStyle(); } catch { /* style pas prêt — retenté par le filet */ } };
    // Filet : quand le CDN de tuiles étrangle (403 en re-tentative), « load »
    // peut ne jamais venir alors que le style est prêt et que « styledata » est
    // passé trop tôt. On retente toutes les 600 ms jusqu'à ce que les couches
    // soient réellement posées ; setupStyle arrête lui-même le filet.
    const setupTimer = setInterval(trySetup, 600);
    if (map.isStyleLoaded()) trySetup();
    else {
      map.on("styledata", trySetup);
      map.once("load", trySetup);
    }

    // Mode externe : le fond « plan » et les repères sont des tuiles
    // vectorielles stylées par nos soins (frontières contestées non tracées —
    // ADR 0014). Le style distant arrive quand il arrive : il s'insère sous
    // les couches déjà posées, puis la bascule de fond est rejouée.
    if (TILES_MODE === "external") {
      // Les étiquettes vectorielles portent aussi l'arabe : sans le greffon de
      // mise en forme (bidi, ligatures) MapLibre l'écrit à l'envers. Le greffon
      // est AUTO-HÉBERGÉ (public/vendor, copié par scripts/vendor.mjs) et
      // chargé à la demande dans le worker de la carte.
      if (maplibregl.getRTLTextPluginStatus() === "unavailable") {
        void maplibregl.setRTLTextPlugin("/vendor/mapbox-gl-rtl-text.js", true).catch((e: unknown) => {
          console.warn("[carte] greffon RTL indisponible :", e instanceof Error ? e.message : e);
        });
      }
      void loadPlanStyle().then((plan) => {
        if (!plan || mapRef.current !== map) return;
        const poser = () => {
          if (!map.getStyle()) return false;
          installPlanStyle(map, plan);
          applyBase(map, useArgos.getState().mapSat);
          return true;
        };
        if (!poser()) map.once("styledata", () => void poser());
      });
    }

    // Le conteneur change de taille (plein écran, repli du rail) → resize du canvas.
    const ro = new ResizeObserver(() => { mapRef.current?.resize(); sizeWxsCanvas(wx, containerRef.current); });
    if (containerRef.current) ro.observe(containerRef.current);

    return () => {
      desabonner();
      relancerRef.current = () => {};
      retirerCentre();
      ro.disconnect();
      clearInterval(setupTimer);
      cancelAnimationFrame(rafRef.current);
      readyRef.current = false;
      wx.cities.forEach((c) => c.mk.remove());
      wx.cities = [];
      wx.wxsCv?.remove();
      wx.wxsCv = null;
      map.remove();
      // Ne pas laisser l'accès console dev pointer sur une instance retirée
      // (double-montage StrictMode).
      const w = window as unknown as { __map?: maplibregl.Map };
      if (w.__map === map) delete w.__map;
      mapRef.current = null;
      setCarte(null);
      markersRt.current.markers = [];
      trackRegistry.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- accueil : la caméra suit la fenêtre des sections (après la création de la carte) ---
  useHomeCamera(mapRef, containerRef, home);

  // --- accueil, fenêtre ouverte : zoom, boussole et recentrage s'effacent (`globe.css`) ---
  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;
    host.classList.toggle("carte-voile", voile);
    host.querySelectorAll<HTMLElement>(".carte-ctrl-voilable").forEach((el) => {
      el.inert = voile;
    });
  }, [voile]);

  // --- le nom des éléments natifs suit la langue ---
  // MapLibre nomme son canevas et ses boutons une fois, à leur création : quand
  // la langue change, on les renomme ici, avec le bouton « recentrer » qui est
  // le nôtre.
  useEffect(() => {
    const nommer = (el: Element | null | undefined, nom: string, bulle = true) => {
      if (!el) return;
      if (bulle) el.setAttribute("title", nom);
      el.setAttribute("aria-label", nom);
    };
    const host = containerRef.current;
    nommer(mapRef.current?.getCanvas(), c.map_canvas, false);
    nommer(centerBtnRef.current, c.recenter);
    nommer(host?.querySelector(".maplibregl-ctrl-zoom-in"), c.zoom_in);
    nommer(host?.querySelector(".maplibregl-ctrl-zoom-out"), c.zoom_out);
    nommer(host?.querySelector(".maplibregl-ctrl-compass"), c.compass);
  }, [c.map_canvas, c.recenter, c.zoom_in, c.zoom_out, c.compass]);

  // --- re-synchro des marqueurs si données / sélection / couche changent ---
  // Les dictionnaires comptent aussi : chaque repère porte un nom lu par les
  // lecteurs d'écran, écrit dans la langue de l'écran.
  useEffect(() => {
    if (readyRef.current) syncMarkers(markersRt.current, mapRef.current);
  }, [layers, selMarker, incidents, engagements, fieldHosps, posts, mapEdit, movements, t, c]);

  // Chip armé, point de départ d'une inondation attendu, dessin d'un tracé : le curseur le dit avant le clic.
  useEffect(() => {
    const canvas = mapRef.current?.getCanvas();
    if (canvas) canvas.style.cursor = armedPost || floodArming || fireArming || drawing ? "crosshair" : "";
  }, [armedPost, floodArming, fireArming, drawing]);

  // --- périmètres, barrages, itinéraires : les tracés, puis le dessin en cours ---
  const selTrace = selMarker?.kind === "trace" ? selMarker.id : null;
  useEffect(() => {
    if (readyRef.current) applyTracings(tracingsRt.current, mapRef.current, tracingsBoard?.tracings ?? [], layers.tracings, selTrace, (tr) => tracingNameRef.current(tr));
  }, [tracingsBoard, layers.tracings, selTrace, traces]);
  // Un tracé choisi est cadré en entier — venu d'une alerte, il l'est dès que la liste est lue.
  const traceKnown = selTrace !== null && !!tracingsBoard?.tracings.some((x) => x.id === selTrace);
  useEffect(() => {
    if (!traceKnown || (restes?.sel?.kind === "trace" && restes.sel.id === selTrace)) return;
    const tr = useArgos.getState().tracingsBoard?.tracings.find((x) => x.id === selTrace);
    if (tr) focusTracing(mapRef.current, tr);
  }, [selTrace, traceKnown]);
  syncDraftRef.current = () => {
    const st = useArgos.getState();
    applyDraft(tracingsRt.current, mapRef.current, st.tracingArmed ? st.tracingDraft : null, { vertex: (n) => tpl(traces.draw.vertex, { n }), radius: traces.draw.radius_handle }, (next) => st.setTracingDraft((d) => d && next(d)));
  };
  useEffect(() => {
    if (readyRef.current) syncDraftRef.current();
    // Tant qu'on dessine, les repères de la carte laissent passer le clic : un point se pose aussi sur un incident.
    mapRef.current?.getContainer().classList.toggle("carte-dessin", drawing);
  }, [tracingDraft, tracingArmed, drawing, traces]);

  // --- moyens suivis au sol, et convois en route : relus tant que leur couche est affichée ---
  useEffect(() => {
    if (!layers.trackers) return;
    const load = () => void useArgos.getState().loadTrackers();
    load();
    const timer = window.setInterval(load, TRACKERS_POLL_MS);
    return () => window.clearInterval(timer);
  }, [layers.trackers, permissions]);
  const rolling = layers.vehicles && onTheRoad(movements).length > 0 && mayRead(permissions, "dispatch:view");
  useEffect(() => {
    if (!rolling) return;
    const timer = window.setInterval(() => void useArgos.getState().loadTransport(), TRACKERS_POLL_MS);
    return () => window.clearInterval(timer);
  }, [rolling]);
  /** Un véhicule que son convoi montre déjà, au même point, n'est pas dessiné deux fois. */
  const convoysRef = useRef<ReturnType<typeof shownByConvoy>>(new Map());
  convoysRef.current = layers.vehicles ? shownByConvoy(movements) : new Map();
  const selTrack = selMarker?.kind === "track" ? selMarker.id : null;
  useEffect(() => {
    if (readyRef.current) applyTrackers(trackRegistry.current, mapRef.current, trackers, layers.trackers, selTrack, convoysRef.current, m.suivi);
  }, [trackers, layers.trackers, layers.vehicles, movements, selTrack, m]);
  // « Voir sur la carte » peut précéder la première lecture : on y va dès que la position est connue, une fois.
  const trackKnown = selTrack !== null && !!trackers.find((x) => x.id === selTrack)?.last;
  useEffect(() => {
    if (!trackKnown || (restes?.sel?.kind === "track" && restes.sel.id === selTrack)) return;
    const map = mapRef.current;
    const ll = useArgos.getState().trackers.find((x) => x.id === selTrack)?.last?.ll;
    if (map && ll) map.flyTo({ center: ll, zoom: Math.max(map.getZoom(), 12), duration: 1200 });
  }, [selTrack, trackKnown]);

  // --- suivi aérien : interrogation du flux ---
  // Le minuteur s'arrête dès que la couche est masquée, pour ne pas consommer
  // de quota au profit d'une carte que personne ne regarde.
  useEffect(() => {
    if (!layers.aircraft) return;
    const load = () => void useArgos.getState().loadAircraft();
    load();
    const timer = window.setInterval(load, ACFT_POLL_MS);
    return () => window.clearInterval(timer);
  }, [layers.aircraft]);

  // --- suivi aérien : marqueurs propres + navigation à l'estime ---
  // Le flux public ne livre un point que toutes les 10 s environ : on avance
  // la position estimée à cadence d'affichage entre deux contacts. L'effet ne
  // dépend QUE de la visibilité de la couche : la boucle relit le magasin.
  useEffect(() => {
    const map = mapRef.current;
    const registry = acftRegistry.current;
    if (!map || !layers.aircraft) {
      dropAircraft(registry);
      return;
    }
    const render = () => renderAircraft(map, registry);
    render();
    const timer = window.setInterval(render, ACFT_FRAME_MS);
    return () => {
      window.clearInterval(timer);
      dropAircraft(registry);
    };
  }, [layers.aircraft]);

  // --- recentrage/zoom sur l'élément sélectionné (ex. « voir sur la carte ») ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selMarker || selMarker === restes?.sel) return;
    const st = useArgos.getState();
    if (selMarker.kind === "trace" || selMarker.kind === "track") return; // cadrés une fois lus (voir plus haut)
    const field = selMarker.kind === "field" ? st.fieldHosps.find((x) => x.nom === selMarker.id) : undefined;
    const fieldAt = field && fieldLL(field);
    const ll =
      selMarker.kind === "inc" ? st.incidents.find((i) => i.id === selMarker.id)?.ll
      : selMarker.kind === "unit" ? unitsInPlace(st.units.filter((u) => u.id === selMarker.id), st.incidents, st.engagements)[0]?.ll
      : selMarker.kind === "hosp" ? st.hospitals.find((h) => h.id === selMarker.id)?.ll
      : selMarker.kind === "morgue" ? st.morgues.find((x) => x.id === selMarker.id)?.ll
      : selMarker.kind === "shelter" ? st.shelters.find((x) => x.id === selMarker.id)?.ll
      : selMarker.kind === "veh" ? st.movements.find((x) => x.id === selMarker.id)?.position?.ll
      : selMarker.kind === "acft" ? st.aircraft.find((x) => x.aircraft.id === selMarker.id)?.position?.ll
      : selMarker.kind === "post" ? st.posts.find((x) => x.id === selMarker.id)?.ll
      : fieldAt;
    if (ll) map.flyTo({ center: ll, zoom: Math.max(map.getZoom(), 10.5), duration: 1200 });
  }, [selMarker]);

  // --- bascules terrain 3D et fond (satellite / plan) ---
  useEffect(() => {
    if (readyRef.current) apply3d(mapRef.current, map3d, !voileRef.current);
  }, [map3d]);
  useEffect(() => {
    if (readyRef.current) applyBase(mapRef.current, mapSat);
  }, [mapSat]);

  // --- couche sismique : mise à jour des données + visibilité ---
  useEffect(() => {
    const map = mapRef.current;
    if (map && readyRef.current) syncQuakes(map, quakes, quakesOn);
  }, [quakes, quakesOn]);

  // --- ordres en cours : redessinés à chaque évolution ---
  useEffect(() => {
    if (readyRef.current) applyMissions(mapRef.current);
  }, [engagements, incidents, layers]);

  // --- LECTURE ANIMÉE du panache (lot V1) ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const cadrer = !lectureRestante.current;
    lectureRestante.current = false;
    return playPlume(plumeRt.current, map, plumePlaying, plumeSteps, cadrer);
  }, [plumePlaying, plumeSteps]);

  // --- panache NRBC : données + style au fil des choix de l'opérateur ---
  // `plumeSmoke` et `plumeVigilance` sont des directives d'AFFICHAGE : elles ne
  // changent pas les données, mais doivent repasser par `applyPlume` pour que
  // les filtres de couche et la nappe soient recalculés.
  useEffect(() => {
    if (readyRef.current) applyPlume(plumeRt.current, mapRef.current);
  }, [plumeData, plumeModels, plumeEnvelope, plumeIncidentId, plume3d, plumeSmoke, plumeVigilance]);

  // --- crues : jauges, cartes d'inondation, point de départ et emprise simulée ---
  useEffect(() => {
    if (readyRef.current) applyFloodGauges(mapRef.current, floodGauges, floodGaugesOn, floodSel);
  }, [floodGauges, floodGaugesOn, floodSel]);
  useEffect(() => {
    if (readyRef.current) applyFloodMaps(mapRef.current, floodPolygons, floodMapsOn);
  }, [floodPolygons, floodMapsOn]);
  useEffect(() => {
    if (readyRef.current) applyFloodSeed(mapRef.current, floodSeed);
  }, [floodSeed]);
  // L'eau simulée suit la course (ses images arrivent au fil du calcul) et,
  // hors lecture, le curseur du panneau ; la lecture elle-même tourne en
  // boucle d'animation et publie l'avancement — l'effet ne repeint pas
  // derrière elle. Une course qui démarre amène la carte sur son point de
  // départ ; finie, elle encadre l'eau si elle est sortie du champ.
  useEffect(() => {
    if (!readyRef.current) return;
    if (floodPlaying) applyFloodSim(floodRt.current, mapRef.current, floodSim, useArgos.getState().floodProgress, true);
    else applyFloodSim(floodRt.current, mapRef.current, floodSim, floodProgress, false);
  }, [floodSim, floodFrames, floodProgress, floodPlaying]);
  useEffect(() => {
    if (readyRef.current) return playFlood(floodRt.current, mapRef.current, floodSim, floodPlaying);
  }, [floodSim, floodPlaying]);
  useEffect(() => {
    if (readyRef.current && floodSim && floodSim !== restes?.flood) focusFloodStart(mapRef.current, useArgos.getState().floodSeed);
  }, [floodSim]);
  useEffect(() => {
    if (readyRef.current && floodDone && floodSim !== restes?.flood) fitFloodExtent(mapRef.current, floodSim);
  }, [floodDone, floodSim]);

  // --- le pays vu de loin : contour au niveau d'alerte, points des incidents actifs ---
  useEffect(() => {
    if (readyRef.current) applySituationLevel(mapRef.current, alertLevel);
  }, [alertLevel]);
  useEffect(() => {
    if (readyRef.current) applySituationIncidents(mapRef.current, incidents, layers.incidents);
  }, [incidents, layers.incidents]);

  // --- sites mortuaires : une couche, un interrupteur ---
  useEffect(() => {
    if (readyRef.current) applyMorgues(mapRef.current, morgues, layers.morgues, morgueSideRef.current);
  }, [morgues, layers.morgues]);

  // --- abris du registre : une couche, un interrupteur ---
  useEffect(() => {
    if (readyRef.current) applyShelters(mapRef.current, shelters, layers.shelters, placesLabelRef.current);
  }, [shelters, layers.shelters, lang]);

  // --- feux de forêt : même mécanique que l'eau, sur sa propre couche ---
  useEffect(() => {
    if (readyRef.current) applyFireSeed(mapRef.current, fireSeed);
  }, [fireSeed]);
  useEffect(() => {
    if (!readyRef.current) return;
    if (firePlaying) applyFireSim(fireRt.current, mapRef.current, fireSim, useArgos.getState().fireProgress, true);
    else applyFireSim(fireRt.current, mapRef.current, fireSim, fireProgress, false);
  }, [fireSim, fireFrames, fireProgress, firePlaying]);
  useEffect(() => {
    if (readyRef.current) return playFire(fireRt.current, mapRef.current, fireSim, firePlaying);
  }, [fireSim, firePlaying]);
  useEffect(() => {
    if (readyRef.current && fireSim && fireSim !== restes?.fire) focusFireStart(mapRef.current, useArgos.getState().fireSeed);
  }, [fireSim]);
  useEffect(() => {
    if (readyRef.current && fireDone && fireSim !== restes?.fire) fitFireExtent(mapRef.current, fireSim);
  }, [fireDone, fireSim]);

  // --- grilles météo : nationale dense, mondiale, visibilité des couches ---
  // Chacune peut redonner du travail à la boucle d'animation, arrêtée faute
  // de mouvement : elle est relancée (sans effet si rien n'est à animer).
  useEffect(() => renameCities(wxRt.current, lang), [lang]);
  useEffect(() => {
    loadNationalSeries(wxRt.current, mapRef.current, wxGrid, onWxStep);
    relancerRef.current();
  }, [wxGrid]);
  useEffect(() => {
    loadWorldSeries(wxRt.current, mapRef.current, wxWorld);
    relancerRef.current();
  }, [wxWorld]);
  useEffect(() => {
    const map = mapRef.current;
    if (map && readyRef.current) applyWeatherVisibility(wxRt.current, map, wxLayers);
    relancerRef.current();
  }, [wxLayers]);

  // --- re-tentative des grilles météo : si une couche est active alors qu'une
  // grille manque (API/Open-Meteo indisponible au moment de l'activation), on
  // recharge toutes les 30 s jusqu'à couverture complète du globe. ---
  useEffect(() => {
    const anyOn = wxLayers.temp || wxLayers.wind || wxLayers.precip;
    if (!anyOn || (wxGrid && wxWorld)) return;
    void useArgos.getState().loadWxGrid();
    const id = setInterval(() => void useArgos.getState().loadWxGrid(), 30_000);
    return () => clearInterval(id);
  }, [wxLayers, wxGrid, wxWorld]);

  // --- centrages : séisme, incident (compteur pour rejouer au montage), zone Copilot ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !quakeFocus) return;
    map.flyTo({ center: quakeFocus.ll, zoom: Math.max(map.getZoom(), 6.5), duration: 1400 });
    focusQuake(null);
  }, [quakeFocus, focusQuake]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !incidentFocus) return;
    const ll = incidentFocus.ll;
    if (!ll || ll.length !== 2) { focusIncident(null); return; }
    map.flyTo({ center: ll, zoom: Math.max(map.getZoom(), 10), duration: 1300 });
    focusIncident(null);
  }, [incidentFocus, incidentFocusAt, focusIncident]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapCenterRequest) return;
    const { ll, zoom } = mapCenterRequest;
    if (!ll || ll.length !== 2) { setMapCenter(null); return; }
    map.flyTo({ center: ll, zoom: Math.max(map.getZoom(), zoom), duration: 1200 });
    setMapCenter(null); // consume request
  }, [mapCenterRequest, setMapCenter]);

  // --- bandeau de détail COLLÉ au séisme sélectionné (popup ancrée au point) ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    quakePopupRef.current?.remove();
    quakePopupRef.current = null;
    if (!quakeSelected) return;
    const popup = quakePopup(map, quakeSelected, lang);
    quakePopupRef.current = popup;
    return () => { popup.remove(); };
  }, [quakeSelected, lang]);

  // --- mesure : itinéraire routier à chaque changement de points, puis tracé ---
  useEffect(() => {
    if (pts.length < 2) { setRoute(null); return; }
    let cancelled = false;
    void routeThrough(pts).then((r) => { if (!cancelled) setRoute(r); });
    return () => { cancelled = true; };
  }, [pts]);
  useEffect(() => {
    const map = mapRef.current;
    if (map) drawMeasure(map, pts, route);
  }, [pts, route]);
  // Curseur en croix tant que la mesure est active.
  useEffect(() => {
    const map = mapRef.current;
    if (map) map.getCanvas().style.cursor = measureOn ? "crosshair" : "";
  }, [measureOn]);

  const movePt = (i: number, d: number) =>
    setPts((p) => {
      const j = i + d;
      if (j < 0 || j >= p.length) return p;
      const n = [...p];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const removePt = (i: number) => setPts((p) => p.filter((_, k) => k !== i));
  const stepBase = "flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors disabled:opacity-30 disabled:hover:bg-transparent lg:h-6 lg:w-6";
  const stepBtn = `${stepBase} hover:bg-surface-3 hover:text-fg`;
  const menuItem =
    "flex min-h-11 w-full items-center gap-2.5 px-3.5 py-2 text-start text-[13px] font-medium text-fg transition-colors hover:bg-surface-3 focus-visible:-outline-offset-2";
  const wxOn = (wxLayers.temp || wxLayers.precip || wxLayers.wind) && !!wxGrid && wxGrid.times.length > 1;

  return (
    <div
      className="absolute inset-0"
      // Glisser-déposer d'un poste depuis la boîte à outils (mode édition) :
      // le point lâché devient le poste en attente, la modale fait le reste.
      onDragOver={(e) => {
        if (useArgos.getState().mapEdit && e.dataTransfer.types.includes(POST_DRAG_MIME)) e.preventDefault();
      }}
      onDrop={(e) => {
        const pick = parsePostPick(e.dataTransfer.getData(POST_DRAG_MIME));
        const map = mapRef.current, host = containerRef.current;
        if (!pick || !map || !host || !useArgos.getState().mapEdit) return;
        e.preventDefault();
        const rect = host.getBoundingClientRect();
        // Lâché dans l'espace, à côté du globe : aucun poste n'est posé.
        const ll = lngLatOnPlanet(map, e.clientX - rect.left, e.clientY - rect.top);
        if (ll) useArgos.getState().setPendingPost({ ...pick, ll });
      }}
      onContextMenu={(e) => {
        // Maj + clic droit : menu contextuel du point visé — sur la Terre
        // seulement, et pas derrière la fenêtre des sections de l'accueil.
        if (!e.shiftKey) return;
        e.preventDefault();
        const map = mapRef.current, host = containerRef.current;
        if (!map || !host || voile) return;
        const rect = host.getBoundingClientRect();
        const x = e.clientX - rect.left, y = e.clientY - rect.top;
        const ll = lngLatOnPlanet(map, x, y);
        if (ll) setCtxMenu({ x, y, ll });
      }}
    >
      {/* `h-full` et non `absolute inset-0` : MapLibre impose `position: relative` à son conteneur.
          Le fond est le vide autour du globe : la carte ne le peint pas. */}
      <div ref={containerRef} className="h-full w-full" style={{ background: GLOBE_SPACE }} />

      {/* Accueil, vu de l'espace : la situation nationale, au-dessus du pays.
          Hors de l'habillage voilé : c'est elle qu'on presse pour descendre. */}
      {home && launcherOpen && !homeLanded && carte && <SituationLabel map={carte} />}

      {/* Menu contextuel (Maj + clic droit) : actions sur le point visé */}
      {ctxMenu && (
        <>
          <div
            className="absolute inset-0 z-40"
            onClick={() => setCtxMenu(null)}
            onContextMenu={(e) => { e.preventDefault(); setCtxMenu(null); }}
          />
          <div
            role="menu"
            aria-label={c.ctx_menu}
            className={`absolute z-50 w-[250px] overflow-hidden rounded-xl py-1 ${MAP_SURFACE} shadow-overlay`}
            style={{
              left: Math.min(ctxMenu.x, (containerRef.current?.clientWidth ?? 9999) - 264),
              top: Math.min(ctxMenu.y, (containerRef.current?.clientHeight ?? 9999) - 150),
            }}
          >
            {canDeclare && (
              <button type="button" role="menuitem" className={menuItem} onClick={() => { openWizard(ctxMenu.ll); setCtxMenu(null); }}>
                <Icon path={UI_ICONS.plus} size={16} className="shrink-0 text-accent" />
                {t.report}
              </button>
            )}
            {/* La météo du point est servie sous `seismic:view`. */}
            {mayRead(permissions, "seismic:view") && (
              <button
                type="button"
                role="menuitem"
                className={menuItem}
                onClick={() => {
                  // Si le clic tombe dans la zone d'une ville (≤ 35 km), la
                  // pop-up est titrée de son nom plutôt que des coordonnées.
                  const near = nearestCity(ctxMenu.ll[0], ctxMenu.ll[1]);
                  setWxPopup({ ll: ctxMenu.ll, place: near && cityName(near.name, lang) });
                  setCtxMenu(null);
                }}
              >
                <Icon path={NAV_ICONS.weather} size={16} className="shrink-0 text-accent" />
                {FLUX[lang].wx_here}
              </button>
            )}
            {/* Latitude puis longitude, en chiffres : l'ordre ne se retourne pas en arabe. */}
            <div dir="ltr" className="mt-1 border-t border-line px-3.5 pb-1 pt-1.5 font-mono text-[11px] tabular-nums text-fg-3 rtl:text-right">
              {ctxMenu.ll[1].toFixed(4)}, {ctxMenu.ll[0].toFixed(4)}
            </div>
          </div>
        </>
      )}

      {/* Pop-up de prévisions météo du point sélectionné */}
      {wxPopup && <WeatherPopup ll={wxPopup.ll} place={wxPopup.place} onClose={() => setWxPopup(null)} />}

      {/* Le coin bas de départ, en UNE colonne : ligne de temps météo, points
          de mesure, outil de mesure, position du curseur. Empilés, ils ne se
          recouvrent à aucune largeur ; le coin bas de fin reste aux commandes
          natives et aux boutons flottants de la coquille. */}
      <div
        inert={voile}
        className={`pointer-events-none absolute bottom-2 start-2 z-10 flex w-[calc(100%-1rem)] flex-col items-start gap-1.5 transition-opacity duration-150 motion-reduce:transition-none lg:bottom-3 lg:start-3 lg:w-[calc(100%-13rem)] ${
          voile ? "opacity-0" : ""
        }`}
      >
        {/* Ligne de temps météo : jours cliquables, lecture, curseur sur le
            dégradé de température. */}
        {wxOn && wxGrid && (
          <section aria-label={c.wx_timeline} className={`pointer-events-auto w-full max-w-[680px] rounded-xl px-3 py-2 ${MAP_SURFACE}`}>
            {/* Jours (cliquer saute à la mi-journée) */}
            <div className="mb-1.5 flex items-stretch gap-1">
              {wxDays(wxGrid.times, lang).map((d) => {
                const active = (wxGrid.times[wxTimeIdx] ?? "").startsWith(d.date);
                return (
                  <button
                    key={d.date}
                    type="button"
                    aria-pressed={active}
                    onClick={() => { wxRt.current.anim.idx = d.idx; wxRt.current.anim.lastInt = -2; setWxTimeIdx(d.idx); relancerRef.current(); }}
                    className={`min-h-11 min-w-0 flex-1 truncate rounded-md px-1 text-[12px] font-semibold transition-colors focus-visible:-outline-offset-2 lg:min-h-7 ${
                      active ? MAP_BTN_ON : "text-fg-2 hover:bg-surface-3 hover:text-fg"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
            {/* Lecture + curseur (piste = dégradé de température) + horodatage */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => { const p = !wxPlaying; setWxPlaying(p); wxRt.current.anim.playing = p; relancerRef.current(); }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-fill text-accent-on transition-opacity hover:opacity-90 lg:h-8 lg:w-8"
                aria-label={wxPlaying ? FLUX[lang].wx_pause : FLUX[lang].wx_play}
                title={wxPlaying ? FLUX[lang].wx_pause : FLUX[lang].wx_play}
              >
                <Icon path={wxPlaying ? UI_ICONS.pause : UI_ICONS.play} size={14} strokeWidth={2.2} />
              </button>
              <div className="min-w-0 flex-1">
                <input
                  type="range"
                  min={0}
                  max={wxGrid.times.length - 1}
                  step={1}
                  value={wxTimeIdx}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    wxRt.current.anim.idx = v;
                    wxRt.current.anim.lastInt = -2; // force la ré-application du pas
                    setWxTimeIdx(v);
                    relancerRef.current();
                  }}
                  className={`wx-range w-full ${wxLayers.temp ? "" : "wx-range-neutre"}`}
                  style={wxLayers.temp ? { background: WX_GRADIENT } : undefined}
                  aria-label={FLUX[lang].wx_forecast}
                />
                {/* Graduation : chaque couleur de la piste ↔ sa température */}
                {wxLayers.temp && (
                  <div className="relative mt-0.5 h-3 font-mono text-[11px] leading-none tabular-nums text-fg-3" dir="ltr">
                    {[-10, 0, 10, 20, 30, 40, 46].map((tp) => {
                      const pc = ((tp - WX_T_MIN) / (WX_T_MAX - WX_T_MIN)) * 100;
                      return (
                        <span
                          key={tp}
                          className="absolute"
                          style={pc < 3 ? { left: 0 } : pc > 97 ? { right: 0 } : { left: `${pc}%`, transform: "translateX(-50%)" }}
                        >
                          {tp}°
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
              <span className="shrink-0 whitespace-nowrap text-[12px] font-medium tabular-nums text-fg">
                {wxFmtTime(wxGrid.times[wxTimeIdx] ?? "", lang)}
              </span>
            </div>
            {/* Échelles compactes des couches actives */}
            {(wxLayers.wind || wxLayers.precip) && (
              <div className="mt-1 flex flex-wrap items-center justify-center gap-x-4 text-[11px] tabular-nums text-fg-3">
                {wxLayers.wind && <span>{FLUX[lang].wx_wind}</span>}
                {wxLayers.precip && <span>{tpl(c.wx_precip_scale, { nom: FLUX[lang].wx_precip_prob, a: f.pct(0), b: f.pct(100) })}</span>}
              </div>
            )}
          </section>
        )}

        {/* Points de mesure : réordonner (↑/↓) et supprimer (✕) */}
        {pts.length > 0 && (
          <section aria-label={t.map_points} className={`pointer-events-auto flex w-[296px] max-w-full flex-col rounded-xl p-2 lg:w-[250px] ${MAP_SURFACE}`}>
            <h3 className="surtitre mb-1 px-1">{t.map_points}</h3>
            <ol className="flex max-h-[30vh] flex-col overflow-y-auto overscroll-contain">
              {pts.map((p, i) => (
                <li key={`${p[0]},${p[1]},${i}`} className="flex items-center gap-1 ps-1 text-[12px] text-fg">
                  <span className="w-4 shrink-0 font-semibold tabular-nums text-accent">{i + 1}</span>
                  <span dir="ltr" className="min-w-0 flex-1 truncate font-mono tabular-nums rtl:text-right">{p[1].toFixed(4)}, {p[0].toFixed(4)}</span>
                  <button type="button" onClick={() => movePt(i, -1)} disabled={i === 0} className={stepBtn} aria-label={tpl(c.point_up, { n: i + 1 })} title={tpl(c.point_up, { n: i + 1 })}>
                    <Icon path={UI_ICONS.caretDown} size={11} strokeWidth={2.5} className="rotate-180" />
                  </button>
                  <button type="button" onClick={() => movePt(i, 1)} disabled={i === pts.length - 1} className={stepBtn} aria-label={tpl(c.point_down, { n: i + 1 })} title={tpl(c.point_down, { n: i + 1 })}>
                    <Icon path={UI_ICONS.caretDown} size={11} strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removePt(i)}
                    className={`${stepBase} hover:bg-danger-500/10 hover:text-red-700 dark:hover:text-danger-400`}
                    aria-label={tpl(c.point_remove, { n: i + 1 })}
                    title={tpl(c.point_remove, { n: i + 1 })}
                  >
                    <Icon path={UI_ICONS.close} size={11} strokeWidth={2.5} />
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Outil de mesure (multi-points, itinéraire routier). Sous lg, la
            rangée s'arrête avant les boutons flottants du coin bas de fin. */}
        <div className="flex max-w-[calc(100%-9.5rem)] flex-wrap items-center gap-1.5 lg:max-w-full">
          <button
            type="button"
            onClick={() => setMeasureOn((o) => !o)}
            aria-pressed={measureOn}
            className={`pointer-events-auto flex h-11 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold transition-colors lg:h-10 ${MAP_SURFACE} ${
              measureOn ? `${MAP_BTN_ON} !border-accent` : "text-fg-2 hover:bg-surface-3 hover:text-fg"
            }`}
          >
            <Icon path={UI_ICONS.scale} size={16} strokeWidth={2} />
            {t.map_measure}
          </button>
          {route && (
            <output className={`pointer-events-auto flex h-11 items-center gap-1.5 rounded-xl px-3 text-[12.5px] tabular-nums text-fg lg:h-10 ${MAP_SURFACE}`}>
              <span className="font-semibold">{tpl(c.val_km, { v: f.n(route.km, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</span>
              {route.min != null && <span className="text-fg-2">· {tpl(c.val_min, { v: f.n(route.min) })}</span>}
              <span className="text-[12px] text-fg-3">· {route.road ? t.map_route : t.map_direct}</span>
            </output>
          )}
          {pts.length > 0 && (
            <button
              type="button"
              onClick={() => { setPts([]); setRoute(null); }}
              className={`pointer-events-auto flex h-11 items-center rounded-xl px-3 text-[13px] font-medium text-red-700 transition-colors hover:bg-danger-500/10 dark:text-danger-400 lg:h-10 ${MAP_SURFACE}`}
            >
              {t.flt_clear}
            </button>
          )}
          {measureOn && pts.length === 0 && (
            <span role="status" className={`flex min-h-10 items-center rounded-xl px-3 text-[12.5px] text-fg-2 ${MAP_SURFACE}`}>
              {t.map_measure_hint}
            </span>
          )}
        </div>

        {/* Position du curseur : latitude / longitude / altitude. Sous lg, pas
            de curseur à suivre (le doigt ne survole pas) : la place va à la carte. */}
        <dl
          aria-label={c.cursor}
          className={`flex max-w-[calc(100%-9.5rem)] max-lg:hidden flex-wrap items-center gap-x-3 gap-y-0.5 rounded-xl px-3 py-1.5 font-mono text-[11.5px] tabular-nums text-fg lg:max-w-full ${MAP_SURFACE}`}
        >
          <div className="flex gap-1.5"><dt className="font-sans text-fg-3">{t.wz_lat}</dt><dd dir="ltr"><span ref={latRef}>—</span></dd></div>
          <div className="flex gap-1.5"><dt className="font-sans text-fg-3">{t.wz_lng}</dt><dd dir="ltr"><span ref={lngRef}>—</span></dd></div>
          <div className="flex gap-1.5"><dt className="font-sans text-fg-3">{t.map_alt}</dt><dd><span ref={altRef}>—</span></dd></div>
        </dl>
      </div>
    </div>
  );
}
