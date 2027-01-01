"use client";

// ============================================================================
// IRIS — un séisme : ce qu'il a pu toucher, et ce qui peut suivre
//
// D'après la magnitude et la distance : jusqu'où il a été ressenti, les
// chefs-lieux et les moyens à vérifier d'abord, la probabilité de répliques,
// les opérations et les plans déjà là. Ce sont des estimations publiées, dites
// comme telles : elles disent où regarder, pas ce qui est détruit.
// ============================================================================

import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { HREF, incidentHref, simQuakeHref } from "@/lib/nav";
import { NAV_ICONS, TYPE_ICONS, UI_ICONS } from "@/lib/icons";
import { BulletRows } from "@/components/charts/BulletRows";
import { HeatMatrix } from "@/components/charts/HeatMatrix";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { LEVEL_SIGNAL } from "@/components/anticipation/parts";
import { INTENSITY, intensityLevel } from "@/components/anticipation/quakes";
import { FITTED_KM } from "@/lib/quake/intensity";
import { replayable } from "@/lib/quake/result";
import type { QuakeImpactView } from "@/lib/anticipation/vigilance";

const PROVINCES = 8;
const SITES = 7;
const SITE_ICON = { hospital: NAV_ICONS.hospitals, shelter: NAV_ICONS.shelters, unit: NAV_ICONS.opsnet } as const;
const siteHref = (s: QuakeImpactView["sites"][number]): string =>
  s.kind === "hospital" ? HREF.hospitals : s.kind === "shelter" ? `${HREF.shelters}?abri=${encodeURIComponent(s.id)}` : `${HREF.opsnet}?unite=${encodeURIComponent(s.id)}`;

