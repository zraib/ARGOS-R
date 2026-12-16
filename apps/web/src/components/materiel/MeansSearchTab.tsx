"use client";

// ============================================================================
// IRIS — Moyens et équipement, vue « Recherche » (ADR 0032)
//
// Tout ce que la station peut faire partir, d'un seul écran : les véhicules
// de toutes les entités (unités, établissements de santé, abris, sites
// mortuaires) et le matériel de tous les parcs. Les chiffres du haut sont
// ceux de la station ; la recherche et les facettes resserrent les graphes et
// les résultats ensemble, pour répondre à « combien d'ambulances libres dans
// les établissements de santé ? » sans quitter l'écran.
// ============================================================================

import { useEffect, useId, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatTile } from "@/components/ui/StatTile";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD } from "@/app/administration/_parts/AdminUI";
import { Chargement, useNombre } from "@/components/opsnet/OpsnetParts";
import { HOLDER_KINDS, VEHICLE_KINDS } from "@/lib/roster";
import type { MeansFilter, StockEntry } from "@/lib/registres";
import {
  NO_MATERIEL_FILTER,
  applySuggestion,
  filterIsEmpty,
  filterStockLines,
  filterVehicles,
  meansKpis,
  type MaterielFilter,
  type MeansScope,
} from "@/lib/materiel";
import { MeansCombobox } from "@/components/materiel/MeansCombobox";
import { IncidentsChart, KindsChart, LowStockChart } from "@/components/materiel/MeansCharts";
import { MeansResults } from "@/components/materiel/MeansResults";
import { VehicleProfileModal } from "@/components/materiel/VehicleProfileModal";
import { StockLineModal } from "@/components/materiel/StockLineModal";

const STATUSES: readonly MeansFilter["status"][] = ["all", "free", "available", "engaged", "maintenance", "out_of_service"];
const SCOPES: readonly MeansScope[] = ["all", "vehicles", "stock"];

