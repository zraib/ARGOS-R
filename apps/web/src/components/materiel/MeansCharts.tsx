"use client";

// ============================================================================
// IRIS — Moyens et équipement : les trois graphes de la recherche (ADR 0032)
//
// 1. Véhicules par catégorie et par état : une barre empilée par catégorie,
//    même échelle pour toutes (on compare des parcs), segments dans l'ordre
//    « disponible → engagé → maintenance → hors service », séparés par un
//    trait de fond. Les teintes sont celles des pastilles d'état de l'écran.
// 2. Matériel sous le seuil : une jauge par ligne, la piste vaut le seuil, le
//    remplissage le stock tenu ; la gravité (moins de la moitié du seuil →
//    rouge) est écrite en clair à côté (« manque 4 »).
// 3. Moyens engagés par incident : le nombre de véhicules en barre, la
//    quantité de matériel écrite à côté — deux grandeurs d'échelles
//    différentes, jamais sur un même axe.
//
// Chaque panneau bascule en tableau (« Voir en tableau ») : la couleur ne
// porte jamais seule, et un lecteur d'écran lit le tableau.
// ============================================================================

import { useState, type ReactNode } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Panel } from "@/components/ui/Panel";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useNombre } from "@/components/opsnet/OpsnetParts";
import { VEHICLE_KINDS, type VehicleStatus } from "@/lib/roster";
import { VEHICLE_STATUS_ORDER, meansByIncident, stockShortfall, vehiclesByKind } from "@/lib/materiel";
import type { EngagementView, StockEntry, VehicleCard } from "@/lib/registres";

/** Teinte d'un état : celle de sa pastille (vert, bleu, ambre, rouge). */
const STATUS_FILL: Record<VehicleStatus, string> = {
  available: "bg-emerald-500",
  engaged: "bg-blue-500",
  maintenance: "bg-amber-500",
  out_of_service: "bg-danger-500",
};

const LOW_SHOWN = 8;

/** Le bouton qui fait passer un panneau du graphe au tableau, et retour. */
function Bascule({ table, onToggle }: { table: boolean; onToggle: () => void }) {
  const d = useModules().materiel;
  return (
    <button
      type="button"
      className="btn-discret min-h-[44px] px-2 text-xs md:min-h-[32px]"
      aria-pressed={table}
      aria-label={table ? d.show_chart : d.show_table}
      title={table ? d.show_chart : d.show_table}
      onClick={onToggle}
    >
      <Icon path={table ? UI_ICONS.activity : UI_ICONS.menu} size={13} />
      {table ? d.chart_short : d.table_short}
    </button>
  );
}

function Rien({ children }: { children: ReactNode }) {
  return <p className="text-[13px] leading-snug text-fg-3">{children}</p>;
}

