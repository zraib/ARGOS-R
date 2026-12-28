"use client";

// ============================================================================
// IRIS — tableau de bord des Moyens et équipement : le parc roule-t-il ?
//
// Les véhicules libres dans le temps, par catégorie et par entité ; chaque
// article face à SON seuil ; ce que le magasin a bougé cette semaine ; ce qui
// est parti sur chaque incident. La recherche et l'inventaire ont leurs onglets.
// ============================================================================

import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SERIE } from "@/components/charts/palette";
import { BulletRows } from "@/components/charts/BulletRows";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { HeatMatrix } from "@/components/charts/HeatMatrix";
import { KindsChart } from "@/components/materiel/MeansCharts";
import { DashGrid, DashPanel, FILL, SPAN } from "@/components/dashboards/DashPanel";
import { EngagementFlowPanel } from "@/components/dashboards/EngagementFlowPanel";
import { TrendPanel } from "@/components/dashboards/TrendPanel";
import { pick } from "@/lib/dashboards/history";
import { fleetHealth, fleetMatrix, movementsByDay, stockCover } from "@/lib/dashboards/moyens";
import { MOVEMENT_TYPES, type MovementType } from "@/lib/inventory";
import type { MeansDirectoryView } from "@/lib/registres";
import { HOLDER_KINDS, VEHICLE_KINDS, type VehicleKind } from "@/lib/roster";

/** Une nature de mouvement n'est pas un état : quatre pas de la teinte de section et du gris. */
/** Trois mouvements réels, trois teintes ; une correction ne déplace rien : elle reste neutre. */
const MOVE_FILL: Record<MovementType, string> = { in: "bg-serie-1", out: "bg-serie-2", transfer: "bg-serie-3", adjust: "bg-fg-3" };
/** Assez pour voir les manques et le premier article tranquille ; le tableau les liste tous. */
const COVER_SHOWN = 6;