export function MeansSearchTab({ onMovements }: { onMovements?: (itemId: string) => void }) {
  const m = useModules();
  const d = m.materiel;
  const r = m.capacite.roster;
  const reg = m.registres;
  const n = useNombre();
  const uid = useId();
  const dir = useArgos((s) => s.meansDir);
  const status = useArgos((s) => s.meansStatus);
  const permissions = useArgos((s) => s.permissions);
  const loadMeans = useArgos((s) => s.loadMeans);
  const [f, setF] = useState<MaterielFilter>(NO_MATERIEL_FILTER);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [line, setLine] = useState<StockEntry | null>(null);

  // La recherche se lit dès que les droits sont connus ; le flux temps réel la tient à jour.
  useEffect(() => {
    void loadMeans();
  }, [loadMeans, permissions]);

  const kindLabels = r.vehicle_kind;
  const vehicles = useMemo(() => (dir ? filterVehicles(dir.vehicles, f, (k) => kindLabels[k]) : []), [dir, f, kindLabels]);
  const stock = useMemo(() => (dir ? filterStockLines(dir.stock, f) : []), [dir, f]);

  if (status === "denied") return <EmptyState carte label={d.denied} />;
  if (status === "error" && !dir) return <EmptyState carte label={d.error} />;
  if (!dir) return <Chargement />;

  const k = meansKpis(dir.vehicles, dir.stock, dir.open);
  const set = (patch: Partial<MaterielFilter>) => setF((cur) => ({ ...cur, ...patch }));
  const scopes: SegmentedOption<MeansScope>[] = SCOPES.map((s) => ({ value: s, label: d.scope[s] }));
  // Le matériel des parcs n'a ni catégorie de véhicule ni autre entité qu'une unité : le dire quand une facette l'écarte.
  const stockHidden = f.scope !== "vehicles" && (f.kind !== "all" || (f.holderKind !== "all" && f.holderKind !== "unit"));
  // Ligne fraîche de la recherche (après un geste, le stock a bougé).
  const lineNow = line ? dir.stock.find((s) => s.id === line.id) ?? line : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label={d.kpi_vehicles} value={n(k.vehicles)} icon={UI_ICONS.truck} tint="gray" sub={d.kpi_vehicles_sub} />
        <StatTile label={d.kpi_free} value={n(k.free)} icon={UI_ICONS.check} tint="green" sub={d.kpi_free_sub} />
        <StatTile label={d.kpi_engaged} value={n(k.engaged)} icon={UI_ICONS.target} tint="blue" sub={d.kpi_engaged_sub} />
        <StatTile label={d.kpi_down} value={n(k.down)} icon={UI_ICONS.power} tint={k.down > 0 ? "amber" : "gray"} sub={d.kpi_down_sub} />
        <StatTile label={d.kpi_low} value={n(k.lowLines)} icon={UI_ICONS.alert} tint={k.lowLines > 0 ? "danger" : "gray"} sub={tpl(d.kpi_low_sub, { n: n(k.stockLines) })} />
        <StatTile label={d.kpi_attention} value={n(k.attention)} icon={UI_ICONS.clock} tint={k.attention > 0 ? "amber" : "gray"} sub={d.kpi_attention_sub} />
      </div>

      <section aria-label={d.facets} className="carte flex flex-col gap-3 p-3 sm:p-4">
        <MeansCombobox
          value={f.q}
          onChange={(q) => set({ q })}
          onPick={(s) => setF((cur) => applySuggestion(cur, s))}
          vehicles={dir.vehicles}
          stock={dir.stock}
        />
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
          <div className="flex flex-col gap-1">
            <span aria-hidden="true" className="text-[11px] font-medium uppercase tracking-wider text-fg-3">{d.f_scope}</span>
            <Segmented options={scopes} value={f.scope} onChange={(scope) => set({ scope })} label={d.f_scope} />
          </div>
          <div className="flex min-w-[10rem] flex-1 basis-full flex-col gap-1 sm:basis-auto sm:flex-none">
            <label htmlFor={`${uid}-kind`} className="text-[11px] font-medium uppercase tracking-wider text-fg-3">{d.f_kind}</label>
            <select id={`${uid}-kind`} className={`${FIELD} sm:w-48`} value={f.kind} disabled={f.scope === "stock"} onChange={(e) => set({ kind: e.target.value as MaterielFilter["kind"] })}>
              <option value="all">{d.f_kind_all}</option>
              {VEHICLE_KINDS.map((kind) => (
                <option key={kind} value={kind}>{r.vehicle_kind[kind]}</option>
              ))}
            </select>
          </div>
          <div className="flex min-w-[10rem] flex-1 basis-full flex-col gap-1 sm:basis-auto sm:flex-none">
            <label htmlFor={`${uid}-holder`} className="text-[11px] font-medium uppercase tracking-wider text-fg-3">{d.f_holder}</label>
            <select id={`${uid}-holder`} className={`${FIELD} sm:w-52`} value={f.holderKind} onChange={(e) => set({ holderKind: e.target.value as MaterielFilter["holderKind"] })}>
              <option value="all">{d.f_holder_all}</option>
              {HOLDER_KINDS.map((h) => (
                <option key={h} value={h}>{reg.holder_kind[h]}</option>
              ))}
            </select>
          </div>
          <div className="flex min-w-[10rem] flex-1 basis-full flex-col gap-1 sm:basis-auto sm:flex-none">
            <label htmlFor={`${uid}-status`} className="text-[11px] font-medium uppercase tracking-wider text-fg-3">{d.f_status}</label>
            <select id={`${uid}-status`} className={`${FIELD} sm:w-56`} value={f.status} onChange={(e) => set({ status: e.target.value as MaterielFilter["status"] })}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{d.status[s]}</option>
              ))}
            </select>
          </div>
          {!filterIsEmpty(f) && (
            <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setF(NO_MATERIEL_FILTER)}>
              <Icon path={UI_ICONS.close} size={14} />
              {d.reset}
            </button>
          )}
        </div>
        <p className="text-xs text-fg-2" role="status">
          {tpl(d.found, { v: n(vehicles.length), s: n(stock.length) })}
          {stockHidden && <span className="text-fg-3"> — {d.stock_note}</span>}
        </p>
      </section>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <KindsChart vehicles={vehicles} />
        <LowStockChart stock={stock} onOpen={setLine} />
        <IncidentsChart open={dir.open} />
      </div>

      <MeansResults
        vehicles={vehicles}
        stock={stock}
        canAssign={dir.canAssign}
        canRelease={dir.canRelease}
        onOpenVehicle={setVehicleId}
        onOpenStock={setLine}
      />

      {vehicleId && <VehicleProfileModal vehicleId={vehicleId} onClose={() => setVehicleId(null)} />}
      {lineNow && (
        <StockLineModal
          entry={lineNow}
          canAssign={dir.canAssign}
          onClose={() => setLine(null)}
          onMovements={
            onMovements
              ? (id) => {
                  setLine(null);
                  onMovements(id);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