export function QuakeSheet({ view, onMap }: { view: QuakeImpactView; /** Absent quand la carte opérationnelle est fermée au compte. */ onMap?: () => void }) {
  const s = useModules().veille.seismo;
  const q = useModules().veille.quakes;
  const { n, pct, dayTime } = useFormat();
  const setSelHosp = useArgos((st) => st.setSelHosp);
  const { quake, reach, provinces, sites, kinds, aftershocks, operations, plans } = view;
  const one = (x: number) => n(x, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const km = (x: number) => tpl(q.km, { n: n(Math.round(x)) });
  /** Une portée : nulle part, une distance, ou « plus de 300 km » au-delà de ce que l'équation a mesuré. */
  const upTo = (x: number) => (x <= 0 ? s.nowhere : x > FITTED_KM ? tpl(s.beyond, { km: km(FITTED_KM) }) : km(x));
  const felt = reach.felt > 0;
  const level = intensityLevel(quake.intensity);
  const facts = [
    { label: s.near, value: one(quake.intensity), cls: level > 1 ? SIGNAL_TEXT[LEVEL_SIGNAL[level]] : "text-fg" },
    { label: s.felt_to, value: upTo(reach.felt), cls: "text-fg" },
    { label: s.damage_to, value: upTo(reach.damage), cls: reach.damage > 0 ? SIGNAL_TEXT.high : "text-fg" },
    { label: s.provinces_hit, value: n(provinces.length), cls: "text-fg" },
  ];
  // La réplique qui compte : la plus forte sous la magnitude du choc.
  const next = [...aftershocks].reverse().find((a) => a.mag < quake.mag) ?? aftershocks[0];
  const odds = (p: number) => (p < 0.01 ? "< 1 %" : pct(Math.round(p * 100)));

  return (
    <>
      <DashPanel
        title={tpl(s.sheet_title, { m: one(quake.mag), place: quake.place })}
        insight={tpl(s.sheet_when, { time: dayTime(quake.time), depth: km(quake.depth), km: n(quake.km), province: quake.province })}
        actions={
          <>
            {/* Le simulateur rejoue ce séisme sur la grande carte, avec les moyens : d'autres hypothèses s'y essaient, et un scénario s'en tire. */}
            {replayable(quake.mag) && (
              <ScreenLink href={simQuakeHref(quake)} className="btn-discret min-h-[36px] text-[13px] max-lg:min-h-[44px]">
                <Icon path={TYPE_ICONS.earthquake} size={14} /> {s.simulate}
              </ScreenLink>
            )}
            {onMap && (
              <button type="button" className="btn-discret min-h-[36px] text-[13px] max-lg:min-h-[44px]" onClick={onMap}>
                <Icon path={UI_ICONS.map} size={14} /> {s.on_map}
              </button>
            )}
          </>
        }
        className={SPAN.full}
      >
        <div className="flex flex-col gap-3">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-4">
            {facts.map((f) => (
              <div key={f.label} className="flex flex-col-reverse justify-end gap-1 border-s-2 border-line ps-3">
                <dt className="text-xs leading-snug text-fg-2">{f.label}</dt>
                <dd className={`text-xl font-semibold leading-tight tabular-nums ${f.cls}`}>{f.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs leading-snug text-fg-3">{felt ? s.estimate : `${s.calm} ${s.estimate}`}</p>
        </div>
      </DashPanel>

      {provinces.length > 0 && (
        <DashPanel
          title={s.provinces_title}
          className={SPAN.third}
          table={{ headers: [q.near, q.intensity, s.at_km.replace("{km} ", "")], rows: provinces.map((p) => ({ key: p.province, cells: [p.province, one(p.intensity), n(p.km)] })) }}
        >
          <BulletRows
            label={s.provinces_title}
            marks={[{ at: INTENSITY.yellow * 10, label: s.marks.felt }, { at: INTENSITY.orange * 10, label: s.marks.damage }]}
            rows={provinces.slice(0, PROVINCES).map((p) => ({ key: p.province, label: p.province, sub: tpl(s.at_km, { km: n(p.km) }), pct: p.intensity * 10, signal: LEVEL_SIGNAL[intensityLevel(p.intensity)], value: one(p.intensity) }))}
          />
        </DashPanel>
      )}

      {felt && (
        <DashPanel
          title={s.sites_title}
          className={SPAN.third}
          insight={tpl(s.sites_insight, { n: n(sites.length) })}
          empty={kinds.length === 0 ? s.sites_closed : sites.length === 0 && s.sites_none}
          table={{ headers: [s.sites_title, q.intensity, s.at_km.replace("{km} ", "")], rows: sites.map((x) => ({ key: `${x.kind}-${x.id}`, cells: [`${x.name} (${s.kind[x.kind]})`, one(x.intensity), n(x.km)] })) }}
        >
          <ul className="flex flex-col divide-y divide-line/60">
            {sites.slice(0, SITES).map((x) => (
              <li key={`${x.kind}-${x.id}`} className="flex items-start gap-2.5 py-2 first:pt-0">
                <Icon path={SITE_ICON[x.kind]} size={15} className="mt-0.5 shrink-0 text-sec" />
                <span className="min-w-0 flex-1">
                  <ScreenLink href={siteHref(x)} onClick={x.kind === "hospital" ? () => setSelHosp(x.id) : undefined} dir="auto" className="block text-[13px] leading-snug text-fg underline-offset-2 [text-align:match-parent] hover:underline" text="block text-[13px] leading-snug text-fg [text-align:match-parent]">{x.name}</ScreenLink>
                  <span className="block text-[11px] text-fg-3">{`${s.kind[x.kind]} · ${x.town} · ${tpl(s.at_km, { km: n(x.km) })}`}</span>
                </span>
                <span className={`shrink-0 text-xs font-semibold tabular-nums ${SIGNAL_TEXT[LEVEL_SIGNAL[intensityLevel(x.intensity)]]}`}>{tpl(s.intensity_of, { n: one(x.intensity) })}</span>
              </li>
            ))}
          </ul>
          {sites.length > SITES && <p className="pt-2 text-[11px] text-fg-3">{tpl(s.more, { n: n(sites.length - SITES) })}</p>}
        </DashPanel>
      )}

      {(felt || aftershocks.length > 0) && (
        <div className={`flex flex-col gap-3 lg:gap-4 ${SPAN.third}`}>
          <DashPanel title={s.after_title} insight={next && tpl(s.after_insight, { m: one(next.mag), p: odds(next.week) })} empty={aftershocks.length === 0 && s.after_none}>
            <div className="flex flex-col gap-2">
              <HeatMatrix
                caption={s.after_title}
                corner={s.after_mag}
                columns={[{ key: "d", label: s.after_day }, { key: "w", label: s.after_week }, { key: "m", label: s.after_month }]}
                rows={aftershocks.map((a) => ({ key: `${a.mag}`, label: tpl(s.after_from, { m: one(a.mag) }), cells: [a.day, a.week, a.month].map((p) => ({ text: odds(p), level: p })) }))}
              />
              <p className="text-[11px] leading-snug text-fg-3">{s.after_note}</p>
            </div>
          </DashPanel>
          <DashPanel title={s.ops_title} className="flex-1">
            <ul className="flex flex-col gap-2 text-[13px]">
              {operations.length === 0 && <li className="text-fg-2">{s.ops_none}</li>}
              {operations.map((o) => (
                <li key={o.id} className="flex items-baseline justify-between gap-3">
                  <ScreenLink href={incidentHref(o.id)} dir="auto" className="min-w-0 text-fg underline-offset-2 [text-align:match-parent] hover:underline" text="min-w-0 text-fg [text-align:match-parent]">{o.title}</ScreenLink>
                  <span className="shrink-0 text-xs tabular-nums text-fg-3">{km(o.km)}</span>
                </li>
              ))}
              {plans && (plans.length === 0 ? (
                <li className="border-t border-line/60 pt-2"><ScreenLink href={HREF.plans} className={`${SIGNAL_TEXT.crit} underline-offset-2 hover:underline`} text={SIGNAL_TEXT.crit}>{s.plans_none}</ScreenLink></li>
              ) : plans.map((p) => (
                <li key={p.id} className="flex items-baseline justify-between gap-3 border-t border-line/60 pt-2">
                  <ScreenLink href={HREF.plans} dir="auto" className="min-w-0 text-fg underline-offset-2 [text-align:match-parent] hover:underline" text="min-w-0 text-fg [text-align:match-parent]">{p.name}</ScreenLink>
                  <span className={`shrink-0 text-xs ${SIGNAL_TEXT[p.triggered ? "info" : "warn"]}`}>{p.triggered ? s.plans_on : s.plans_ready}</span>
                </li>
              )))}
            </ul>
          </DashPanel>
        </div>
      )}
    </>
  );
}
