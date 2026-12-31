"use client";

import type { ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { FLUX } from "@/lib/i18n/flux";
import { incidentFill } from "@/lib/helpers";
import { HOSPITAL_KINDS, kindLong } from "@/lib/hospitals";
import { tpl } from "@/lib/i18n/format";
import { sevDigit } from "@/lib/map/markers";
import { HealthGlyph } from "@/components/health/HealthGlyph";
import { POST_FILL } from "@/lib/posts";
import type { AircraftRole, Severity } from "@/lib/types";
import {
  AIRCRAFT_ROLE_COLOR,
  FLOOD_SEVERITY_COLOR,
  MAP_GOLD,
  MAP_INK,
  MAP_PAPER,
  MAP_STATE,
  MORGUE_COLOR,
  NRBC_LEVEL_COLOR,
  SHELTER_COLOR,
  TRACING_COLOR,
  QUAKE_CLASS_COLOR,
} from "@/lib/map/palette";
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
    <li className="flex min-h-6 items-center gap-2.5 text-[12.5px] text-fg-2">
      <span className="flex w-5 shrink-0 items-center justify-center">{symbole}</span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** Symbole dessiné (carré d'unité, triangle d'incident, losange de convoi). */
function Forme({ children }: { children: ReactNode }) {
  return (
    <svg width={16} height={16} viewBox="-8 -8 16 16" aria-hidden="true">
      {children}
    </svg>
  );
}

/**
 * Triangle d'incident, tel que la carte le pose : le chiffre de gravité en son
 * centre (3 critique, 2 modérée, 1 faible), la coche quand il est clôturé.
 */
function Incident({ sev, closed = false }: { sev: Severity; closed?: boolean }) {
  return (
    <Forme>
      <path d="M0,-6.5 L7,5.5 L-7,5.5 Z" fill={incidentFill(sev, closed)} stroke={MAP_INK} strokeWidth={1.3} strokeLinejoin="round" />
      {closed ? (
        <path d="M-2.6,1.6 L-0.9,3.3 L2.6,-0.6" fill="none" stroke={MAP_INK} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <text x={0} y={4.2} textAnchor="middle" fontSize={7.5} fontWeight={900} fill={MAP_INK}>
          {sevDigit(sev)}
        </text>
      )}
    </Forme>
  );
}

/** Flèche d'un moyen suivi, telle que la carte la pose. */
function Fleche({ color }: { color: string }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5l7.6 18.6L12 17l-7.6 4.1z" fill={color} stroke={MAP_INK} strokeWidth={1.8} strokeLinejoin="round" />
    </svg>
  );
}

/** Point de couleur cerclé : séisme, jauge, site mortuaire. */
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
  const fx = FLUX[lang];

  return (
    <PanelBody>
      <PanelSection title={c.lg_symbols}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<Forme><rect x={-5.5} y={-5.5} width={11} height={11} fill={MAP_GOLD} stroke={MAP_INK} strokeWidth={1.5} /></Forme>}>{c.lg_units_military}</Ligne>
          <Ligne symbole={<Forme><circle r={5.8} fill={MAP_PAPER} stroke={MAP_INK} strokeWidth={1.8} /></Forme>}>{c.lg_units_civil}</Ligne>
          <Ligne symbole={<Incident sev="high" />}>{tpl(c.lg_incident, { etat: t.sev_high })}</Ligne>
          <Ligne symbole={<Incident sev="medium" />}>{tpl(c.lg_incident, { etat: t.sev_med })}</Ligne>
          <Ligne symbole={<Incident sev="low" />}>{tpl(c.lg_incident, { etat: t.sev_low })}</Ligne>
          <Ligne symbole={<Incident sev="low" closed />}>{tpl(c.lg_incident, { etat: t.st_closed })}</Ligne>
          <Ligne symbole={<Forme><path d="M0,-6.5 L6.5,0 L0,6.5 L-6.5,0 Z" fill={MAP_STATE.info} stroke={MAP_INK} strokeWidth={1.5} /></Forme>}>{t.lg_veh}</Ligne>
          <Ligne symbole={<Forme><rect x={-7.5} y={-4.5} width={15} height={9} rx={2.2} fill={POST_FILL.pco_operations} stroke={MAP_INK} strokeWidth={1.5} /></Forme>}>{t.lg_posts}</Ligne>
        </ul>
      </PanelSection>

      {/* Établissements de santé : six symboles distincts —
          hexagone = militaire, cercle = civil, pointillé = campagne. */}
      <PanelSection title={t.lg_health_net}>
        <ul className="flex flex-col gap-0.5">
          {HOSPITAL_KINDS.map((k) => (
            <Ligne key={k.kind} symbole={<HealthGlyph kind={k.kind} size={18} />}>
              {kindLong(k.kind, m.sante)}
            </Ligne>
          ))}
        </ul>
      </PanelSection>

      <PanelSection title={t.ms_layer}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<Trait color={MAP_GOLD} dashed />}>{t.ms_state_issued}</Ligne>
          <Ligne symbole={<Trait color={MAP_STATE.info} />}>{t.ms_state_accepted}</Ligne>
          <Ligne symbole={<Trait color={MAP_STATE.ok} />}>{t.ms_state_progress}</Ligne>
        </ul>
      </PanelSection>

      {voitSuivis && (
        <PanelSection title={m.suivi.layer}>
          <ul className="flex flex-col gap-0.5">
            <Ligne symbole={<Fleche color={MAP_GOLD} />}>{m.suivi.legend.military}</Ligne>
            <Ligne symbole={<Fleche color={MAP_PAPER} />}>{m.suivi.legend.civil}</Ligne>
            <Ligne symbole={<Fleche color={MAP_STATE.neutral} />}>{m.suivi.legend.old}</Ligne>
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
          <Ligne symbole={<Point color={MORGUE_COLOR.regional} />}>{m.morgue.level_regional}</Ligne>
          <Ligne symbole={<Point color={MORGUE_COLOR.city} />}>{m.morgue.level_city}</Ligne>
          <Ligne symbole={<Point color={MORGUE_COLOR.mobile} />}>{m.morgue.level_mobile}</Ligne>
          <Ligne symbole={<Point color={MORGUE_COLOR.full} />}>{m.resp.morgue_statut.full}</Ligne>
        </ul>
      </PanelSection>

      <PanelSection title={c.lg_shelters}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<Point color={SHELTER_COLOR.ok} />}>{c.lg_shelter_ok}</Ligne>
          <Ligne symbole={<Point color={SHELTER_COLOR.tight} />}>{c.lg_shelter_tight}</Ligne>
          <Ligne symbole={<Point color={SHELTER_COLOR.full} />}>{c.lg_shelter_full}</Ligne>
        </ul>
      </PanelSection>

      <PanelSection title={t.lg_aircraft}>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {ROLES.map((r) => (
            <Ligne key={r} symbole={<Point color={AIRCRAFT_ROLE_COLOR[r]} />}>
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