export function MoyensDashboard({ dir, onKind, onMovements }: { dir: MeansDirectoryView; onKind: (kind: VehicleKind) => void; onMovements: (itemId: string) => void }) {
  const m = useModules();
  const d = m.tableaux;
  const e = d.me;
  const kinds = m.capacite.roster.vehicle_kind;
  const holders = m.registres.holder_kind;
  const { n, dayShort, date } = useFormat();
  const board = useArgos((s) => s.inventoryBoard);
  const { vehicles, stock, open } = dir;
  const health = useMemo(() => fleetHealth(vehicles), [vehicles]);
  const matrix = useMemo(() => fleetMatrix(vehicles, VEHICLE_KINDS), [vehicles]);
  const cover = useMemo(() => stockCover(stock), [stock]);
  const days = useMemo(() => movementsByDay(board?.movements ?? [], new Date()), [board]);
  const used = HOLDER_KINDS.filter((k) => matrix.some((x) => x.cells[k].total > 0));
  const gaps = matrix.filter((x) => x.free === 0).map((x) => kinds[x.kind]);
  const moves: Record<MovementType, string> = { in: m.equip.mv_in, out: m.equip.mv_out, transfer: m.equip.mv_transfer, adjust: m.capacite.equip.mv_adjust };
  const away = useMemo(() => open.filter((x) => x.kind === "vehicle"), [open]);
  const total = days.reduce((s, x) => s + x.total, 0);
  // La piste va jusqu'au double du seuil : un stock large n'écrase pas les manques.
  const track = (points: number) => Math.min(100, points / 2);

  return (
    <DashGrid>
      <TrendPanel
        title={e.trend.title}
        className={SPAN.large}
        unit="count"
        series={(r) => [
          { key: "available", label: e.trend.available, color: SERIE.nominal, values: pick(r, (x) => x.vehicles?.available) },
          { key: "engaged", label: e.trend.engaged, color: SERIE.info, dash: "7 3", values: pick(r, (x) => x.vehicles?.engaged) },
          { key: "down", label: e.trend.down, color: SERIE.tendu, dash: "2 3", values: pick(r, (x) => (x.vehicles ? x.vehicles.maintenance + x.vehicles.out_of_service : null)) },
        ]}
        insight={tpl(e.trend.insight, { n: n(health.free) })}
        height={290}
      />
      <DashPanel
        title={e.cover.title}
        className={SPAN.small}
        insight={tpl(e.cover.insight, { n: n(cover.filter((c) => c.missing > 0).length), t: n(cover.length) })}
        empty={cover.length === 0 && e.cover.empty}
        table={{
          headers: [m.equip.col_item, m.equip.col_stock, m.equip.col_threshold],
          rows: cover.map((c) => ({ key: c.entry.id, cells: [c.entry.desig, n(c.entry.stock), n(c.entry.threshold)], onOpen: () => onMovements(c.entry.id) })),
        }}
      >
        <BulletRows
          label={e.cover.title}
          marks={[{ at: 50, label: e.cover.threshold }]}
          onOpen={onMovements}
          rows={cover.slice(0, COVER_SHOWN).map((c) => ({
            key: c.entry.id,
            label: c.entry.desig,
            sub: c.entry.unitName,
            pct: track(c.cover),
            signal: c.cover < 50 ? ("crit" as const) : c.cover < 100 ? ("warn" as const) : ("ok" as const),
            value: tpl(e.cover.value, { s: n(c.entry.stock), t: n(c.entry.threshold) }),
            note: c.missing > 0 ? tpl(e.cover.missing, { n: n(c.missing) }) : c.cover === 100 ? e.cover.level : e.cover.enough,
          }))}
        />
      </DashPanel>

      <DashPanel title={e.matrix.title} className={SPAN.large} insight={gaps.length > 0 ? tpl(e.matrix.insight_gap, { list: gaps.join(", ") }) : e.matrix.insight}>
        <HeatMatrix
          caption={e.matrix.title}
          corner={e.matrix.kind}
          columns={[...used.map((k) => ({ key: k, label: holders[k] })), { key: "all", label: e.matrix.all }]}
          onRow={(k) => onKind(k as VehicleKind)}
          rows={matrix.map((x) => ({
            key: x.kind,
            label: kinds[x.kind],
            cells: [
              ...used.map((k) => {
                const c = x.cells[k];
                if (c.total === 0) return null;
                return {
                  text: tpl("{a}/{b}", { a: n(c.free), b: n(c.total) }),
                  level: c.free / Math.max(1, ...matrix.flatMap((y) => used.map((z) => y.cells[z].free))),
                  title: tpl(e.matrix.cell, { kind: kinds[x.kind], holder: holders[k], free: n(c.free), total: n(c.total) }),
                };
              }),
              { text: tpl("{a}/{b}", { a: n(x.free), b: n(x.total) }), signal: x.free === 0 ? ("crit" as const) : undefined },
            ],
          }))}
        />
      </DashPanel>
      <div className={`${SPAN.small} ${FILL}`}>
        <KindsChart vehicles={vehicles} />
      </div>

      {board && (
        <DashPanel
          title={e.movements.title}
          className={SPAN.large}
          insight={tpl(e.movements.insight, { n: n(total) })}
          empty={total === 0 && e.movements.empty}
          table={{
            headers: [e.movements.day, ...MOVEMENT_TYPES.map((x) => moves[x]), d.col_total],
            rows: days.map((x) => ({ key: String(x.day), cells: [date(x.day), ...MOVEMENT_TYPES.map((k) => n(x.counts[k])), n(x.total)] })),
          }}
        >
          <ColumnChart
            label={e.movements.title}
            parts={MOVEMENT_TYPES.map((k) => ({ key: k, label: moves[k], fill: MOVE_FILL[k] }))}
            columns={days.map((x) => ({ key: String(x.day), label: dayShort(x.day), title: date(x.day), values: x.counts }))}
          />
        </DashPanel>
      )}
      <EngagementFlowPanel title={e.flow.title} className={board ? SPAN.small : SPAN.full} open={away} max={6} insight={(a, k) => tpl(e.flow.insight, { n: n(a), k: n(k) })} empty={e.flow.empty} />
    </DashGrid>
  );
}
