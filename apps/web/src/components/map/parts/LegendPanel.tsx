"use client";

import type { ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { FLUX } from "@/lib/i18n/flux";
import { HOSPITAL_KINDS } from "@/lib/hospitals";
import { HealthGlyph } from "@/components/health/HealthGlyph";
import { POST_FILL } from "@/lib/posts";
import type { AircraftRole } from "@/lib/types";
import {
  AIRCRAFT_ROLE_COLOR,
  FLOOD_SEVERITY_COLOR,
  MAP_GOLD,
  MAP_INK,
  MAP_STATE,
  MORGUE_COLOR,
  NRBC_LEVEL_COLOR,
  QUAKE_CLASS_COLOR,
} from "@/lib/map/palette";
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
  const fx = FLUX[lang];

  return (
    <PanelBody>
      <PanelSection title={c.lg_symbols}>
        <ul className="flex flex-col gap-0.5">
          <Ligne symbole={<Forme><rect x={-5.5} y={-5.5} width={11} height={11} fill={MAP_GOLD} stroke={MAP_INK} strokeWidth={1.5} /></Forme>}>{t.lg_units}</Ligne>
          <Ligne symbole={<Forme><path d="M0,-6.5 L7,5.5 L-7,5.5 Z" fill={MAP_STATE.danger} stroke={MAP_INK} strokeWidth={1.3} strokeLinejoin="round" /></Forme>}>
            {t.nav_inc} · {t.sev_high}
          </Ligne>
          <Ligne symbole={<Forme><path d="M0,-6.5 L7,5.5 L-7,5.5 Z" fill={MAP_STATE.warn} stroke={MAP_INK} strokeWidth={1.3} strokeLinejoin="round" /></Forme>}>
            {t.nav_inc} · {t.sev_med}
          </Ligne>
          <Ligne symbole={<Forme><path d="M0,-6.5 L7,5.5 L-7,5.5 Z" fill={MAP_STATE.neutral} stroke={MAP_INK} strokeWidth={1.3} strokeLinejoin="round" /></Forme>}>
            {t.nav_inc} · {t.sev_low}
          </Ligne>
          <Ligne symbole={<Forme><path d="M0,-6.5 L6.5,0 L0,6.5 L-6.5,0 Z" fill={MAP_STATE.info} stroke={MAP_INK} strokeWidth={1.5} /></Forme>}>{t.lg_veh}</Ligne>
          <Ligne symbole={<Forme><rect x={-7.5} y={-4.5} width={15} height={9} rx={2.2} fill={POST_FILL.opcom} stroke={MAP_INK} strokeWidth={1.5} /></Forme>}>{t.lg_posts}</Ligne>
        </ul>
      </PanelSection>

      {/* Établissements de santé : six symboles distincts —
          hexagone = militaire, cercle = civil, pointillé = campagne. */}
      <PanelSection title={t.lg_health_net}>
        <ul className="flex flex-col gap-0.5">
          {HOSPITAL_KINDS.map((k) => (
            <Ligne key={k.kind} symbole={<HealthGlyph kind={k.kind} size={18} />}>
              {k.long}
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

      <PanelSection title={t.lg_aircraft}>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {ROLES.map((r) => (
            <Ligne key={r} symbole={<Point color={AIRCRAFT_ROLE_COLOR[r]} />}>
              {t[`acft_role_${r}` as keyof typeof t] as string}
            </Ligne>
          ))}
        </ul>
      </PanelSection>
    </PanelBody>
  );
}
