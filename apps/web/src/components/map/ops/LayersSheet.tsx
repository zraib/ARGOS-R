"use client";

import type { ReactNode } from "react";
import { LAYER_PIN } from "@/components/map/ops/layerPins";
import { PinIcon } from "@/components/map/PinIcon";
import { PanelBody, PanelSection } from "@/components/map/parts/Panel";
import { SwitchRow } from "@/components/map/parts/Switch";
import { Icon } from "@/components/ui/Icon";
import { FLUX } from "@/lib/i18n/flux";
import { UI_ICONS } from "@/lib/icons";
import { mayRead } from "@/lib/permissions";
import { useArgos, useDict, useModules, type LayerState } from "@/lib/store";

// ============================================================================
// Le panneau « Couches » : le fond de carte d'abord, puis chaque couche avec le
// repère qu'elle pose, rangée comme on conduit : la conduite, les moyens, la
// prise en charge, puis les flux du dehors. Chercher UN élément, c'est le champ
// de recherche ; ce panneau ne dit que ce qui se voit.
// ============================================================================

/** Une vignette de fond de carte, dessinée : elle ressemble à ce qu'elle choisit. */
function Basemap({ sat, on, onPick, label }: { sat: boolean; on: boolean; onPick: () => void; label: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className="group flex flex-1 flex-col items-center gap-1.5 text-[12.5px] font-semibold text-fg">
      <span aria-hidden="true" className={`block h-[62px] w-full overflow-hidden rounded-xl ring-inset ${on ? "ring-[3px] ring-accent" : "ring-1 ring-line-strong group-hover:ring-fg-3"}`}>
        <svg viewBox="0 0 120 62" preserveAspectRatio="xMidYMid slice" className="-z-10 h-full w-full">
          <rect width="120" height="62" fill={sat ? "#6E6A45" : "#F3F1EA"} />
          <path d="M0 0h46c-6 14-20 20-22 34-1 10-12 18-24 20z" fill={sat ? "#12324A" : "#A9D3E8"} />
          <path d="M70 62c4-16 20-14 26-26 4-8 14-12 24-12v38z" fill={sat ? "#3F5A33" : "#CFE6C3"} />
          <path d="M34 62C50 40 62 46 78 26S100 6 120 4" fill="none" stroke={sat ? "#C9B98A" : "#F2B94B"} strokeWidth="3.5" />
          <path d="M52 0c2 18 14 26 30 30s26 14 30 32" fill="none" stroke={sat ? "#A89A70" : "#FFFFFF"} strokeWidth="2.5" />
        </svg>
      </span>
      <span className="flex items-center gap-1">
        {on && <Icon path={UI_ICONS.check} size={12} strokeWidth={2.6} className="text-accent" />}
        {label}
      </span>
    </button>
  );
}

export function LayersSheet({ onLegend }: { onLegend: () => void }) {
  const t = useDict();
  const m = useModules();
  const c = m.carte;
  const fx = FLUX[useArgos((s) => s.lang)];
  const layers = useArgos((s) => s.layers);
  const toggleLayer = useArgos((s) => s.toggleLayer);
  const mapSat = useArgos((s) => s.mapSat);
  const setMapSat = useArgos((s) => s.setMapSat);
  const quakesOn = useArgos((s) => s.quakesOn);
  const setQuakesOn = useArgos((s) => s.setQuakesOn);
  const wxLayers = useArgos((s) => s.wxLayers);
  const toggleWxLayer = useArgos((s) => s.toggleWxLayer);
  const permissions = useArgos((s) => s.permissions);
  const reads = (p: string) => mayRead(permissions, p);

  const row = (k: keyof LayerState, label: string, icon?: ReactNode) => (
    <SwitchRow
      key={k}
      on={layers[k]}
      onToggle={() => toggleLayer(k)}
      className="lg:min-h-9"
      label={
        <span className="flex items-center gap-2.5">
          <span className="flex w-7 shrink-0 justify-center">{icon ?? (LAYER_PIN[k] && <PinIcon spec={LAYER_PIN[k]} size={20} />)}</span>
          <span className="min-w-0 truncate">{label}</span>
        </span>
      }
    />
  );
  const line = (path: string) => <Icon path={path} size={17} className="text-fg-2" />;

  return (
    <PanelBody className="gap-4">
      <div role="group" aria-label={c.basemap} className="flex gap-3">
        <Basemap sat={false} on={!mapSat} onPick={() => setMapSat(false)} label={t.base_plan} />
        <Basemap sat on={mapSat} onPick={() => setMapSat(true)} label={t.base_sat} />
      </div>
      <PanelSection title={c.g_conduct} className="!gap-0.5">
        {row("incidents", c.search_ongoing)}
        {row("closedOps", c.closed_ops)}
        {reads("tracings:view") && row("tracings", m.traces.layer, line(UI_ICONS.outline))}
        {reads("sketches:view") && row("sketches", m.croquis.layer, line(UI_ICONS.pencil))}
        {reads("damage:view") && row("damage", c.layer_damage)}
        {row("posts", t.lg_posts)}
        {row("missions", t.ms_layer, line(UI_ICONS.send))}
      </PanelSection>
      <PanelSection title={c.g_means} className="!gap-0.5">
        {row("units", t.lg_units)}
        {row("vehicles", t.lg_veh)}
        {reads("tracking:view") && row("trackers", m.suivi.layer)}
        {reads("aviation:view") && row("aircraft", t.lg_aircraft)}
      </PanelSection>
      <PanelSection title={c.g_care} className="!gap-0.5">
        {row("hospitals", t.lg_hosp_mil)}
        {row("hospitalsCiv", t.lg_hosp_civ)}
        {row("field", t.field)}
        {row("shelters", c.lg_shelters)}
        {row("morgues", t.lg_morgues)}
      </PanelSection>
      {/* Les flux du dehors ne passent pas par l'état des couches : séismes et prévisions, servis sous `seismic:view`. */}
      {reads("seismic:view") && (
        <PanelSection title={c.layers_feeds} className="!gap-0.5">
          <SwitchRow label={t.nav_seismic} on={quakesOn} onToggle={() => setQuakesOn(!quakesOn)} className="lg:min-h-9" />
          {(["temp", "wind", "precip"] as const).map((k) => (
            <SwitchRow key={k} label={fx[`wx_${k}`]} on={wxLayers[k]} onToggle={() => toggleWxLayer(k)} className="lg:min-h-9" />
          ))}
        </PanelSection>
      )}
      <button type="button" onClick={onLegend} className="btn-discret min-h-11 self-start text-[13px] lg:min-h-9">
        <Icon path={UI_ICONS.legend} size={16} />
        {t.legend}
      </button>
    </PanelBody>
  );
}
