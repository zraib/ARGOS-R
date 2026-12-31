"use client";

// ============================================================================
// IRIS — la fiche d'un parc d'équipement, en pleine page (ADR 0043)
//
// Un parc est celui d'une unité : il en porte l'identifiant et le nom. À
// gauche ce qu'il tient et ce qui manque ; à droite le stock, le journal des
// mouvements, ce qui est sorti sur une opération, les véhicules, et les bons
// de travail qui le concernent. Le stock vient du catalogue, donc du flux : un
// mouvement inscrit ailleurs s'y lit aussitôt.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useArgos, useDict, useModules } from "@/lib/store";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { api } from "@/lib/api";
import { hasPermission, mayRead } from "@/lib/permissions";
import { useResponsibility } from "@/lib/responsibility";
import { useMaintainsSide } from "@/lib/useHeldSides";
import { parkTodos } from "@/lib/poste";
import { fold } from "@/lib/roster";
import { fleetOf } from "@/lib/soins";
import { hoursLabel } from "@/lib/registres";
import { sideOfUnit } from "@/lib/sides";
import { HREF } from "@/lib/nav";
import { isOrderClosed, type OrderSnapshot } from "@/lib/workorders";
import { NO_ENGAGEMENTS_FILTER, openMeansEngagements } from "@/lib/materiel";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { EmptyState } from "@/components/ui/EmptyState";
import { ArcGauge, Dossier, DossierIdentity, FactList, Insignia, type Signal } from "@/components/console";
import { Chargement } from "@/components/opsnet/OpsnetParts";
import { IconButton } from "@/components/responsibility/Shared";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { VehiclesPanel, useHolderRoster } from "@/components/roster/RosterPanels";
import { RecordTabs } from "@/components/poste/RecordTabs";
import { CondPill, FlagPill } from "@/components/materiel/MaterielParts";
import { MovementsTable } from "@/components/materiel/MovementsTable";
import { MovementModal } from "@/components/materiel/MovementModal";
import { ItemModal, RemoveItemModal, type EquipItem } from "@/components/materiel/ItemModal";

type Filter = "all" | "low" | "down";
const low = (i: EquipItem) => i.stock < i.threshold;

const ORDER_TONE: Record<OrderSnapshot["priority"], Tone> = { urgent: "red", high: "amber", medium: "blue", low: "gray" };
const ORDER_PRIORITY = { urgent: "pr_urgent", high: "pr_high", medium: "pr_medium", low: "pr_low" } as const;
const ORDER_STATUS = {
  requested: "st_requested", approved: "st_approved", assigned: "st_assigned", inprogress: "st_inprogress", done: "st_done", verified: "st_verified", cancelled: "st_cancelled",
} as const;

/** Les bons ne portent que le libellé de l'unité (« 3e BG ») : on le rapproche de ceux que le parc connaît. */
function useParkOrders(names: readonly string[], enabled: boolean): OrderSnapshot[] | null {
  const [orders, setOrders] = useState<OrderSnapshot[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let vivant = true;
    void api.getOrders().then((r) => vivant && setOrders(r.data ?? [])).catch(() => vivant && setOrders([]));
    return () => {
      vivant = false;
    };
  }, [enabled]);
  const key = names.map(fold).join("|");
  return useMemo(() => {
    const mine = new Set(key.split("|"));
    return orders && orders.filter((o) => mine.has(fold(o.unit.trim())));
  }, [orders, key]);
}

