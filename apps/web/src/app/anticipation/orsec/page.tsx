"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useArgos, useModules, useDict } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { StatTile } from "@/components/ui/StatTile";
import { Pill } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { TOLL_KEYS, type TollKey } from "@/lib/casualties";
import { entrerPleinEcran } from "@/lib/kiosque";
import { buildOrsecBoard } from "@/lib/orsec";
import { loadState } from "@/app/anticipation/_parts/load";
import { Notice } from "@/app/administration/_parts/AdminUI";
import { PlanControl } from "./_parts/PlanControl";
import { PostsPanel } from "./_parts/PostsPanel";
import { JournalPanel } from "./_parts/JournalPanel";

/**
 * Le niveau du plan est un ÉTAT : il garde les couleurs que lui donne la barre
 * du haut (vert, ambre, orange, rouge), hors couleur de section.
 */
const LEVEL_STYLE: Record<1 | 2 | 3 | 4, { chip: string; text: string; fill: string }> = {
  1: { chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", text: "text-emerald-700 dark:text-emerald-400", fill: "bg-emerald-500" },
  2: { chip: "bg-amber-500/15 text-amber-800 dark:text-amber-400", text: "text-amber-800 dark:text-amber-400", fill: "bg-amber-500" },
  3: { chip: "bg-orange-500/15 text-orange-800 dark:text-orange-400", text: "text-orange-800 dark:text-orange-400", fill: "bg-orange-500" },
  4: { chip: "bg-danger-500/15 text-red-700 dark:text-danger-400", text: "text-red-700 dark:text-danger-400", fill: "bg-danger-500" },
};

/** Icône et teinte de chaque nature du bilan : seuls les décès portent le rouge. */
const TOLL_TILE: Record<TollKey, { icon: string; tint: "danger" | "amber" | "gray" }> = {
  dead: { icon: KPI_ICONS.incidents, tint: "danger" },
  contaminated: { icon: UI_ICONS.alert, tint: "amber" },
  infected: { icon: UI_ICONS.alert, tint: "amber" },
  injured: { icon: UI_ICONS.ambulance, tint: "amber" },
  missing: { icon: UI_ICONS.search, tint: "gray" },
};

/** Le tableau seul sur le mur de la salle de crise : ni menus ni saisie, tout en plus grand. Échap en sort. */
function Mur({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return createPortal(
    <div data-mur className="fixed inset-x-0 bottom-0 top-[var(--bandeau)] z-[80] overflow-y-auto bg-app p-6 font-sans text-fg" style={{ zoom: 1.25 }}>
      {children}
    </div>,
    document.body,
  );
}

/**
 * Tableau ORSEC — niveau, bilan et moyens lus sur les sources réelles
 * (`lib/orsec.ts`) ; plan, organigramme, permanence et main courante tenus par
 * le serveur (`/orsec`, ADR 0018), modifiables selon les droits du rôle.
 */
export default function OrsecPage() {
  const m = useModules();
  const t = useDict();
  const a = m.anticipation;
  const fmt = useFormat();
  const alertLevel = useArgos((s) => s.alertLevel);
  const dashStats = useArgos((s) => s.dashStats);
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const shelters = useArgos((s) => s.shelters);
  // Sans le droit de lire les mouvements, la ligne des convois se tait.
  const movements = useArgos((s) => (s.transportBoard ? s.movements : null));
  const tenu = useArgos((s) => s.orsecBoard);
  const orsecStatus = useArgos((s) => s.orsecStatus);
  const loadOrsec = useArgos((s) => s.loadOrsec);
  const permissions = useArgos((s) => s.permissions);
  const [mur, setMur] = useState(false);
  const fermer = useCallback(() => setMur(false), []);
  // Relu à l'ouverture et quand les droits du rôle arrivent ou changent ; les
  // autres postes le font relire par le flux temps réel.
  useEffect(() => {
    void loadOrsec();
  }, [loadOrsec, permissions]);
  // Sur le mur, le tableau se lit : aucun geste n'y est proposé.
  const board = useMemo(() => (tenu && mur ? { ...tenu, canRecord: false, canManage: false, canOrganise: false } : tenu), [tenu, mur]);
  const b = useMemo(
    () => buildOrsecBoard({ alertLevel, dashStats, incidents, units, hospitals, shelters, movements, board }),
    [alertLevel, dashStats, incidents, units, hospitals, shelters, movements, board],
  );
  const levelLabel = { 1: t.lvl1, 2: t.lvl2, 3: t.lvl3, 4: t.lvl4 }[b.planLevel];
  // « NIVEAU 3 · VIGILANCE RENFORCÉE » : le chiffre est déjà dans la pastille.
  const levelName = levelLabel.includes("·") ? levelLabel.slice(levelLabel.indexOf("·") + 1).trim() : levelLabel;
  const ls = LEVEL_STYLE[b.planLevel];
  const load = b.hospitalLoad;
  const etat = load === null ? null : loadState(load);

  const moyens: { label: string; e: number; a: number; hint?: string }[] = [
    { label: t.nav_units, e: b.units.engaged, a: b.units.available },
    { label: t.kpi_pers, e: b.personnel.engaged, a: b.personnel.available, hint: m.orsec.personnel_hint },
  ];

  const tableau = (
    <div className="flex flex-col gap-4">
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
        {board && <PlanControl board={board} />}
        <button
          type="button"
          className="btn-secondaire ms-auto min-h-[36px] px-3 text-[13px] max-lg:min-h-[44px]"
          title={mur ? undefined : a.orsec.wall_hint}
          onClick={() => {
            if (!mur) void entrerPleinEcran();
            setMur(!mur);
          }}
        >
          <Icon path={mur ? UI_ICONS.close : UI_ICONS.expand} size={15} />
          {mur ? a.orsec.wall_exit : m.orsec.big_screen}
        </button>
      </section>

      {/* Bilan humain : les six chiffres de la situation nationale, dans le même ordre. */}
      <section aria-labelledby="orsec-bilan" className="flex flex-col gap-2.5">
        <h2 id="orsec-bilan" className="surtitre">{m.orsec.casualties}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {TOLL_KEYS.map((k) => (
            <StatTile key={k} label={m.wizard[k]} value={fmt.n(b.casualties[k])} icon={TOLL_TILE[k].icon} tint={TOLL_TILE[k].tint} />
          ))}
          <StatTile label={m.operations.toll.total} value={fmt.n(b.casualties.total)} icon={UI_ICONS.users} tint="sec" />
        </div>
      </section>

      {/* Moyens, charge hospitalière, abris */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title={m.orsec.resources}>
          <ul className="flex flex-col gap-3.5">
            {moyens.map((r) => {
              const total = r.e + r.a;
              return (
                <li key={r.label}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="min-w-0 text-[13px] text-fg">
                      {r.label}
                      {r.hint && <span className="block text-xs text-fg-3">{r.hint}</span>}
                    </span>
                    <span className="text-[13px] tabular-nums text-fg-2">
                      <strong className="font-semibold text-fg">{tpl(a.orsec.engaged_n, { n: fmt.n(r.e) })}</strong> · {tpl(a.orsec.available_n, { n: fmt.n(r.a) })}
                    </span>
                  </div>
                  {total > 0 && (
                    <div className="mt-1.5">
                      <ProgressBar value={(r.e / total) * 100} fill="bg-accent-fill" />
                    </div>
                  )}
                </li>
              );
            })}
            {b.convoys && (
              <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="min-w-0 text-[13px] text-fg">{a.orsec.convoys}</span>
                <span className="text-[13px] tabular-nums text-fg-2">
                  <strong className="font-semibold text-fg">{tpl(a.orsec.en_route_n, { n: fmt.n(b.convoys.enRoute) })}</strong> · {tpl(a.orsec.planned_n, { n: fmt.n(b.convoys.planned) })}
                </span>
              </li>
            )}
          </ul>
        </Panel>

        <Panel title={m.orsec.hospitals} actions={etat ? <Pill tone={etat.tone} label={m.capacite.etat[etat.key]} size="sm" /> : undefined}>
          <div className="flex h-full flex-col justify-center gap-3">
            <div className="flex items-baseline gap-2">
              <span className={`text-4xl font-semibold leading-none tracking-tight tabular-nums ${load === null ? "text-fg-3" : "text-fg"}`}>
                {load === null ? "—" : fmt.pct(load)}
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
              <div className="text-4xl font-semibold leading-none tracking-tight tabular-nums text-fg">{fmt.n(b.sheltersActive)}</div>
              <div className="mt-1.5 text-xs text-fg-2">{a.orsec.shelters_active}</div>
            </div>
          </div>
        </Panel>
      </div>

      {/* Plan, commandement, permanence et main courante : le serveur les tient. */}
      {!board ? (
        orsecStatus === "error" ? (
          <Notice
            tone="danger"
            icon={UI_ICONS.alert}
            role="alert"
            action={
              <button type="button" className="btn-secondaire min-h-[32px] px-3 text-xs max-lg:min-h-[44px]" onClick={() => void loadOrsec()}>
                {a.retry}
              </button>
            }
          >
            {a.orsec.load_error}
          </Notice>
        ) : orsecStatus === "denied" ? null : (
          <p role="status" className="text-sm text-fg-3">{a.orsec.loading}</p>
        )
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <PostsPanel
              title={m.orsec.org}
              list="organisation"
              posts={board.organisation}
              canManage={board.canOrganise && board.canRecord}
              empty={m.orsec.org_empty}
              layout="list"
            />
            <JournalPanel board={board} className="lg:col-span-2" />
          </div>
          <PostsPanel
            title={m.orsec.roster}
            list="duty"
            posts={board.duty}
            canManage={board.canOrganise && board.canRecord}
            empty={m.orsec.duty_empty}
            layout="grid"
          />
        </>
      )}
    </div>
  );

  return mur ? <Mur onClose={fermer}>{tableau}</Mur> : tableau;
}
