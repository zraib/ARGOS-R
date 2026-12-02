"use client";

import { useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { type Habitability } from "@/lib/data/modules";
import { StatTile } from "@/components/ui/StatTile";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { ChartCard, type ChartDatum } from "@/components/charts/ChartCard";
import { SERIE_GRADES } from "@/components/charts/palette";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchBox } from "@/components/ui/SearchBox";
import { Segmented } from "@/components/ui/Segmented";
import { NAV_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";

type Filtre = "all" | Habitability;

const GRADE_TONE: Record<number, Tone> = { 1: "green", 2: "blue", 3: "amber", 4: "red", 5: "red" };
const GRADE_KEY = ["g1", "g2", "g3", "g4", "g5"] as const;
const HAB: Record<Habitability, { tone: Tone; key: "hab_ok" | "hab_restricted" | "hab_no" }> = {
  ok: { tone: "green", key: "hab_ok" },
  restricted: { tone: "amber", key: "hab_restricted" },
  no: { tone: "red", key: "hab_no" },
};
// Du plus grave au moins grave : l'ordre dans lequel un commandement lit.
const HAB_ORDER: Habitability[] = ["no", "restricted", "ok"];

/**
 * Évaluation des dommages — fiches tirées du catalogue (`/catalog`) ; aucune
 * route ne sert encore les évaluations de bâtiments. Sans fiche : un état vide.
 */
export default function DommagesPage() {
  const catalog = useArgos((s) => s.catalog);
  const DAMAGE = catalog.damage;
  const m = useModules();
  const c = m.conduite.damage;
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [query, setQuery] = useState("");

  const total = DAMAGE.length;
  const count = (h: Habitability) => DAMAGE.filter((d) => d.habitability === h).length;
  const uninhabitable = count("no");
  const restricted = count("restricted");
  const zones = new Set(DAMAGE.map((d) => d.zone)).size;

  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DAMAGE.filter(
      (d) => (filtre === "all" || d.habitability === filtre) && (!q || `${d.id} ${d.building} ${d.zone} ${d.assessor}`.toLowerCase().includes(q)),
    );
  }, [DAMAGE, filtre, query]);
  const filtered = filtre !== "all" || query.trim() !== "";

  // Le graphique suit la sélection : il résume ce que la table montre.
  const byGrade: ChartDatum[] = [1, 2, 3, 4, 5].map((g) => ({
    label: m.damage[GRADE_KEY[g - 1]].split("·")[0].trim(),
    value: matched.filter((d) => d.grade === g).length,
    couleur: SERIE_GRADES[g - 1],
  }));

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.damage.kpi_assessments} value={total} icon={NAV_ICONS.damage} tint="gray" />
        <StatTile label={m.damage.kpi_uninhabitable} value={uninhabitable} icon={KPI_ICONS.incidents} tint={uninhabitable > 0 ? "danger" : "gray"} />
        <StatTile label={m.damage.hab_restricted} value={restricted} icon={UI_ICONS.key} tint={restricted > 0 ? "amber" : "gray"} />
        <StatTile label={m.damage.kpi_zones} value={zones} icon={NAV_ICONS.map} tint="gray" />
      </div>

      {total === 0 ? (
        <EmptyState carte label={m.damage.empty} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<Filtre>
              label={c.filter}
              value={filtre}
              onChange={setFiltre}
              options={[
                { value: "all", label: m.conduite.all_f, count: total },
                ...HAB_ORDER.map((h) => ({ value: h as Filtre, label: m.damage[HAB[h].key], count: count(h) })),
              ]}
            />
            <SearchBox
              className="ms-auto w-full sm:w-80 xl:w-96"
              value={query}
              onChange={setQuery}
              onPick={(s) => setQuery(s.label)}
              suggestions={matched.slice(0, 6).map((d) => ({ id: d.id, label: d.building, sub: `${d.id} · ${d.zone}` }))}
              placeholder={c.search_ph}
              emptyLabel={m.common.none}
            />
          </div>

          {matched.length === 0 ? (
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
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)] xl:items-start">
              <div className="min-w-0">
                <ChartCard titre={m.damage.by_grade} type="columns" data={byGrade} />
              </div>
              <section aria-label={c.list_title} className="min-w-0">
                {/* Tableau : à partir de `md`, la densité redevient lisible. */}
                <div className="hidden md:block">
                  <Table caption={c.list_title} headers={[m.common.ref, m.damage.col_building, m.common.zone, m.damage.col_grade, m.damage.col_habitability, m.damage.col_assessor]}>
                    {matched.map((d) => {
                      const h = HAB[d.habitability];
                      return (
                        <tr key={d.id} className={TR}>
                          <td className={`${TD_MONO} whitespace-nowrap`}>{d.id}</td>
                          <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{d.building}</td>
                          <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{d.zone}</td>
                          <td className={TD}><Pill tone={GRADE_TONE[d.grade]} label={m.damage[GRADE_KEY[d.grade - 1]]} /></td>
                          <td className={TD}><Pill tone={h.tone} label={m.damage[h.key]} /></td>
                          <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{d.assessor}</td>
                        </tr>
                      );
                    })}
                  </Table>
                </div>

                {/* Sous `md` : une carte par évaluation — mêmes colonnes, rien de perdu. */}
                <ul className="flex flex-col gap-2 md:hidden">
                  {matched.map((d) => {
                    const h = HAB[d.habitability];
                    return (
                      <li key={d.id} className="carte flex flex-col gap-2 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <span dir="auto" className="min-w-0 break-words text-sm font-semibold text-fg">{d.building}</span>
                          <span className="shrink-0"><Pill tone={h.tone} label={m.damage[h.key]} /></span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-fg-3">{m.damage.col_grade}</span>
                          <Pill tone={GRADE_TONE[d.grade]} label={m.damage[GRADE_KEY[d.grade - 1]]} />
                        </div>
                        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                          <Champ label={m.common.ref} value={d.id} mono />
                          <Champ label={m.common.zone} value={d.zone} donnee />
                          <Champ label={m.damage.col_assessor} value={d.assessor} donnee />
                        </dl>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du tableau). `donnee` marque un texte saisi, qui garde son sens d'écriture. */
function Champ({ label, value, mono, donnee }: { label: string; value: string; mono?: boolean; donnee?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-fg-3">{label}</dt>
      <dd dir={donnee ? "auto" : undefined} className={`break-words text-fg [text-align:match-parent] ${mono ? "font-mono tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}