export function ParkRecord({ unitId }: { unitId: string }) {
  const t = useDict();
  const m = useModules();
  const p = m.poste.park;
  const { n, pct } = useFormat();
  const permissions = useArgos((s) => s.permissions);
  const unit = useArgos((s) => s.units.find((u) => u.id === unitId));
  const equipment = useArgos((s) => s.catalog.equipment);
  const loaded = useArgos((s) => s.domainLoaded);
  const loadDomain = useArgos((s) => s.loadDomain);
  const board = useArgos((s) => s.inventoryBoard);
  const loadInventory = useArgos((s) => s.loadInventory);
  const dir = useArgos((s) => s.meansDir);
  const loadMeans = useArgos((s) => s.loadMeans);
  const fleet = useArgos((s) => s.holderVehicles);
  const { kind, entityId } = useResponsibility();
  useHolderRoster("unit", unitId);
  useEffect(() => {
    void loadInventory();
    void loadMeans();
  }, [loadInventory, loadMeans, permissions]);

  const own = kind === "equipment" && entityId === unitId;
  // Un parc se tient par son responsable, ou par la logistique de son côté (ADR 0044).
  const mySide = useMaintainsSide(sideOfUnit(unit));
  const can = (right: string) => hasPermission(permissions, right) && (kind ? own : mySide);
  const canRecord = !!board?.parks.find((x) => x.unitId === unitId)?.held;
  const canAdd = can("equipment:create");
  const canEdit = can("equipment:update");
  const canRemove = own || (!kind && hasPermission(permissions, "equipment:archive"));

  const items = useMemo(() => equipment.filter((i) => i.unitId === unitId) as EquipItem[], [equipment, unitId]);
  const name = unit?.nom ?? board?.parks.find((x) => x.unitId === unitId)?.name ?? items[0]?.unit ?? unitId;
  const labels = useMemo(() => [...new Set([name, ...items.map((i) => i.unit)])], [name, items]);
  const readsOrders = permissions !== null && mayRead(permissions, "workorders:view");
  const orders = useParkOrders(labels, readsOrders);
  const openOrders = orders?.filter((o) => !isOrderClosed(o.status)) ?? [];
  const moves = useMemo(() => (board?.movements ?? []).filter((mv) => mv.unitId === unitId || mv.toUnitId === unitId), [board, unitId]);
  const out = useMemo(
    () => (dir ? openMeansEngagements(dir.open, { ...NO_ENGAGEMENTS_FILTER, kind: "stock" }).filter((e) => e.holderId === unitId) : []),
    [dir, unitId],
  );
  const vehicles = fleet && fleet.holderKind === "unit" && fleet.holderId === unitId ? fleet.vehicles : null;
  const parc = vehicles && fleetOf(vehicles);

  const [filter, setFilter] = useState<Filter>("all");
  const [item, setItem] = useState<EquipItem | "new" | null>(null);
  const [removing, setRemoving] = useState<EquipItem | null>(null);
  const [recording, setRecording] = useState(false);
  const closeItem = useCallback(() => {
    setItem(null);
    setRemoving(null);
    void loadDomain();
    void loadInventory();
  }, [loadDomain, loadInventory]);

  if (!loaded && items.length === 0) return <Chargement />;

  const under = items.filter(low).length;
  const oos = items.filter((i) => i.cond === "oos").length;
  const repair = items.filter((i) => i.cond === "repair").length;
  const held = items.length - under;
  const share = items.length > 0 ? Math.round((held / items.length) * 100) : null;
  const signal: Signal = items.length === 0 ? "idle" : under === 0 ? "ok" : share !== null && share < 50 ? "crit" : "warn";
  const matches: Record<Filter, (i: EquipItem) => boolean> = { all: () => true, low, down: (i) => i.cond !== "ok" };
  // Ce qui manque le plus d'abord : c'est ce qu'on vient chercher.
  const shown = items.filter(matches[filter]).sort((a, b) => Number(low(b)) - Number(low(a)) || a.desig.localeCompare(b.desig));

  return (
    <>
      <Dossier
        trail={<bdi dir="ltr">{p.code} · {unitId}</bdi>}
        actions={
          canAdd || canRecord ? (
            <>
              {canRecord && (
                <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setRecording(true)}>
                  <Icon path={UI_ICONS.package} size={14} />
                  {p.move}
                </button>
              )}
              {canAdd && (
                <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setItem("new")}>
                  <Icon path={UI_ICONS.plus} size={14} />
                  {p.add}
                </button>
              )}
            </>
          ) : undefined
        }
        identity={
          <DossierIdentity
            insignia={<Insignia size="lg" code={p.code} icon={NAV_ICONS.res} title={p.title} />}
            code={unitId}
            title={name}
            place={p.title}
            side={unit && sideOfUnit(unit)}
            status={{ label: items.length === 0 ? p.status.empty : under > 0 ? p.status.low : p.status.ok, signal }}
            gauge={<ArcGauge value={share} signal={signal} label={p.gauge} display={share === null ? undefined : pct(share)} sub={tpl(p.gauge_sub, { ok: n(held), n: n(items.length) })} />}
          >
            <FactList
              facts={[
                { label: p.f_items, value: n(items.length) },
                { label: p.f_low, value: n(under), signal: under > 0 ? "crit" : undefined },
                { label: p.f_repair, value: n(repair), signal: repair > 0 ? "warn" : undefined },
                { label: p.f_oos, value: n(oos), signal: oos > 0 ? "warn" : undefined },
                ...(parc ? [{ label: p.f_vehicles, value: <bdi dir="ltr">{`${n(parc.free)} / ${n(parc.total)}`}</bdi> }] : []),
              ]}
            />
            <ResponsibleCard kind="equipment" entityId={unitId} entityName={name} />
          </DossierIdentity>
        }
      >
        <RecordTabs
          name={name}
          label={m.entites.record_tabs}
          first="stock"
          todos={parkTodos(items, { vehiclesDown: parc?.down ?? 0, reliefs: out.filter((e) => e.relief || !e.incidentOpen).length, openOrders: openOrders.length })}
          tabs={[
            {
              value: "stock",
              label: p.tab_stock,
              count: items.length,
              content: () => (
                <>
                  {items.length > 0 && (
                    <Segmented<Filter>
                      label={p.tab_stock}
                      value={filter}
                      onChange={setFilter}
                      className="max-w-full self-start"
                      options={[
                        { value: "all", label: p.filter_all, count: items.length },
                        { value: "low", label: p.filter_low, count: under },
                        { value: "down", label: p.filter_down, count: repair + oos },
                      ]}
                    />
                  )}
                  {shown.length === 0 ? (
                    <EmptyState carte label={items.length === 0 ? m.resp.e_empty : m.common.none} />
                  ) : (
                    <ul className="grid gap-2 2xl:grid-cols-2">
                      {shown.map((it) => (
                        <li key={it.id} className="carte flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
                          <div className="min-w-0 flex-1 basis-40">
                            <p dir="auto" className="break-words text-[13px] font-semibold text-fg [text-align:match-parent]">{it.desig}</p>
                            <p className="mt-0.5 text-xs text-fg-3">
                              <bdi className="font-mono">{it.id}</bdi> · <bdi>{it.cat}</bdi>
                            </p>
                          </div>
                          <span className="flex flex-wrap gap-1.5">
                            {low(it) && <Pill tone="red" label={m.resp.e_low} size="sm" />}
                            <CondPill cond={it.cond} size="sm" />
                          </span>
                          <p className="shrink-0 text-end">
                            <span className={`block text-lg font-semibold leading-tight tabular-nums ${low(it) ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{n(it.stock)}</span>
                            <span className="block text-xs tabular-nums text-fg-3">{m.resp.e_threshold} {n(it.threshold)}</span>
                          </p>
                          {(canEdit || canRemove) && (
                            <span className="flex shrink-0 gap-1">
                              {canEdit && <IconButton icon={UI_ICONS.edit} label={labelValue(t, m.resp.edit, it.desig)} onClick={() => setItem(it)} />}
                              {canRemove && <IconButton icon={UI_ICONS.trash} label={labelValue(t, m.resp.delete, it.desig)} danger onClick={() => setRemoving(it)} />}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ),
            },
            {
              value: "moves",
              label: p.tab_moves,
              count: board ? moves.length : undefined,
              content: () => (!board ? <Chargement /> : moves.length === 0 ? <EmptyState carte label={p.moves_empty} /> : <MovementsTable moves={moves} />),
            },
            {
              value: "out",
              label: p.tab_out,
              count: dir ? out.length : undefined,
              content: () => <ParkOut rows={out} loading={!dir} />,
            },
            { value: "veh", label: p.tab_vehicles, count: vehicles?.length, content: () => <VehiclesPanel /> },
            {
              value: "orders",
              label: p.tab_orders,
              count: orders ? openOrders.length : undefined,
              show: readsOrders,
              content: () => <ParkOrders orders={orders} />,
            },
          ]}
        />
      </Dossier>
      {item && <ItemModal unitId={unitId} parkName={name} item={item === "new" ? undefined : item} cats={[...new Set(equipment.map((i) => i.cat))].sort()} onClose={() => setItem(null)} onDone={closeItem} />}
      {removing && <RemoveItemModal unitId={unitId} parkName={name} item={removing} onClose={() => setRemoving(null)} onDone={closeItem} />}
      {canRecord && board && <MovementModal open={recording} onClose={() => setRecording(false)} park={unitId} parkNames={board.parks} />}
    </>
  );
}

/** Ce qui est parti sur une opération, le plus ancien d'abord : ce qui doit rentrer, et depuis quand. */
function ParkOut({ rows, loading }: { rows: ReturnType<typeof openMeansEngagements>; loading: boolean }) {
  const m = useModules();
  const d = m.materiel;
  const f = useFormat();
  if (loading) return <Chargement />;
  return (
    <>
      {rows.length === 0 ? (
        <EmptyState carte label={d.park_out_empty} />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((e) => (
            <li key={e.id} className="carte flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
              <div className="min-w-0 flex-1 basis-40">
                <p dir="auto" className="break-words text-[13px] font-semibold text-fg [text-align:match-parent]">
                  <bdi>{tpl(d.park_out_row, { qty: String(e.qty), item: e.label, incident: e.incidentLabel })}</bdi>
                </p>
                <p className="mt-0.5 text-xs text-fg-3">
                  {f.dayTime(e.assignedAt)} · {hoursLabel(e.hours, m.registres.hours)}
                  {e.mission && <> · <bdi>{e.mission}</bdi></>}
                </p>
              </div>
              <FlagPill engagement={e} />
            </li>
          ))}
        </ul>
      )}
      <Link href={`${HREF.equip}?vue=engagements`} className="btn-discret self-start text-sm max-lg:min-h-[44px]">
        <Icon path={UI_ICONS.target} size={14} />
        {d.park_open}
      </Link>
    </>
  );
}

function ParkOrders({ orders }: { orders: OrderSnapshot[] | null }) {
  const m = useModules();
  const p = m.poste.park;
  const w = m.workorders;
  if (!orders) return <Chargement />;
  // Les bons à faire d'abord ; les clos restent lisibles, plus bas.
  const rows = [...orders].sort((a, b) => Number(isOrderClosed(a.status)) - Number(isOrderClosed(b.status)));
  return (
    <>
      {rows.length === 0 ? (
        <EmptyState carte label={p.orders_empty} />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((o) => (
            <li key={o.id} className="carte flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
              <div className="min-w-0 flex-1 basis-40">
                <p dir="auto" className="break-words text-[13px] font-semibold text-fg [text-align:match-parent]">{o.subject}</p>
                <p className="mt-0.5 text-xs text-fg-3">
                  <bdi className="font-mono">{o.id}</bdi> · <bdi>{o.sla}</bdi>
                  {o.assignee && <> · <bdi>{o.assignee}</bdi></>}
                </p>
              </div>
              <span className="flex flex-wrap gap-1.5">
                <Pill tone={isOrderClosed(o.status) ? "gray" : "blue"} label={w[ORDER_STATUS[o.status]]} size="sm" />
                <Pill tone={ORDER_TONE[o.priority]} label={w[ORDER_PRIORITY[o.priority]]} size="sm" />
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link href={HREF.workorders} className="btn-discret self-start text-sm max-lg:min-h-[44px]">
        <Icon path={NAV_ICONS.plans} size={14} />
        {p.orders_open}
      </Link>
    </>
  );
}
