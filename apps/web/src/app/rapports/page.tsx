"use client";

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { StatTile } from "@/components/ui/StatTile";
import { Pill, type Tone } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { KPI_ICONS, NAV_ICONS } from "@/lib/icons";
import { sitrepEntityName, sitrepPublished, sitrepRef, type Sitrep } from "@/lib/sitreps";

type StateKey = "state_nominal" | "state_strained" | "state_overwhelmed";
const STATE: Record<Sitrep["state"], { tone: Tone; key: StateKey }> = {
  nominal: { tone: "green", key: "state_nominal" },
  strained: { tone: "amber", key: "state_strained" },
  overwhelmed: { tone: "red", key: "state_overwhelmed" },
};
type KindKey = "kind_hospital" | "kind_unit" | "kind_shelter" | "kind_morgue";
const KIND: Record<Sitrep["entityKind"], KindKey> = {
  hospital: "kind_hospital",
  unit: "kind_unit",
  shelter: "kind_shelter",
  morgue: "kind_morgue",
};

/**
 * Rapports — les comptes rendus de situation réellement publiés (`GET /sitreps`),
 * du plus récent au plus ancien. La publication se fait depuis « Ma
 * responsabilité » : un compte rendu engage l'entité qui le rend, pas l'écran
 * de consultation. Un rôle sans droit de lecture voit l'état vide.
 */
export default function RapportsPage() {
  const m = useModules();
  const hospitals = useArgos((s) => s.hospitals);
  const units = useArgos((s) => s.units);
  const shelters = useArgos((s) => s.shelters);
  const morgues = useArgos((s) => s.morgues);
  const missing = useArgos((s) => s.sitrepMissing);
  const [reports, setReports] = useState<Sitrep[] | null>(null);

  useEffect(() => {
    let vivant = true;
    void api
      .getSitreps()
      .then((res) => {
        if (vivant) setReports(res.data?.sitreps ?? []);
      })
      .catch(() => {
        if (vivant) setReports([]);
      });
    return () => {
      vivant = false;
    };
  }, []);

  const entities = { hospitals, units, shelters, morgues };
  const rows = reports ?? [];
  const kind = (r: Sitrep) => `${m.reports[KIND[r.entityKind]]} · ${sitrepEntityName(r, entities)}`;

  return (
    <section className="flex flex-col gap-3 animate-fade-in sm:gap-4">
      {/* Les deux tuiles avaient un `min-w-[180px]` : 2 × 180 + gouttière
          dépassaient les 351 px utiles d'un écran de 375. Une grille les fait
          partager la largeur au lieu de la forcer. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
        <div className="grid flex-1 grid-cols-2 gap-3 sm:gap-4">
          <StatTile label={m.reports.kpi_published} value={reports === null ? "—" : rows.length} icon={NAV_ICONS.reports} tint="green" />
          <StatTile label={m.reports.kpi_overdue} value={missing.length} icon={KPI_ICONS.incidents} tint={missing.length > 0 ? "danger" : "gray"} />
        </div>
        <span className="self-start rounded-md bg-danger-500/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-danger-500 sm:self-auto sm:text-[10px]">
          {m.reports.classification}
        </span>
      </div>

      {reports === null && <EmptyState label={m.resp.loading} />}
      {reports !== null && rows.length === 0 && <EmptyState label={m.reports.empty} />}

      {/* Tableau : à partir de `md`, la densité redevient lisible. */}
      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table headers={[m.reports.col_number, m.reports.col_entity, m.reports.col_state, m.reports.col_needs, m.reports.col_next, m.common.author, m.reports.col_published]}>
            {rows.map((r) => {
              const st = STATE[r.state];
              return (
                <tr key={r.id} className={TR}>
                  <td className={`${TD} font-mono text-xs font-bold text-or-500`}>{sitrepRef(r)}</td>
                  <td className={TD_STRONG}>{kind(r)}</td>
                  <td className={TD}><Pill tone={st.tone} label={m.reports[st.key]} /></td>
                  <td className={TD_MUTED}>{r.needs || "—"}</td>
                  <td className={TD_MUTED}>{r.nextPoint || "—"}</td>
                  <td className={TD_MONO}>{r.author}</td>
                  <td className={TD_MONO}>{sitrepPublished(r)}</td>
                </tr>
              );
            })}
          </Table>
        </div>
      )}

      {/* Sous `md` : une carte par compte rendu — mêmes colonnes, aucune donnée perdue. */}
      {rows.length > 0 && (
        <div className="flex flex-col gap-2 md:hidden">
          {rows.map((r) => {
            const st = STATE[r.state];
            return (
              <div key={r.id} className="carte flex flex-col gap-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words text-sm font-semibold text-gray-800 dark:text-rdia-50">{kind(r)}</span>
                  <span className="shrink-0"><Pill tone={st.tone} label={m.reports[st.key]} /></span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                  <Champ label={m.reports.col_number} value={sitrepRef(r)} mono />
                  <Champ label={m.reports.col_published} value={sitrepPublished(r)} mono />
                  <Champ label={m.reports.col_needs} value={r.needs || "—"} />
                  <Champ label={m.reports.col_next} value={r.nextPoint || "—"} />
                  <Champ label={m.common.author} value={r.author} mono />
                </dl>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du tableau). */
function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wider text-gray-400 dark:text-rdia-400">{label}</dt>
      <dd className={`break-words text-gray-700 dark:text-rdia-100 ${mono ? "font-mono tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}
