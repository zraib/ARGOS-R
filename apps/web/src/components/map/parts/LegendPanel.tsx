"use client";

import type { ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { FLUX } from "@/lib/i18n/flux";
import { HAB_ORDER } from "@/lib/damage";
import { HOSPITAL_KINDS, kindLong } from "@/lib/hospitals";
import { tpl } from "@/lib/i18n/format";
import { aircraftPin, convoyPin, damagePin, incidentPin, morguePin, postPin, shelterPin, sketchIcon, trackPin, unitPin } from "@/lib/map/markers";
import { PinIcon } from "@/components/map/PinIcon";
import { HealthGlyph } from "@/components/health/HealthGlyph";
import { POST_FILL } from "@/lib/posts";
import type { AircraftRole, Severity } from "@/lib/types";
import { FLOOD_SEVERITY_COLOR, MAP_GOLD, MAP_STATE, NRBC_LEVEL_COLOR, QUAKE_CLASS_COLOR, SKETCH_COLOR, TRACING_COLOR } from "@/lib/map/palette";
import { mayRead } from "@/lib/permissions";
import { MAP_CREDITS, TILES_MODE } from "@/lib/map/tiles";
import { TracingSymbol } from "@/components/tracings/TracingSymbol";
import { PanelBody, PanelSection } from "@/components/map/parts/Panel";

// ============================================================================
// Panneau « Légende » : chaque symbole et chaque teinte de la carte, à côté de
// son nom. Les couleurs viennent de `lib/map/palette.ts`, la source que lisent
// aussi les marqueurs et les couches : la légende ne peut pas mentir.
// ============================================================================

/** Une ligne de légende : le symbole, puis son libellé. */
function Ligne({ symbole, children }: { symbole: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-h-8 items-center gap-2.5 text-[12.5px] text-fg-2">
      <span className="flex w-7 shrink-0 items-center justify-center">{symbole}</span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** Une opération, telle que la carte la pose. */
const operation = (sev: Severity, st: "prog" | "closed" = "prog") => incidentPin({ id: "", titre: "", type: "", sev, st }, undefined);

const suivi = (civil: boolean, old: boolean) => trackPin({ label: "", civil, old, headingDeg: 0 });
const abri = (occupants: number) => shelterPin({ nom: "", capacity: 100, occupants, side: "civil" });

/** Point de couleur cerclé : séisme, jauge. */
function Point({ color }: { color: string }) {
  return <span aria-hidden="true" className="h-3 w-3 rounded-full ring-1 ring-fg/30" style={{ background: color }} />;
}

/** Aplat de zone : panache, emprise. */
function Aplat({ color }: { color: string }) {
  return <span aria-hidden="true" className="h-3 w-4 rounded-sm" style={{ background: `${color}55`, boxShadow: `inset 0 0 0 1.5px ${color}` }} />;
}

/** Trait d'un ordre en cours : plein une fois pris en charge, tireté tant qu'il attend. */
function Trait({ color, dashed = false }: { color: string; dashed?: boolean }) {
  return (
    <svg width={20} height={8} viewBox="0 0 20 8" aria-hidden="true">
      <line x1={1} y1={4} x2={19} y2={4} stroke={color} strokeWidth={3} strokeLinecap="round" strokeDasharray={dashed ? "4 4" : undefined} />
    </svg>
  );
}

const ROLES: readonly AircraftRole[] = ["waterbomber", "helicopter", "observation", "transport", "medevac"];

export function LegendPanel() {
  const t = useDict();
  const m = useModules();
  const c = m.carte;
  const lang = useArgos((s) => s.lang);
  const voitSuivis = mayRead(useArgos((s) => s.permissions), "tracking:view");
  const voitDegats = mayRead(useArgos((s) => s.permissions), "damage:view");
  const etats = m.conduite.damage.states.any;
  const fx = FLUX[lang];

  return (
    <PanelBody>
      <PanelSection title={c.lg_symbols}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<PinIcon spec={operation("high")} />}>{tpl(c.lg_incident, { etat: t.sev_high })}</Ligne>
          <Ligne symbole={<PinIcon spec={operation("medium")} />}>{tpl(c.lg_incident, { etat: t.sev_med })}</Ligne>
          <Ligne symbole={<PinIcon spec={operation("low")} />}>{tpl(c.lg_incident, { etat: t.sev_low })}</Ligne>
          <Ligne symbole={<PinIcon spec={operation("low", "closed")} />}>{tpl(c.lg_incident, { etat: t.st_closed })}</Ligne>
          <Ligne symbole={<PinIcon spec={unitPin({ id: "", nom: "", corps: "far" })} />}>{c.lg_units_military}</Ligne>
          <Ligne symbole={<PinIcon spec={unitPin({ id: "", nom: "", corps: "pc" })} />}>{c.lg_units_civil}</Ligne>
          <Ligne symbole={<PinIcon spec={convoyPin({ id: "", delayMin: 0, position: { source: "tracker" } })} />}>{t.lg_veh}</Ligne>
          <Ligne symbole={<PinIcon spec={postPin("PC", POST_FILL.pct_operations)} size={18} />}>{t.lg_posts}</Ligne>
        </ul>
      </PanelSection>

      {/* Établissements de santé : la forme dit le côté, le signe dit l'hôpital ou sa tente. */}
      <PanelSection title={t.lg_health_net}>
        <ul className="flex flex-col gap-0.5">
          {HOSPITAL_KINDS.map((k) => (
            <Ligne key={k.kind} symbole={<HealthGlyph kind={k.kind} size={24} />}>
              {kindLong(k.kind, m.sante)}
            </Ligne>
          ))}
        </ul>
      </PanelSection>

      <PanelSection title={t.ms_layer}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<Trait color={MAP_GOLD} dashed />}>{t.ms_state_issued}</Ligne>
          <Ligne symbole={<Trait color={MAP_STATE.info} />}>{t.ms_state_accepted}</Ligne>
          <Ligne symbole={<Trait color={MAP_STATE.ok} />}>{t.ms_en_route}</Ligne>
        </ul>
      </PanelSection>

      {voitSuivis && (
        <PanelSection title={m.suivi.layer}>
          <ul className="flex flex-col gap-0.5">
            <Ligne symbole={<PinIcon spec={suivi(false, false)} />}>{m.suivi.legend.military}</Ligne>
            <Ligne symbole={<PinIcon spec={suivi(true, false)} />}>{m.suivi.legend.civil}</Ligne>
            <Ligne symbole={<PinIcon spec={suivi(false, true)} />}>{m.suivi.legend.old}</Ligne>
          </ul>
        </PanelSection>
      )}

      {voitDegats && (
        <PanelSection title={c.layer_damage}>
          <ul className="flex flex-col gap-0.5">
            {HAB_ORDER.map((h) => (
              <Ligne key={h} symbole={<PinIcon spec={damagePin({ kind: "housing", habitability: h, building: "" })} />}>{etats[h]}</Ligne>
            ))}
          </ul>
        </PanelSection>
      )}

      <PanelSection title={m.traces.layer}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<Trait color={TRACING_COLOR.forbidden} />}>{m.traces.legend.forbidden}</Ligne>
          <Ligne symbole={<Trait color={TRACING_COLOR.rescue} />}>{m.traces.legend.rescue}</Ligne>
          <Ligne symbole={<Trait color={TRACING_COLOR.evacuate} />}>{m.traces.legend.evacuate}</Ligne>
          <Ligne symbole={<Trait color={TRACING_COLOR.evacuation} />}>{m.traces.legend.evacuation}</Ligne>
          <Ligne symbole={<Trait color={TRACING_COLOR.detour} />}>{m.traces.legend.detour}</Ligne>
          <Ligne symbole={<Trait color={MAP_STATE.neutral} dashed />}>{m.traces.legend.planned}</Ligne>
          <Ligne symbole={<TracingSymbol kind="roadblock" rule="closed" size={18} />}>{m.traces.legend.roadblock}</Ligne>
        </ul>
      </PanelSection>

      <PanelSection title={m.croquis.layer}>
        <ul className="flex flex-col gap-0.5">
          <Ligne
            symbole={
              <svg width={20} height={14} viewBox="0 0 20 14" aria-hidden="true">
                <rect x={2} y={2} width={16} height={10} rx={2} fill={`${SKETCH_COLOR.blue}22`} stroke={SKETCH_COLOR.blue} strokeWidth={2.2} strokeLinecap="round" strokeDasharray="0.1 3.7" />
              </svg>
            }
          >
            {m.croquis.legend.zone}
          </Ligne>
          <Ligne symbole={<Trait color={SKETCH_COLOR.blue} />}>{m.croquis.legend.line}</Ligne>
          <Ligne symbole={<PinIcon spec={sketchIcon({ kind: "point", color: "blue" })} size={18} />}>{m.croquis.legend.point}</Ligne>
        </ul>
      </PanelSection>

      <PanelSection title={t.nrbc_panel}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<Aplat color={NRBC_LEVEL_COLOR.danger} />}>{t.nrbc_lvl_danger}</Ligne>
          <Ligne symbole={<Aplat color={NRBC_LEVEL_COLOR.protection} />}>{t.nrbc_lvl_protection}</Ligne>
          <Ligne symbole={<Aplat color={NRBC_LEVEL_COLOR.vigilance} />}>{t.nrbc_lvl_vigilance}</Ligne>
        </ul>
      </PanelSection>

      <PanelSection title={t.flood_feed}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<Point color={FLOOD_SEVERITY_COLOR.extreme} />}>{t.flood_sev_extreme}</Ligne>
          <Ligne symbole={<Point color={FLOOD_SEVERITY_COLOR.severe} />}>{t.flood_sev_severe}</Ligne>
          <Ligne symbole={<Point color={FLOOD_SEVERITY_COLOR.above_normal} />}>{t.flood_sev_above}</Ligne>
          <Ligne symbole={<Point color={FLOOD_SEVERITY_COLOR.no_flooding} />}>{t.flood_sev_none}</Ligne>
          <Ligne symbole={<Point color={FLOOD_SEVERITY_COLOR.unknown} />}>{t.flood_sev_unknown}</Ligne>
        </ul>
      </PanelSection>

      <PanelSection title={`${t.nav_seismic} · ${fx.seis_col_mag}`}>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          <Ligne symbole={<Point color={QUAKE_CLASS_COLOR.strong} />}>{c.lg_quake_strong}</Ligne>
          <Ligne symbole={<Point color={QUAKE_CLASS_COLOR.moderate} />}>{c.lg_quake_moderate}</Ligne>
          <Ligne symbole={<Point color={QUAKE_CLASS_COLOR.light} />}>{c.lg_quake_light}</Ligne>
          <Ligne symbole={<Point color={QUAKE_CLASS_COLOR.minor} />}>{c.lg_quake_minor}</Ligne>
        </ul>
      </PanelSection>

      <PanelSection title={t.lg_morgues}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<PinIcon spec={morguePin({ nom: "", statut: "op" }, "civil")} />}>{t.lg_morgues}</Ligne>
          <Ligne symbole={<PinIcon spec={morguePin({ nom: "", statut: "full" }, "civil")} />}>{m.resp.morgue_statut.full}</Ligne>
        </ul>
      </PanelSection>

      <PanelSection title={c.lg_shelters}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<PinIcon spec={abri(20)} />}>{c.lg_shelter_ok}</Ligne>
          <Ligne symbole={<PinIcon spec={abri(88)} />}>{c.lg_shelter_tight}</Ligne>
          <Ligne symbole={<PinIcon spec={abri(100)} />}>{c.lg_shelter_full}</Ligne>
        </ul>
      </PanelSection>

      <PanelSection title={t.lg_aircraft}>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {ROLES.map((r) => (
            <Ligne key={r} symbole={<PinIcon spec={aircraftPin("", r, "airborne", 0)} />}>
              {t[`acft_role_${r}` as keyof typeof t] as string}
            </Ligne>
          ))}
        </ul>
      </PanelSection>

      {/* Les fournisseurs du fond externe : nommés ici, pas sur la carte. */}
      {TILES_MODE === "external" && (
        <PanelSection title={c.lg_sources}>
          <ul dir="ltr" className="flex flex-col gap-0.5 text-[11.5px] leading-snug text-fg-3 rtl:text-right">
            {MAP_CREDITS.map(({ name, href }) => (
              <li key={name}>
                {href ? (
                  <a href={href} target="_blank" rel="noreferrer noopener" className="inline-flex items-center underline-offset-2 hover:text-fg hover:underline max-lg:min-h-[44px]">
                    {name}
                  </a>
                ) : (
                  name
                )}
              </li>
            ))}
          </ul>
        </PanelSection>
      )}
    </PanelBody>
  );
}
