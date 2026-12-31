"use client";

import { useEffect, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TR, TD, TD_MUTED, TD_MONO } from "@/components/ui/Table";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { STATUS_ORDER, distinct, filterPlans, lastEvent, summarise, type Plan, type PlanStatus } from "@/lib/plans";
import { NewPlanModal } from "./_parts/NewPlanModal";
import { PlanModal } from "./_parts/PlanModal";
import { STATUS } from "./_parts/tones";

type Filtre = "all" | PlanStatus;

/**
 * Registre des plans — tenu par le serveur (`/plans`, ADR 0020 et 0040). La
 * Cellule technique et la planification du PC FAR les rédigent ; le Secrétariat
 * Général les met en vigueur ; lui et le Wali les déclenchent et les lèvent, ce
 * qui s'inscrit aussi dans la main courante ORSEC.
 * Les autres rôles qui ont l'écran le lisent, en direct.
 */
export default function PlansPage() {
  const m = useModules();
  const a = m.anticipation;
  const fmt = useFormat();
  const register = useArgos((s) => s.plansRegister);
  const status = useArgos((s) => s.plansStatus);
  const loadPlans = useArgos((s) => s.loadPlans);
  const permissions = useArgos((s) => s.permissions);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  // Relu à l'ouverture et quand les droits du rôle arrivent ou changent ; les
  // autres postes le font relire par le flux temps réel.
  useEffect(() => {
    void loadPlans();
  }, [loadPlans, permissions]);

  const all = useMemo(() => register?.plans ?? [], [register]);
  const sum = summarise(all);
  const rows = useMemo(() => filterPlans(all, filtre, q), [all, filtre, q]);
  const declenches = all.filter((p) => p.triggered !== null);
  const types = useMemo(() => distinct(all.map((p) => p.type)), [all]);
  const zones = useMemo(() => distinct(all.map((p) => p.zone)), [all]);
  const filtreActif = q !== "" || filtre !== "all";
  const filtres: SegmentedOption<Filtre>[] = [
    { value: "all", label: m.common.all, count: sum.total },
    ...STATUS_ORDER.map((s) => ({ value: s as Filtre, label: m.plans[STATUS[s].key], count: sum[s] })),
  ];
  const tile = (n: number) => (register ? fmt.n(n) : "—");

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Chiffres clés */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={a.plans.kpi_total} value={tile(sum.total)} icon={NAV_ICONS.plans} tint="blue" />
        <StatTile label={a.plans.kpi_active} value={tile(sum.active)} icon={UI_ICONS.check} tint="green" />
        <StatTile label={a.plans.kpi_triggered} value={tile(sum.triggered)} icon={UI_ICONS.alert} tint={sum.triggered > 0 ? "danger" : "gray"} />
        <StatTile label={a.plans.kpi_review} value={tile(sum.review)} icon={UI_ICONS.edit} tint={sum.review > 0 ? "amber" : "gray"} />
      </div>

      {/* 2. Les plans déclenchés : ce qu'un commandement lit d'abord. */}
      {declenches.length > 0 && (
        <section aria-labelledby="plans-declenches" className="carte border-danger-500/40 p-3.5 sm:p-4">
          <h2 id="plans-declenches" className="surtitre mb-2">{a.plans.triggered_title}</h2>
          <ul className="flex flex-col">
            {declenches.map((p) => (
              <li key={p.id} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
                <button type="button" className="group flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 text-start" onClick={() => setOpenId(p.id)}>
                  <span aria-hidden className="h-2 w-2 shrink-0 self-center rounded-full bg-danger-500" />
                  <span className="font-mono text-xs tabular-nums text-fg-3">{p.id}</span>
                  <span dir="auto" className="min-w-0 flex-1 basis-48 text-sm font-semibold text-fg group-hover:underline">{p.name}</span>
                  <span dir="auto" className="text-xs tabular-nums text-fg-2">
                    {tpl(a.plans.triggered_since, { date: fmt.dayTime(p.triggered!.since), qui: p.triggered!.byName || p.triggered!.by || "—" })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Barre d'outils : l'état à gauche, la recherche et l'inscription à droite.
          `text-base` sous `md` : en dessous de 16 px, iOS zoome à la mise au
          point du champ et décale toute la page. */}
      {register && (all.length > 0 || register.canCreate) && (
        <div className="flex flex-wrap items-center gap-2">
          {all.length > 0 && <Segmented label={a.plans.filter_label} options={filtres} value={filtre} onChange={setFiltre} />}
          <div className="ms-auto flex w-full items-center gap-3 sm:w-auto">
            {all.length > 0 && (
              <>
                {/* Pas de chasse fixe : « sur » s'écrit en lettres arabes dans cette langue. */}
                <span className="shrink-0 text-xs tabular-nums text-fg-3 max-sm:order-2" aria-live="polite">
                  {tpl(a.plans.count, { n: fmt.n(rows.length), total: fmt.n(all.length) })}
                </span>
                <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                  <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
                  <input
                    type="search"
                    className="input-champ min-h-[40px] py-2 ps-9 text-base max-lg:min-h-[44px] md:text-sm"
                    placeholder={m.common.search}
                    aria-label={a.plans.search_label}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </div>
              </>
            )}
            {register.canCreate && (
              <button className="btn-primaire shrink-0 text-sm max-lg:min-h-[44px] max-sm:order-3" onClick={() => setCreating(true)}>
                <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
                {a.plans.new_plan}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. Contenu */}
      {!register && (status === "idle" || status === "loading") && <EmptyState carte label={a.plans.loading} />}
      {!register && status === "denied" && <EmptyState carte label={a.plans.err_denied} />}
      {!register && status === "error" && (
        <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
          <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
          <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{a.plans.load_error}</p>
          <button className="btn-secondaire text-sm" onClick={() => void loadPlans()}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {a.retry}
          </button>
        </div>
      )}

      {register && all.length === 0 && (
        <EmptyState carte label={register.canCreate ? tpl(a.plans.empty_create, { action: a.plans.new_plan }) : a.plans.empty} />
      )}

      {register && all.length > 0 && rows.length === 0 && (
        <EmptyState carte label={a.plans.none_match}>
          {filtreActif && (
            <div className="mt-3">
              <button type="button" className="btn-discret min-h-[36px] text-[13px] max-lg:min-h-[44px]" onClick={() => { setQ(""); setFiltre("all"); }}>
                {a.plans.reset}
              </button>
            </div>
          )}
        </EmptyState>
      )}

      {/* Tableau : à partir de `md`, la densité redevient lisible. */}
      <div className={rows.length > 0 ? "hidden md:block" : "hidden"}>
        <Table
          caption={a.plans.kpi_total}
          headers={[m.common.ref, m.plans.col_plan, m.plans.col_type, m.common.zone, m.plans.col_version, a.plans.col_updated, m.common.status]}
        >
          {rows.map((p) => (
            <tr key={p.id} className={TR}>
              <td className={`${TD_MONO} whitespace-nowrap`}>{p.id}</td>
              {/* Nom, type et zone sont saisis : `bdi` les pose dans leur propre sens d'écriture. */}
              <td className={TD}>
                <button type="button" className="text-start font-semibold text-fg hover:underline" onClick={() => setOpenId(p.id)}>
                  <bdi>{p.name}</bdi>
                </button>
              </td>
              <td className={TD_MUTED}><bdi>{p.type}</bdi></td>
              <td className={TD_MUTED}><bdi>{p.zone}</bdi></td>
              <td className={`${TD_MONO} whitespace-nowrap`}>{p.version}</td>
              <td className={TD_MUTED}><Dernier plan={p} /></td>
              <td className={TD}><Etat plan={p} /></td>
            </tr>
          ))}
        </Table>
      </div>

      {/* Sous `md` : une carte par plan, qui ouvre sa fiche. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((p) => (
          <li key={p.id}>
            <button type="button" className="carte flex w-full flex-col gap-3 p-3.5 text-start" onClick={() => setOpenId(p.id)}>
              <span className="flex w-full items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-mono text-xs tabular-nums text-fg-3">{p.id}</span>
                  <span dir="auto" className="mt-0.5 block break-words text-sm font-semibold leading-snug text-fg [text-align:match-parent]">{p.name}</span>
                </span>
                <span className="shrink-0"><Etat plan={p} /></span>
              </span>
              <span className="grid w-full grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line pt-3">
                <Champ label={m.plans.col_type} value={p.type} />
                <Champ label={m.common.zone} value={p.zone} />
                <Champ label={m.plans.col_version} value={p.version} mono />
                <Champ label={a.plans.col_updated} value={fmt.date(p.updatedAt)} mono />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <NewPlanModal open={creating} onClose={() => setCreating(false)} types={types} zones={zones} />
      {openId && <PlanModal id={openId} onClose={() => setOpenId(null)} types={types} zones={zones} />}
    </div>
  );
}

/** L'état d'un plan, et « Déclenché » s'il l'est. */
function Etat({ plan }: { plan: Plan }) {
  const m = useModules();
  const st = STATUS[plan.status];
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {plan.triggered && <Pill tone="red" label={m.anticipation.plans.triggered} />}
      <Pill tone={st.tone} label={m.plans[st.key]} />
    </span>
  );
}

/** Le dernier geste : la date, et qui l'a fait. */
function Dernier({ plan }: { plan: Plan }) {
  const fmt = useFormat();
  const e = lastEvent(plan);
  return (
    <span className="flex flex-col">
      <span className="whitespace-nowrap tabular-nums">{fmt.date(plan.updatedAt)}</span>
      {e && <span dir="auto" className="text-xs text-fg-3"><bdi>{e.byName || e.by}</bdi></span>}
    </span>
  );
}

/** Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du tableau). */
function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <span className="block min-w-0">
      <span className="surtitre block">{label}</span>
      <span className={`mt-0.5 block break-words text-[13px] text-fg ${mono ? "font-mono tabular-nums" : ""}`}><bdi>{value}</bdi></span>
    </span>
  );
}
