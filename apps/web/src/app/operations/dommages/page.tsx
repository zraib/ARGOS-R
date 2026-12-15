"use client";

import { useEffect, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { countByGrade, filterAssessments, summarise, trendOf, GRADES, HAB_ORDER, type DamageAssessment, type Habitability } from "@/lib/damage";
import { StatTile } from "@/components/ui/StatTile";
import { Pill } from "@/components/ui/Pill";
import { Icon } from "@/components/ui/Icon";
import { Table, TR, TD, TD_MUTED, TD_MONO } from "@/components/ui/Table";
import { ChartCard, type ChartDatum } from "@/components/charts/ChartCard";
import { SERIE_GRADES } from "@/components/charts/palette";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchBox } from "@/components/ui/SearchBox";
import { Segmented } from "@/components/ui/Segmented";
import { NAV_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { NewAssessmentModal } from "./_parts/NewAssessmentModal";
import { AssessmentModal } from "./_parts/AssessmentModal";
import { GRADE_KEY, GRADE_TONE, HAB } from "./_parts/tones";

type Filtre = "all" | Habitability;

/**
 * Relevé des dommages — fiches tenues par le serveur (`/damage`, ADR 0019).
 * Les agents sur le terrain ouvrent et réévaluent les fiches ; le
 * commandement les lit. Chaque poste suit les changements en direct.
 */
export default function DommagesPage() {
  const m = useModules();
  const c = m.conduite.damage;
  const fmt = useFormat();
  const board = useArgos((s) => s.damageBoard);
  const status = useArgos((s) => s.damageStatus);
  const loadDamage = useArgos((s) => s.loadDamage);
  const permissions = useArgos((s) => s.permissions);
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  // Relu à l'ouverture et quand les droits du rôle arrivent ou changent ; les
  // autres postes le font relire par le flux temps réel.
  useEffect(() => {
    void loadDamage();
  }, [loadDamage, permissions]);

  const all = useMemo(() => board?.assessments ?? [], [board]);
  const sum = summarise(all);
  const matched = useMemo(() => filterAssessments(all, filtre, query), [all, filtre, query]);
  const filtered = filtre !== "all" || query.trim() !== "";
  const count = (h: Habitability) => all.filter((d) => d.habitability === h).length;

  // Le graphique suit la sélection : il résume ce que la table montre.
  const parGrade = countByGrade(matched);
  const byGrade: ChartDatum[] = GRADES.map((g, i) => ({
    label: m.damage[GRADE_KEY[g]].split("·")[0].trim(),
    value: parGrade[i],
    couleur: SERIE_GRADES[i],
  }));

  const tile = (n: number) => (board ? n : "—");

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.damage.kpi_assessments} value={tile(sum.total)} icon={NAV_ICONS.damage} tint="gray" />
        <StatTile label={m.damage.kpi_uninhabitable} value={tile(sum.uninhabitable)} icon={KPI_ICONS.incidents} tint={sum.uninhabitable > 0 ? "danger" : "gray"} />
        <StatTile label={m.damage.hab_restricted} value={tile(sum.restricted)} icon={UI_ICONS.key} tint={sum.restricted > 0 ? "amber" : "gray"} />
        <StatTile label={m.damage.kpi_zones} value={tile(sum.zones)} icon={NAV_ICONS.map} tint="gray" />
      </div>

      {board && (all.length > 0 || board.canRecord) && (
        <div className="flex flex-wrap items-center gap-2">
          {all.length > 0 && (
            <Segmented<Filtre>
              label={c.filter}
              value={filtre}
              onChange={setFiltre}
              options={[
                { value: "all", label: m.conduite.all_f, count: sum.total },
                ...HAB_ORDER.map((h) => ({ value: h as Filtre, label: m.damage[HAB[h].key], count: count(h) })),
              ]}
            />
          )}
          <div className="ms-auto flex w-full items-center gap-2 sm:w-auto">
            {all.length > 0 && (
              <SearchBox
                className="min-w-0 flex-1 sm:w-80 sm:flex-none xl:w-96"
                value={query}
                onChange={setQuery}
                onPick={(s) => setOpenId(s.id)}
                suggestions={matched.slice(0, 6).map((d) => ({ id: d.id, label: d.building, sub: `${d.id} · ${d.zone}` }))}
                placeholder={c.search_ph}
                emptyLabel={m.common.none}
              />
            )}
            {board.canRecord && (
              <button className="btn-primaire shrink-0 text-sm max-lg:min-h-[44px]" onClick={() => setCreating(true)}>
                <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
                {c.new_assessment}
              </button>
            )}
          </div>
        </div>
      )}

      {!board && (status === "idle" || status === "loading") && <EmptyState carte label={m.conduite.loading} />}
      {!board && status === "denied" && <EmptyState carte label={c.err_denied} />}
      {!board && status === "error" && (
        <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
          <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
          <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{m.conduite.load_failed}</p>
          <button className="btn-secondaire text-sm" onClick={() => void loadDamage()}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {m.conduite.retry}
          </button>
        </div>
      )}

      {board && all.length === 0 && (
        <EmptyState carte label={board.canRecord ? tpl(c.empty_create, { action: c.new_assessment }) : m.damage.empty} />
      )}

      {board && all.length > 0 && matched.length === 0 && (
        <EmptyState carte label={m.conduite.no_match}>
          {filtered && (
            <button
              className="btn-discret mx-auto mt-2 text-xs max-lg:min-h-[44px]"
              onClick={() => {
                setFiltre("all");
                setQuery("");
              }}
            >
              {m.conduite.clear_filters}
            </button>
          )}
        </EmptyState>
      )}

      {board && matched.length > 0 && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)] xl:items-start">
          <div className="min-w-0">
            <ChartCard titre={m.damage.by_grade} type="columns" data={byGrade} />
          </div>
          <section aria-label={c.list_title} className="min-w-0">
            {/* Tableau : à partir de `md`, la densité redevient lisible. */}
            <div className="hidden md:block">
              <Table
                caption={c.list_title}
                headers={[m.common.ref, m.damage.col_building, m.common.zone, m.damage.col_grade, m.damage.col_habitability, c.col_when]}
              >
                {matched.map((d) => {
                  const h = HAB[d.habitability];
                  return (
                    <tr key={d.id} className={TR}>
                      <td className={`${TD_MONO} whitespace-nowrap`}>{d.id}</td>
                      <td className={TD}>
                        <button
                          type="button"
                          dir="auto"
                          className="font-medium text-fg underline-offset-2 hover:underline focus-visible:underline [text-align:match-parent]"
                          onClick={() => setOpenId(d.id)}
                        >
                          {d.building}
                        </button>
                      </td>
                      <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{d.zone}</td>
                      <td className={TD}>
                        <span className="inline-flex items-center gap-1.5">
                          <Pill tone={GRADE_TONE[d.grade]} label={m.damage[GRADE_KEY[d.grade]]} />
                          <Trend d={d} />
                        </span>
                      </td>
                      <td className={TD}><Pill tone={h.tone} label={m.damage[h.key]} /></td>
                      {/* Qui a fait le dernier constat, et quand : une colonne, deux lignes. */}
                      <td className={TD_MUTED}>
                        <span dir="auto" className="block text-fg [text-align:match-parent]">{d.assessorName || d.assessor}</span>
                        <time dateTime={d.at} className="block whitespace-nowrap tabular-nums">{fmt.dayTime(d.at)}</time>
                      </td>
                    </tr>
                  );
                })}
              </Table>
            </div>

            {/* Sous `md` : une carte par fiche, qui s'ouvre d'un geste. */}
            <ul className="flex flex-col gap-2 md:hidden">
              {matched.map((d) => {
                const h = HAB[d.habitability];
                return (
                  <li key={d.id}>
                    <button type="button" className="carte flex w-full flex-col gap-2 p-3 text-start" onClick={() => setOpenId(d.id)}>
                      <span className="flex w-full items-start justify-between gap-2">
                        <span dir="auto" className="min-w-0 break-words text-sm font-semibold text-fg [text-align:match-parent]">{d.building}</span>
                        <span className="shrink-0"><Pill tone={h.tone} label={m.damage[h.key]} /></span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Pill tone={GRADE_TONE[d.grade]} label={m.damage[GRADE_KEY[d.grade]]} />
                        <Trend d={d} />
                      </span>
                      <span className="grid w-full grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                        <Champ label={m.common.zone} value={d.zone} donnee />
                        <Champ label={c.col_when} value={fmt.dayTime(d.at)} />
                        <Champ label={m.damage.col_assessor} value={d.assessorName || d.assessor} donnee />
                        <Champ label={m.common.ref} value={d.id} mono />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {board?.canRecord && <NewAssessmentModal open={creating} onClose={() => setCreating(false)} known={all} />}
      {openId && <AssessmentModal id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/** Flèche discrète quand le dernier constat a aggravé ou amélioré la fiche. */
function Trend({ d }: { d: DamageAssessment }) {
  const c = useModules().conduite.damage;
  const trend = trendOf(d);
  if (trend !== "worse" && trend !== "better") return null;
  const label = trend === "worse" ? c.trend_worse : c.trend_better;
  return (
    <span title={label} className={`text-xs font-semibold ${trend === "worse" ? "text-red-700 dark:text-danger-400" : "text-emerald-700 dark:text-emerald-400"}`}>
      <span aria-hidden="true">{trend === "worse" ? "▲" : "▼"}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Couple libellé/valeur d'une carte mobile. `donnee` marque un texte saisi, qui garde son sens d'écriture. */
function Champ({ label, value, mono, donnee }: { label: string; value: string; mono?: boolean; donnee?: boolean }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="text-[11px] text-fg-3">{label}</span>
      <span dir={donnee ? "auto" : undefined} className={`break-words text-fg [text-align:match-parent] ${mono ? "font-mono tabular-nums" : ""}`}>{value}</span>
    </span>
  );
}
