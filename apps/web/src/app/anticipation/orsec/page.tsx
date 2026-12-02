"use client";

import { useMemo } from "react";
import { useArgos, useModules, useDict } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { StatTile } from "@/components/ui/StatTile";
import { StatTile as FluxStatTile } from "@/components/flux/FluxUI";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { buildOrsecBoard } from "@/lib/orsec";

/**
 * Le niveau du plan est un ÉTAT : il garde les couleurs que lui donne la barre
 * du haut (vert, ambre, orange, rouge), hors couleur de section.
 */
const LEVEL_STYLE: Record<1 | 2 | 3 | 4, { chip: string; text: string; fill: string }> = {
  1: { chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", text: "text-emerald-700 dark:text-emerald-400", fill: "bg-emerald-500" },
  2: { chip: "bg-amber-500/15 text-amber-700 dark:text-amber-400", text: "text-amber-700 dark:text-amber-400", fill: "bg-amber-500" },
  3: { chip: "bg-orange-500/15 text-orange-700 dark:text-orange-400", text: "text-orange-700 dark:text-orange-400", fill: "bg-orange-500" },
  4: { chip: "bg-danger-500/15 text-danger-600 dark:text-danger-400", text: "text-danger-600 dark:text-danger-400", fill: "bg-danger-500" },
};

/** Charge hospitalière → état : mêmes seuils que partout (75 % tendu, 90 % critique). */
function loadState(load: number): { tone: Tone; fill: string; key: "ch_sat_crit" | "note_tension" | "note_ok" } {
  if (load >= 90) return { tone: "red", fill: "bg-danger-500", key: "ch_sat_crit" };
  if (load >= 75) return { tone: "amber", fill: "bg-amber-500", key: "note_tension" };
  return { tone: "green", fill: "bg-emerald-500", key: "note_ok" };
}

/** Bascule le plein écran du navigateur (mode « grand écran » de la salle de crise). */
function toggleFullscreen() {
  if (typeof document === "undefined") return;
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}

/**
 * Tableau ORSEC — niveau, bilan et moyens lus sur les sources réelles
 * (`lib/orsec.ts`) ; organigramme, décisions et permanence tirés du catalogue
 * quand il en porte, sinon un état vide : aucune route ne les sert encore.
 */
export default function OrsecPage() {
  const m = useModules();
  const t = useDict();
  const a = m.anticipation;
  const alertLevel = useArgos((s) => s.alertLevel);
  const dashStats = useArgos((s) => s.dashStats);
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const shelters = useArgos((s) => s.shelters);
  const catalog = useArgos((s) => s.catalog);
  const b = useMemo(
    () => buildOrsecBoard({ alertLevel, dashStats, incidents, units, hospitals, shelters, catalog }),
    [alertLevel, dashStats, incidents, units, hospitals, shelters, catalog],
  );
  const levelLabel = { 1: t.lvl1, 2: t.lvl2, 3: t.lvl3, 4: t.lvl4 }[b.planLevel];
  // « NIVEAU 3 · VIGILANCE RENFORCÉE » : le chiffre est déjà dans la pastille.
  const levelName = levelLabel.includes("·") ? levelLabel.slice(levelLabel.indexOf("·") + 1).trim() : levelLabel;
  const ls = LEVEL_STYLE[b.planLevel];
  const activation = catalog.orsec.activatedAt && catalog.orsec.activatedAt !== "—" ? catalog.orsec.activatedAt : null;
  const dash = (v: number | null) => (v === null ? "—" : v);
  const load = b.hospitalLoad;
  const etat = load === null ? null : loadState(load);

  const moyens: { label: string; e: number | null; a: number | null; hint?: string }[] = [
    { label: t.nav_units, e: b.units.engaged, a: b.units.available },
    { label: t.kpi_pers, e: b.personnel.engaged, a: b.personnel.available, hint: m.orsec.personnel_hint },
    { label: t.lg_veh, e: b.vehicles.engaged, a: b.vehicles.available },
  ];

  return (
    <div className="flex animate-fade-in flex-col gap-4">
      {/* État du plan — le niveau est celui que sert `/alert-level`. */}
      {/* Le bloc du niveau garde une largeur plancher : en dessous, l'activation
          et le bouton passent à la ligne au lieu de le recouvrir. */}
      <section aria-label={m.orsec.plan_level} className="carte flex flex-wrap items-center gap-x-6 gap-y-4 p-4">
        <div className="flex min-w-[15rem] flex-1 items-center gap-4">
          <div aria-hidden className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[30px] font-semibold leading-none tabular-nums ${ls.chip}`}>
            {b.planLevel}
          </div>
          <div className="min-w-0">
            <p className="surtitre">{m.orsec.plan_level}</p>
            <h2 className={`mt-0.5 text-lg font-semibold leading-snug lowercase first-letter:uppercase ${ls.text}`}>{levelName}</h2>
            <div role="img" aria-label={tpl(a.orsec.level_scale, { n: b.planLevel })} className="mt-2 flex w-40 max-w-full gap-1">
              {([1, 2, 3, 4] as const).map((n) => (
                <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= b.planLevel ? ls.fill : "bg-surface-3"}`} />
              ))}
            </div>
          </div>
        </div>
        {activation && (
          <dl className="min-w-0">
            <dt className="surtitre">{m.orsec.activated}</dt>
            <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-fg">{activation}</dd>
          </dl>
        )}
        <button
          type="button"
          className="btn-secondaire ms-auto min-h-[36px] px-3 text-[13px] max-lg:min-h-[44px]"
          title={a.orsec.fullscreen_hint}
          onClick={toggleFullscreen}
        >
          <Icon path={UI_ICONS.expand} size={15} />
          {m.orsec.big_screen}
        </button>
      </section>

      {/* Bilan humain : quatre chiffres clés. « Secourus » n'a pas encore de source. */}
      <section aria-labelledby="orsec-bilan" className="flex flex-col gap-2.5">
        <h2 id="orsec-bilan" className="surtitre">{m.orsec.casualties}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={m.orsec.n_dead} value={b.casualties.dead} icon={KPI_ICONS.incidents} tint="danger" />
          <StatTile label={m.orsec.n_injured} value={b.casualties.injured} icon={UI_ICONS.ambulance} tint="amber" />
          <StatTile label={m.orsec.n_missing} value={b.casualties.missing} icon={UI_ICONS.search} tint="gray" />
          <FluxStatTile
            label={m.orsec.n_rescued}
            value={dash(b.casualties.rescued)}
            icon={UI_ICONS.shield}
            iconWrap="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            sub={b.casualties.rescued === null ? m.orsec.not_provided : undefined}
          />
        </div>
      </section>

      {/* Moyens, charge hospitalière, abris */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title={m.orsec.resources}>
          <ul className="flex flex-col gap-3.5">
            {moyens.map((r) => {
              const total = (r.e ?? 0) + (r.a ?? 0);
              return (
                <li key={r.label}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="min-w-0 text-[13px] text-fg">
                      {r.label}
                      {r.hint && <span className="block text-xs text-fg-3">{r.hint}</span>}
                    </span>
                    {r.e === null ? (
                      <span className="text-[13px] text-fg-3">{m.orsec.not_provided}</span>
                    ) : (
                      <span className="text-[13px] tabular-nums text-fg-2">
                        <strong className="font-semibold text-fg">{tpl(a.orsec.engaged_n, { n: r.e })}</strong>
                        {r.a !== null && <> · {tpl(a.orsec.available_n, { n: r.a })}</>}
                      </span>
                    )}
                  </div>
                  {r.e !== null && total > 0 && (
                    <div className="mt-1.5">
                      <ProgressBar value={(r.e / total) * 100} fill="bg-accent-fill" />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title={m.orsec.hospitals} actions={etat ? <Pill tone={etat.tone} label={m.analytics[etat.key]} size="sm" /> : undefined}>
          <div className="flex h-full flex-col justify-center gap-3">
            <div className="flex items-baseline gap-2">
              <span className={`text-4xl font-semibold leading-none tracking-tight tabular-nums ${load === null ? "text-fg-3" : "text-fg"}`}>
                {load === null ? "—" : `${load} %`}
              </span>
              <span className="text-xs text-fg-2">{m.orsec.load}</span>
            </div>
            {load !== null && etat && <ProgressBar value={load} fill={etat.fill} height="h-2" />}
            {load === null && <p className="text-xs text-fg-3">{m.analytics.note_no_reports}</p>}
          </div>
        </Panel>

        <Panel title={m.orsec.shelters}>
          <div className="flex h-full items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-700 dark:text-blue-400">
              <Icon path={NAV_ICONS.shelters} size={22} />
            </span>
            <div>
              <div className="text-4xl font-semibold leading-none tracking-tight tabular-nums text-fg">{b.sheltersActive}</div>
              <div className="mt-1.5 text-xs text-fg-2">{a.orsec.shelters_active}</div>
            </div>
          </div>
        </Panel>
      </div>

      {/* Organisation + décisions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title={m.orsec.org}>
          {b.org.length === 0 ? (
            <EmptyState label={m.orsec.org_empty} />
          ) : (
            <ul className="flex flex-col">
              {b.org.map((o, i) => (
                <li key={i} className="flex items-center gap-3 border-b border-line/60 py-2.5 first:pt-0 last:border-b-0 last:pb-0">
                  <Avatar nom={o.name} size={32} />
                  <div className="min-w-0">
                    <div className="break-words text-[13px] font-semibold leading-snug text-fg">{o.name}</div>
                    <div className="break-words text-xs leading-snug text-fg-2">{o.role}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={m.orsec.decisions} className="lg:col-span-2">
          {b.decisions.length === 0 ? (
            <EmptyState label={m.orsec.decisions_empty} />
          ) : (
            <ol className="flex flex-col">
              {b.decisions.map((d, i) => (
                <li key={i} className="flex gap-3 border-b border-line/60 py-3 first:pt-0 last:border-b-0 last:pb-0 sm:gap-4">
                  <span className="w-12 shrink-0 pt-0.5 font-mono text-xs tabular-nums text-fg-3 sm:w-14">{d.time}</span>
                  <div className="min-w-0">
                    <p className="break-words text-sm leading-snug text-fg">{d.decision}</p>
                    <p className="mt-1 text-xs font-medium text-fg-2">{d.author}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      {/* Officiers de permanence */}
      <Panel title={m.orsec.roster}>
        {b.duty.length === 0 ? (
          <EmptyState label={m.orsec.duty_empty} />
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {b.duty.map((d, i) => (
              <li key={i} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
                <Avatar nom={d.name} size={32} />
                <div className="min-w-0">
                  <div className="break-words text-[13px] font-semibold leading-snug text-fg">{d.name}</div>
                  <div className="break-words text-xs leading-snug text-fg-2">{d.role}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
