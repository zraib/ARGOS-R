"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { StatTile } from "@/components/ui/StatTile";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { hasPermission } from "@/lib/permissions";
import { useMyPermissions } from "@/lib/usePermissions";
import {
  canCancelOrder,
  isOrderClosed,
  nextOrderSteps,
  ORDER_PRIORITIES,
  stepNeedsAssignee,
  type OrderPriority,
  type OrderSnapshot,
  type OrderStatus,
  type OrderSummary,
} from "@/lib/workorders";

type PriorityKey = "pr_low" | "pr_medium" | "pr_high" | "pr_urgent";
const PRIORITY: Record<OrderPriority, { tone: Tone; key: PriorityKey }> = {
  urgent: { tone: "red", key: "pr_urgent" },
  high: { tone: "amber", key: "pr_high" },
  medium: { tone: "gold", key: "pr_medium" },
  low: { tone: "gray", key: "pr_low" },
};

type StatusKey = "st_requested" | "st_approved" | "st_assigned" | "st_inprogress" | "st_done" | "st_verified" | "st_cancelled";
const COLUMNS: { key: Exclude<OrderStatus, "cancelled">; labelKey: StatusKey; dot: string }[] = [
  { key: "requested", labelKey: "st_requested", dot: "#9CA3AF" },
  { key: "approved", labelKey: "st_approved", dot: "#3B82F6" },
  { key: "assigned", labelKey: "st_assigned", dot: "#8B5CF6" },
  { key: "inprogress", labelKey: "st_inprogress", dot: "#C9A84C" },
  { key: "done", labelKey: "st_done", dot: "#10B981" },
  { key: "verified", labelKey: "st_verified", dot: "#059669" },
];
const STATUS_KEY: Record<OrderStatus, StatusKey> = {
  requested: "st_requested",
  approved: "st_approved",
  assigned: "st_assigned",
  inprogress: "st_inprogress",
  done: "st_done",
  verified: "st_verified",
  cancelled: "st_cancelled",
};

const labelCls = "mb-1 block text-xs font-semibold text-gray-600 dark:text-rdia-200";
// 16 px sous `md` : en dessous, iOS zoome à la mise au point du champ.
const inputCls = "input-champ w-full text-base md:text-sm";

/**
 * Bons de travail — lus et pilotés par l'API `/orders` (module orders) : la
 * liste, les tuiles (`/orders/summary`) et chaque geste (ouverture, exécutant,
 * étape suivante, annulation) passent par le serveur, qui tient le cycle de vie.
 */