/** Petit tableau d'un panneau, lisible au clavier et au lecteur d'écran. */
function MiniTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-fg-3">
            {headers.map((h, i) => (
              <th key={h} scope="col" className={`py-1.5 font-medium ${i === 0 ? "text-start" : "text-end"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r[0])} className="border-b border-line/60 last:border-b-0">
              {r.map((c, i) =>
                i === 0 ? (
                  <th key={i} scope="row" dir="auto" className="max-w-[12rem] truncate py-1.5 text-start font-normal text-fg [text-align:match-parent]">
                    <bdi>{c}</bdi>
                  </th>
                ) : (
                  <td key={i} className="py-1.5 text-end tabular-nums text-fg-2">{c}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1 · Véhicules par catégorie et par état
// ---------------------------------------------------------------------------

export function KindsChart({ vehicles }: { vehicles: readonly VehicleCard[] }) {
  const m = useModules();
  const d = m.materiel;
  const r = m.capacite.roster;
  const n = useNombre();
  const [table, setTable] = useState(false);
  const rows = vehiclesByKind(vehicles, VEHICLE_KINDS);
  const max = Math.max(1, ...rows.map((x) => x.total));
  const detail = (counts: Record<VehicleStatus, number>) =>
    VEHICLE_STATUS_ORDER.filter((s) => counts[s] > 0)
      .map((s) => `${n(counts[s])} ${r.vehicle_status[s].toLocaleLowerCase()}`)
      .join(", ");

  return (
    <Panel title={d.chart_kinds} subtitle={d.chart_kinds_sub} actions={rows.length > 0 && <Bascule table={table} onToggle={() => setTable((v) => !v)} />}>
      {rows.length === 0 ? (
        <Rien>{d.chart_empty_kinds}</Rien>
      ) : table ? (
        <MiniTable
          caption={d.chart_kinds}
          headers={[d.col_category, ...VEHICLE_STATUS_ORDER.map((s) => r.vehicle_status[s]), d.col_total]}
          rows={rows.map((x) => [r.vehicle_kind[x.kind], ...VEHICLE_STATUS_ORDER.map((s) => n(x.counts[s])), n(x.total)])}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2" aria-label={d.chart_kinds}>
            {rows.map((x) => (
              <li key={x.kind} className="flex items-center gap-2.5">
                <span className="sr-only">{tpl(d.kind_row, { kind: r.vehicle_kind[x.kind], total: n(x.total), detail: detail(x.counts) })}</span>
                <span className="w-[34%] shrink-0 truncate text-xs text-fg-2" aria-hidden="true">{r.vehicle_kind[x.kind]}</span>
                <span className="flex min-w-0 flex-1 items-center gap-2" aria-hidden="true">
                  <span className="flex h-3 gap-[2px] overflow-hidden rounded-e-[4px]" style={{ width: `${(x.total / max) * 100}%` }}>
                    {VEHICLE_STATUS_ORDER.filter((s) => x.counts[s] > 0).map((s) => (
                      <span
                        key={s}
                        className={`h-full ${STATUS_FILL[s]}`}
                        style={{ flexGrow: x.counts[s], flexBasis: 0 }}
                        title={`${r.vehicle_kind[x.kind]} · ${r.vehicle_status[s]} : ${n(x.counts[s])}`}
                      />
                    ))}
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-fg">{n(x.total)}</span>
                </span>
              </li>
            ))}
          </ul>
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line pt-2.5" aria-label={d.legend}>
            {VEHICLE_STATUS_ORDER.map((s) => (
              <li key={s} className="flex items-center gap-1.5 text-xs text-fg-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${STATUS_FILL[s]}`} aria-hidden="true" />
                {r.vehicle_status[s]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// 2 · Matériel sous le seuil
// ---------------------------------------------------------------------------

export function LowStockChart({ stock, onOpen }: { stock: readonly StockEntry[]; onOpen?: (s: StockEntry) => void }) {
  const d = useModules().materiel;
  const n = useNombre();
  const [table, setTable] = useState(false);
  const rows = stockShortfall(stock);
  const shown = rows.slice(0, LOW_SHOWN);

  return (
    <Panel title={d.chart_low} subtitle={d.chart_low_sub} actions={rows.length > 0 && <Bascule table={table} onToggle={() => setTable((v) => !v)} />}>
      {rows.length === 0 ? (
        <Rien>{d.chart_empty_low}</Rien>
      ) : table ? (
        <MiniTable
          caption={d.chart_low}
          headers={[d.l_cat, d.col_park, d.l_stock, d.l_threshold]}
          rows={rows.map((s) => [s.desig, s.unitName, n(s.stock), n(s.threshold)])}
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          <ul className="flex flex-col gap-2.5" aria-label={d.chart_low}>
            {shown.map((s) => {
              const grave = s.cover < 0.5;
              const label = tpl(d.low_row, { item: s.desig, park: s.unitName, stock: n(s.stock), threshold: n(s.threshold) });
              const body = (
                <>
                  <span className="flex items-baseline justify-between gap-2 text-xs">
                    <span dir="auto" className="min-w-0 truncate text-fg [text-align:match-parent]">
                      <bdi>{s.desig}</bdi>
                      <span className="text-fg-3"> · <bdi>{s.unitName}</bdi></span>
                    </span>
                    <span className="shrink-0 tabular-nums text-fg-2">
                      <span className="font-semibold text-fg">{n(s.stock)}</span> / {tpl(d.threshold, { n: n(s.threshold) })} ·{" "}
                      <span className={grave ? "font-semibold text-red-700 dark:text-danger-400" : "text-amber-800 dark:text-amber-400"}>{tpl(d.missing, { n: n(s.missing) })}</span>
                    </span>
                  </span>
                  <span className="mt-1 block h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                    <span className={`block h-full rounded-e-[4px] ${grave ? "bg-danger-500" : "bg-amber-500"}`} style={{ width: `${Math.max(2, s.cover * 100)}%` }} />
                  </span>
                </>
              );
              return (
                <li key={s.id} title={label}>
                  {onOpen ? (
                    <button type="button" className="block w-full rounded-md text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={label} onClick={() => onOpen(s)}>
                      {body}
                    </button>
                  ) : (
                    <div>
                      <span className="sr-only">{label}</span>
                      <span aria-hidden="true">{body}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {rows.length > shown.length && <p className="text-xs text-fg-3">{tpl(d.more_lines, { n: n(rows.length - shown.length) })}</p>}
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// 3 · Moyens engagés par incident
// ---------------------------------------------------------------------------

export function IncidentsChart({ open }: { open: readonly EngagementView[] }) {
  const d = useModules().materiel;
  const n = useNombre();
  const [table, setTable] = useState(false);
  const rows = meansByIncident(open);
  const max = Math.max(1, ...rows.map((x) => x.vehicles));

  return (
    <Panel title={d.chart_incidents} subtitle={d.chart_incidents_sub} actions={rows.length > 0 && <Bascule table={table} onToggle={() => setTable((v) => !v)} />}>
      {rows.length === 0 ? (
        <Rien>{d.chart_empty_incidents}</Rien>
      ) : table ? (
        <MiniTable caption={d.chart_incidents} headers={[d.col_incident, d.col_vehicles, d.col_qty]} rows={rows.map((x) => [x.label, n(x.vehicles), n(x.stock)])} />
      ) : (
        <ul className="flex flex-col gap-2.5" aria-label={d.chart_incidents}>
          {rows.map((x) => (
            <li key={x.incidentId || x.label}>
              <span className="sr-only">{tpl(d.inc_row, { incident: x.label, v: n(x.vehicles), q: n(x.stock) })}</span>
              <span dir="auto" className="block truncate text-xs text-fg [text-align:match-parent]" aria-hidden="true" title={x.label}>
                <bdi>{x.label}</bdi>
              </span>
              <span className="mt-1 flex items-center gap-2" aria-hidden="true">
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  {x.vehicles > 0 && <span className="block h-2.5 rounded-e-[4px] bg-blue-500" style={{ width: `${(x.vehicles / max) * 100}%` }} title={tpl(d.inc_vehicles, { n: n(x.vehicles) })} />}
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-fg">{tpl(d.inc_vehicles, { n: n(x.vehicles) })}</span>
                </span>
                {x.stock > 0 && <span className="shrink-0 text-xs tabular-nums text-fg-2">+ {tpl(d.inc_qty, { n: n(x.stock) })}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
