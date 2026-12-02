"use client";

import { useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { type PlanStatus } from "@/lib/data/modules";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";

const STATUS: Record<PlanStatus, { tone: Tone; key: "st_active" | "st_draft" | "st_review" | "st_expired" }> = {
  active: { tone: "green", key: "st_active" },
  draft: { tone: "gray", key: "st_draft" },
  review: { tone: "amber", key: "st_review" },
  expired: { tone: "red", key: "st_expired" },
};

type Filtre = "all" | PlanStatus;
const ORDRE: PlanStatus[] = ["active", "review", "draft", "expired"];

/**
 * Plans — ceux que porte le catalogue (`/catalog`), sinon un état vide qui dit
 * d'où ils viennent. L'écran consulte : l'activation d'un plan demande une
 * route serveur (journalisée, diffusée aux autres postes) qui n'existe pas.
 */
export default function PlansPage() {
  const catalog = useArgos((s) => s.catalog);
  const PLANS = catalog.plans;
  const m = useModules();
  const a = m.anticipation;
  const fmt = useFormat();
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("all");

  const parStatut = useMemo(() => {
    const n: Record<PlanStatus, number> = { active: 0, draft: 0, review: 0, expired: 0 };
    for (const p of PLANS) n[p.status] += 1;
    return n;
  }, [PLANS]);

  const rows = PLANS.filter(
    (p) => (filtre === "all" || p.status === filtre) && (!q || `${p.name}${p.type}${p.zone}${p.id}`.toLowerCase().includes(q.toLowerCase())),
  );
  const filtres: SegmentedOption<Filtre>[] = [
    { value: "all", label: m.common.all, count: PLANS.length },
    ...ORDRE.map((s) => ({ value: s as Filtre, label: m.plans[STATUS[s].key], count: parStatut[s] })),
  ];
  const filtreActif = q !== "" || filtre !== "all";

  return (
    <div className="flex animate-fade-in flex-col gap-4">
      {/* 1. Chiffres clés */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={a.plans.kpi_total} value={fmt.n(PLANS.length)} icon={NAV_ICONS.plans} tint="blue" />
        <StatTile label={a.plans.kpi_active} value={fmt.n(parStatut.active)} icon={UI_ICONS.check} tint="green" />
        <StatTile label={a.plans.kpi_review} value={fmt.n(parStatut.review)} icon={UI_ICONS.edit} tint="amber" />
        <StatTile label={a.plans.kpi_expired} value={fmt.n(parStatut.expired)} icon={UI_ICONS.alert} tint={parStatut.expired > 0 ? "danger" : "gray"} />
      </div>

      {/* 2. Barre d'outils : le statut à gauche, la recherche à droite.
          `text-base` sous `md` : en dessous de 16 px, iOS zoome à la mise au
          point du champ et décale toute la page. */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label={a.plans.filter_label} options={filtres} value={filtre} onChange={setFiltre} />
        <div className="ms-auto flex w-full items-center gap-3 sm:w-auto">
          {/* Pas de chasse fixe : « sur » s'écrit en lettres arabes dans cette langue. */}
          <span className="shrink-0 text-xs tabular-nums text-fg-3 max-sm:order-2" aria-live="polite">
            {tpl(a.plans.count, { n: fmt.n(rows.length), total: fmt.n(PLANS.length) })}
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
        </div>
      </div>

      {/* 3. Contenu */}
      {rows.length === 0 && (
        <EmptyState carte label={PLANS.length === 0 ? a.plans.empty : a.plans.none_match}>
          {PLANS.length > 0 && filtreActif && (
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
          headers={[m.common.ref, m.plans.col_plan, m.plans.col_type, m.common.zone, m.plans.col_version, m.common.updated, m.common.status]}
        >
          {rows.map((p) => {
            const st = STATUS[p.status];
            return (
              <tr key={p.id} className={TR}>
                <td className={`${TD_MONO} whitespace-nowrap`}>{p.id}</td>
                {/* Nom, type et zone sont des données du catalogue : `bdi` les pose dans leur propre sens d'écriture. */}
                <td className={TD_STRONG}><bdi>{p.name}</bdi></td>
                <td className={TD_MUTED}><bdi>{p.type}</bdi></td>
                <td className={TD_MUTED}><bdi>{p.zone}</bdi></td>
                <td className={`${TD_MONO} whitespace-nowrap`}>{p.version}</td>
                <td className={`${TD_MONO} whitespace-nowrap`}>{p.updated}</td>
                <td className={TD}><Pill tone={st.tone} label={m.plans[st.key]} /></td>
              </tr>
            );
          })}
        </Table>
      </div>

      {/* Sous `md` : une carte par plan — mêmes colonnes. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((p) => {
          const st = STATUS[p.status];
          return (
            <li key={p.id} className="carte flex flex-col gap-3 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-xs tabular-nums text-fg-3">{p.id}</div>
                  <div dir="auto" className="mt-0.5 break-words text-sm font-semibold leading-snug text-fg rtl:text-right">{p.name}</div>
                </div>
                <span className="shrink-0"><Pill tone={st.tone} label={m.plans[st.key]} /></span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line pt-3">
                <Champ label={m.plans.col_type} value={p.type} />
                <Champ label={m.common.zone} value={p.zone} />
                <Champ label={m.plans.col_version} value={p.version} mono />
                <Champ label={m.common.updated} value={p.updated} mono />
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du tableau). */
function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="surtitre">{label}</dt>
      <dd className={`mt-0.5 break-words text-[13px] text-fg ${mono ? "font-mono tabular-nums" : ""}`}><bdi>{value}</bdi></dd>
    </div>
  );
}