export default function WorkOrdersPage() {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const perms = useMyPermissions();
  const canCreate = hasPermission(perms, "workorders:create");
  const canUpdate = hasPermission(perms, "workorders:update");

  // `null` = pas encore chargé ; une liste vide = rien, ou rien de lisible pour ce rôle.
  const [orders, setOrders] = useState<OrderSnapshot[] | null>(null);
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [creating, setCreating] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [list, sum] = await Promise.allSettled([api.getOrders(), api.getOrdersSummary()]);
    const rows = list.status === "fulfilled" ? list.value.data : undefined;
    setOrders(Array.isArray(rows) ? rows : []);
    setSummary(sum.status === "fulfilled" ? (sum.value.data ?? null) : null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sel = orders?.find((o) => o.id === selId) ?? null;
  const visible = useMemo(() => (orders ?? []).filter((o) => o.status !== "cancelled"), [orders]);
  const tile = (v: number | undefined) => (v === undefined ? "—" : v);

  return (
    <section className="flex flex-col gap-4 animate-fade-in">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label={m.workorders.kpi_open} value={tile(summary?.open)} icon={NAV_ICONS.plans} tint="or" />
        <StatTile label={m.workorders.kpi_progress} value={tile(summary?.inProgress)} icon={KPI_ICONS.units} tint="blue" />
        <StatTile label={m.workorders.kpi_overdue} value={tile(summary?.overdue)} icon={KPI_ICONS.incidents} tint="danger" />
      </div>

      {canCreate && (
        <div className="flex justify-end">
          <button className="btn-primaire cible-tactile flex w-full items-center justify-center gap-1.5 text-sm sm:w-auto" onClick={() => setCreating(true)}>
            <Icon path={UI_ICONS.plus} size={15} />
            {m.workorders.new_order}
          </button>
        </div>
      )}

      {orders === null && <EmptyState label={m.resp.loading} />}
      {orders !== null && visible.length === 0 && <EmptyState label={m.workorders.empty} />}

      {/* Tableau kanban. Six colonnes côte à côte demandent ~1100 px : sous `md`
          on les empile en sections pleine largeur (aucune colonne masquée), et
          le défilement horizontal ne reprend qu'à partir de `md`. */}
      {visible.length > 0 && (
        <div className="md:overflow-x-auto md:pb-2">
          <div className="flex flex-col gap-4 md:min-w-[1100px] md:flex-row">
            {COLUMNS.map((col) => {
              const items = visible.filter((w) => w.status === col.key);
              return (
                <div key={col.key} className="flex min-w-0 flex-col gap-2 md:w-[220px] md:shrink-0">
                  <div className="flex items-center gap-2 px-1">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: col.dot }} />
                    <span className="min-w-0 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-rdia-200">{m.workorders[col.labelKey]}</span>
                    <span className="ms-auto shrink-0 font-mono text-xs text-gray-400 dark:text-rdia-400 md:text-[10px]">{items.length}</span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {items.map((w) => {
                      const p = PRIORITY[w.priority];
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setSelId(w.id)}
                          className="carte flex flex-col gap-2 p-3 text-start transition-colors hover:border-or-500/50"
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="min-w-0 truncate font-mono text-xs text-gray-400 dark:text-rdia-400 md:text-[10px]">{w.id}</span>
                            <Pill tone={p.tone} label={m.workorders[p.key]} />
                          </div>
                          {/* 14 px sur mobile : en dessous, un objet de bon devient pénible à lire. */}
                          <div className="break-words text-sm font-semibold leading-snug text-gray-800 dark:text-rdia-50 md:text-xs">{w.subject}</div>
                          <div className="flex w-full items-center justify-between gap-2 text-xs text-gray-500 dark:text-rdia-300 md:text-[10px]">
                            <span className="min-w-0 break-words">{w.unit}</span>
                            <span className="shrink-0 font-mono">{w.sla}</span>
                          </div>
                          <div className="w-full truncate text-xs text-gray-400 dark:text-rdia-400 md:text-[10px]">{w.assignee || "—"}</div>
                        </button>
                      );
                    })}
                    {items.length === 0 && <div className="rounded-lg border border-dashed border-gray-200 py-4 text-center text-xs text-gray-300 dark:border-rdia-700 dark:text-rdia-400 md:text-[10px]">—</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <CreateOrderModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false);
          showToast(m.workorders.created);
          void load();
        }}
      />
      {sel && (
        <OrderModal
          order={sel}
          canUpdate={canUpdate}
          onClose={() => setSelId(null)}
          onChanged={() => {
            showToast(m.workorders.updated);
            void load();
          }}
        />
      )}
    </section>
  );
}

/** Ouverture d'un bon : le serveur le crée à l'état « demandé ». */
function CreateOrderModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const m = useModules();
  const t = useDict();
  const units = useArgos((s) => s.units);
  const incidents = useArgos((s) => s.incidents);
  const showToast = useArgos((s) => s.showToast);
  const [subject, setSubject] = useState("");
  const [unit, setUnit] = useState("");
  const [priority, setPriority] = useState<OrderPriority>("medium");
  const [sla, setSla] = useState("");
  const [assignee, setAssignee] = useState("");
  const [incidentId, setIncidentId] = useState("");
  const [busy, setBusy] = useState(false);
  const actifs = incidents.filter((i) => i.st !== "closed" && !i.archived);
  const ok = !!(subject.trim() && unit.trim() && sla.trim());

  const submit = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      const res = await api.createOrder({
        subject: subject.trim(),
        unit: unit.trim(),
        priority,
        sla: sla.trim(),
        ...(assignee.trim() ? { assignee: assignee.trim() } : {}),
        ...(incidentId ? { incidentId } : {}),
      });
      if (res.error) {
        showToast(m.workorders.refused);
        return;
      }
      setSubject("");
      setUnit("");
      setPriority("medium");
      setSla("");
      setAssignee("");
      setIncidentId("");
      onCreated();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title={m.workorders.new_order} onClose={onClose} size="sm">
      <div className="flex flex-col gap-3">
        <div>
          <label className={labelCls}>{m.workorders.col_subject}</label>
          <input className={inputCls} value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} autoFocus />
        </div>
        <div>
          <label className={labelCls}>{m.common.unit}</label>
          <input className={inputCls} list="bt-unites" value={unit} placeholder={m.workorders.unit_ph} onChange={(e) => setUnit(e.target.value)} />
          <datalist id="bt-unites">
            {units.map((u) => (
              <option key={u.id} value={u.nom} />
            ))}
          </datalist>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{m.common.priority}</label>
            <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as OrderPriority)}>
              {ORDER_PRIORITIES.map((p) => (
                <option key={p} value={p}>{m.workorders[PRIORITY[p].key]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>{m.workorders.col_sla}</label>
            <input className={inputCls} value={sla} placeholder={m.workorders.sla_ph} onChange={(e) => setSla(e.target.value)} />
          </div>
        </div>
        <div>
          <label className={labelCls}>{m.workorders.col_assignee}</label>
          <input className={inputCls} value={assignee} placeholder={m.workorders.assignee_ph} onChange={(e) => setAssignee(e.target.value)} />
        </div>
        {actifs.length > 0 && (
          <div>
            <label className={labelCls}>{t.post_incident}</label>
            <select className={inputCls} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              <option value="">—</option>
              {actifs.map((i) => (
                <option key={i.id} value={i.id}>{i.id} — {i.titre}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button className="btn-secondaire text-sm" onClick={onClose}>{t.cancel}</button>
          <button className="btn-primaire text-sm disabled:opacity-40" disabled={!ok || busy} onClick={() => void submit()}>{m.workorders.create}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Détail d'un bon et gestes du cycle de vie — chacun validé par le serveur. */
function OrderModal({
  order,
  canUpdate,
  onClose,
  onChanged,
}: {
  order: OrderSnapshot;
  canUpdate: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const m = useModules();
  const t = useDict();
  const showToast = useArgos((s) => s.showToast);
  const [assignee, setAssignee] = useState(order.assignee);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const closed = isOrderClosed(order.status);
  const p = PRIORITY[order.priority];

  /** Exécute un geste ; un refus du serveur est dit, jamais masqué. */
  const act = async (fn: () => Promise<{ error?: unknown }>) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fn();
      if (res.error) {
        showToast(m.workorders.refused);
        return;
      }
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = (s: OrderStatus) => m.workorders[STATUS_KEY[s]];

  return (
    <Modal open title={`${order.id} — ${order.subject}`} onClose={onClose} size="sm">
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
          <Champ label={m.common.status} value={statusLabel(order.status)} />
          <div className="min-w-0">
            <dt className="text-[11px] uppercase tracking-wider text-gray-400 dark:text-rdia-400">{m.common.priority}</dt>
            <dd><Pill tone={p.tone} label={m.workorders[p.key]} /></dd>
          </div>
          <Champ label={m.common.unit} value={order.unit} />
          <Champ label={m.workorders.col_sla} value={order.sla} mono />
          <Champ label={m.workorders.col_assignee} value={order.assignee || "—"} />
          <Champ label={m.workorders.col_created} value={order.created} mono />
          {order.incidentId && <Champ label={t.post_incident} value={order.incidentId} mono />}
          {order.cancelReason && <Champ label={m.workorders.cancel_reason} value={order.cancelReason} />}
        </dl>

        {closed && <p className="text-xs text-gray-400 dark:text-rdia-400">{m.workorders.closed}</p>}

        {canUpdate && !closed && (
          <>
            <div className="flex flex-col gap-2 border-t border-gray-100 pt-3 dark:border-rdia-700/60">
              <label className={labelCls}>{m.workorders.col_assignee}</label>
              <div className="flex gap-2">
                <input className={inputCls} value={assignee} placeholder={m.workorders.assignee_ph} onChange={(e) => setAssignee(e.target.value)} />
                <button
                  className="btn-secondaire shrink-0 text-xs disabled:opacity-40"
                  disabled={busy || !assignee.trim() || assignee.trim() === order.assignee}
                  onClick={() => void act(() => api.assignOrder(order.id, assignee.trim()))}
                >
                  {m.workorders.assign}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {nextOrderSteps(order.status).map((next) => {
                const blocked = stepNeedsAssignee(order, next);
                return (
                  <button
                    key={next}
                    className="btn-primaire text-xs disabled:opacity-40"
                    disabled={busy || blocked}
                    title={blocked ? m.workorders.assign_first : undefined}
                    onClick={() => void act(() => api.changeOrderStatus(order.id, next))}
                  >
                    {m.workorders.move_to} « {statusLabel(next)} »
                  </button>
                );
              })}
              {nextOrderSteps(order.status).some((n) => stepNeedsAssignee(order, n)) && (
                <span className="text-[11px] text-gray-400 dark:text-rdia-400">{m.workorders.assign_first}</span>
              )}
            </div>

            {canCancelOrder(order.status) && (
              <div className="flex flex-col gap-2 border-t border-gray-100 pt-3 dark:border-rdia-700/60">
                <label className={labelCls}>{m.workorders.cancel_reason}</label>
                <div className="flex gap-2">
                  <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} />
                  <button
                    className="btn-secondaire shrink-0 text-xs hover:border-danger-500 hover:text-danger-500 disabled:opacity-40"
                    disabled={busy || !reason.trim()}
                    onClick={() => void act(() => api.cancelOrder(order.id, reason.trim()))}
                  >
                    {m.workorders.cancel_order}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

/** Couple libellé/valeur de la fiche. */
function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wider text-gray-400 dark:text-rdia-400">{label}</dt>
      <dd className={`break-words text-gray-700 dark:text-rdia-100 ${mono ? "font-mono tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}
