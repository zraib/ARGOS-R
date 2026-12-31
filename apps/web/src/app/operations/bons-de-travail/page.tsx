"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { StatTile } from "@/components/ui/StatTile";
import { Pill } from "@/components/ui/Pill";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchBox } from "@/components/ui/SearchBox";
import { Segmented } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { FLUX_ICONS, KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { hasPermission } from "@/lib/permissions";
import { useMyPermissions } from "@/lib/usePermissions";
import {
  type OrderSnapshot,
  type OrderStatus,
  type OrderSummary,
} from "@/lib/workorders";
import { CreateOrderModal } from "./_parts/CreateOrderModal";
import { OrderModal } from "./_parts/OrderModal";
import { PRIORITY, STATUS } from "./_parts/tones";

type View = "board" | "list";

const COLUMNS: Exclude<OrderStatus, "cancelled">[] = ["requested", "approved", "assigned", "inprogress", "done", "verified"];

/**
 * Bons de travail — lus et pilotés par l'API `/orders` (module orders) : la
 * liste, les tuiles (`/orders/summary`) et chaque geste (création, exécutant,
 * étape suivante, annulation) passent par le serveur, qui tient le cycle de vie.
 *
 * Deux vues des mêmes bons : le tableau par étape (les bons en cours), et la
 * liste, qui garde aussi les bons annulés pour qu'on puisse en relire le motif.
 */
export default function WorkOrdersPage() {
  const m = useModules();
  const c = m.conduite.orders;
  const showToast = useArgos((s) => s.showToast);
  const perms = useMyPermissions();
  const canCreate = hasPermission(perms, "workorders:create");
  const canUpdate = hasPermission(perms, "workorders:update");

  // `null` = pas encore chargé ; une liste vide = rien, ou rien de lisible pour ce rôle.
  const [orders, setOrders] = useState<OrderSnapshot[] | null>(null);
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  // Le serveur n'a pas répondu du tout : à dire, plutôt qu'un « aucun bon » trompeur.
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  const [view, setView] = useState<View>("board");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    const [list, sum] = await Promise.allSettled([api.getOrders(), api.getOrdersSummary()]);
    const rows = list.status === "fulfilled" ? list.value.data : undefined;
    setOrders(Array.isArray(rows) ? rows : []);
    setFailed(list.status === "rejected");
    setSummary(sum.status === "fulfilled" ? (sum.value.data ?? null) : null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sel = orders?.find((o) => o.id === selId) ?? null;
  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = orders ?? [];
    return q ? all.filter((o) => `${o.id} ${o.subject} ${o.unit} ${o.assignee}`.toLowerCase().includes(q)) : all;
  }, [orders, query]);
  const onBoard = useMemo(() => matched.filter((o) => o.status !== "cancelled"), [matched]);
  const shown = view === "board" ? onBoard : matched;
  const total = orders?.length ?? 0;
  const tile = (v: number | undefined) => (v === undefined ? "—" : v);
  const openLabel = (o: OrderSnapshot) => tpl(c.open_named, { id: o.id });

  /** Carte d'un bon : toute la carte ouvre sa fiche, et son texte entier (priorité, échéance) la nomme à voix haute. `status` l'ajoute là où la colonne ne le dit pas. */
  const card = (w: OrderSnapshot, status = false) => {
    const p = PRIORITY[w.priority];
    return (
      <button
        type="button"
        onClick={() => setSelId(w.id)}
        className="carte flex w-full flex-col gap-2 p-3 text-start transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-raised"
      >
        <span className="flex w-full items-center justify-between gap-2">
          <span className="min-w-0 truncate font-mono text-[11px] text-fg-3">{w.id}</span>
          <span className="flex shrink-0 items-center gap-1.5">
            {status && <Pill tone={STATUS[w.status].tone} label={m.workorders[STATUS[w.status].key]} />}
            <Pill tone={p.tone} label={m.workorders[p.key]} />
          </span>
        </span>
        <span dir="auto" className="block break-words text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{w.subject}</span>
        <span className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-fg-2">
          <span dir="auto" className="min-w-0 break-words">{w.unit}</span>
          {/* L'échéance est un texte saisi (« Aujourd'hui 14:00 ») : la police courante, dans son propre sens d'écriture. */}
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums text-fg-3">
            <Icon path={FLUX_ICONS.clock} size={11} />
            <span dir="auto">{w.sla}</span>
          </span>
        </span>
        <span dir="auto" className={`block w-full truncate text-xs [text-align:match-parent] ${w.assignee ? "text-fg-2" : "text-fg-3"}`}>{w.assignee || c.unassigned}</span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.workorders.kpi_open} value={tile(summary?.open)} icon={NAV_ICONS.plans} tint="gray" />
        <StatTile label={m.workorders.kpi_progress} value={tile(summary?.inProgress)} icon={KPI_ICONS.units} tint="blue" />
        <StatTile label={m.workorders.kpi_overdue} value={tile(summary?.overdue)} icon={FLUX_ICONS.clock} tint={summary && summary.overdue > 0 ? "danger" : "gray"} />
        <StatTile label={c.kpi_verified} value={tile(summary?.byStatus.verified)} icon={UI_ICONS.check} tint="green" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<View>
          label={c.views}
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: c.view_board },
            { value: "list", label: c.view_list, count: orders === null ? undefined : total },
          ]}
        />
        <div className="ms-auto flex w-full items-center gap-2 sm:w-auto">
          <SearchBox
            className="min-w-0 flex-1 sm:w-80 sm:flex-none xl:w-96"
            value={query}
            onChange={setQuery}
            onPick={(s) => setSelId(s.id)}
            suggestions={matched.slice(0, 6).map((o) => ({ id: o.id, label: o.subject, sub: `${o.id} · ${o.unit}` }))}
            placeholder={c.search_ph}
            emptyLabel={m.common.none}
          />
          {canCreate && (
            <button className="btn-primaire shrink-0 text-sm" onClick={() => setCreating(true)}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {c.open_order}
            </button>
          )}
        </div>
      </div>

      {orders === null && <EmptyState carte label={m.conduite.loading} />}
      {orders !== null && failed && (
        <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
          <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
          <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{m.conduite.load_failed}</p>
          <button className="btn-secondaire text-sm" onClick={() => void load()}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {m.conduite.retry}
          </button>
        </div>
      )}
      {orders !== null && !failed && shown.length === 0 && matched.length > 0 && (
        // Le tableau ne montre pas les bons annulés : s'il ne reste qu'eux, on
        // le dit et on mène à la liste, où ils sont.
        <EmptyState carte label={tpl(c.board_only_cancelled, { n: matched.length })}>
          <button className="btn-discret mx-auto mt-2 text-xs max-lg:min-h-[44px]" onClick={() => setView("list")}>
            {c.board_see_list}
          </button>
        </EmptyState>
      )}
      {orders !== null && !failed && matched.length === 0 && (
        // Aucun bon : à qui peut en créer, dire par où commencer.
        <EmptyState carte label={query.trim() ? m.conduite.no_match : canCreate ? tpl(c.empty_create, { action: c.open_order }) : m.workorders.empty}>
          {query.trim() && (
            <button className="btn-discret mx-auto mt-2 text-xs max-lg:min-h-[44px]" onClick={() => setQuery("")}>
              {m.conduite.clear_filters}
            </button>
          )}
        </EmptyState>
      )}

      {/* Tableau par étape. Six colonnes côte à côte demandent ~1080 px : sous
          `md` on les empile en sections pleine largeur (aucune colonne masquée),
          et le défilement horizontal ne reprend qu'à partir de `md`. */}
      {view === "board" && onBoard.length > 0 && (
        <div className="md:overflow-x-auto md:pb-1">
          <div className="flex flex-col gap-3 md:grid md:min-w-[1080px] md:grid-cols-6">
            {COLUMNS.map((status) => {
              const items = onBoard.filter((w) => w.status === status);
              const st = STATUS[status];
              return (
                <section key={status} aria-labelledby={`etape-${status}`} className="flex min-w-0 flex-col rounded-card border border-line bg-surface-2">
                  <header className="flex items-center gap-2 px-3 py-2.5">
                    <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${st.dot}`} />
                    <h2 id={`etape-${status}`} className="surtitre min-w-0 truncate text-fg-2">{m.workorders[st.key]}</h2>
                    <span className="ms-auto shrink-0 rounded-full bg-surface-3 px-1.5 font-mono text-[11px] tabular-nums text-fg-2">{items.length}</span>
                  </header>
                  {items.length > 0 ? (
                    <ul className="flex flex-col gap-2 px-2 pb-2">
                      {items.map((w) => (
                        <li key={w.id}>{card(w)}</li>
                      ))}
                    </ul>
                  ) : (
                    // Une étape vide ne prend sa place qu'au bureau : empilée sur
                    // téléphone, son en-tête à zéro suffit.
                    <p className="mx-2 mb-2 rounded-lg border border-dashed border-line-strong py-5 text-center text-xs text-fg-3 max-md:hidden">{c.col_empty}</p>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Liste : à partir de `md` un tableau, en dessous une carte par bon. */}
      {view === "list" && matched.length > 0 && (
        <>
          <div className="hidden md:block">
            <Table caption={c.caption} headers={[m.common.ref, m.workorders.col_subject, m.common.unit, m.common.priority, m.common.status, m.workorders.col_assignee, m.workorders.col_sla, m.workorders.col_created]}>
              {matched.map((o) => {
                const p = PRIORITY[o.priority];
                const st = STATUS[o.status];
                return (
                  <tr key={o.id} className={`${TR} cursor-pointer`} onClick={() => setSelId(o.id)}>
                    <td className={TD}>
                      <button type="button" className="rounded font-mono text-xs font-semibold text-accent hover:underline" aria-label={openLabel(o)}>
                        {o.id}
                      </button>
                    </td>
                    <td dir="auto" className={`${TD_STRONG} max-w-[340px] [text-align:match-parent]`}>{o.subject}</td>
                    <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{o.unit}</td>
                    <td className={TD}><Pill tone={p.tone} label={m.workorders[p.key]} /></td>
                    <td className={TD}><Pill tone={st.tone} label={m.workorders[st.key]} /></td>
                    <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{o.assignee || c.unassigned}</td>
                    <td dir="auto" className={`${TD_MUTED} tabular-nums [text-align:match-parent]`}>{o.sla}</td>
                    <td className={TD_MONO}>{o.created}</td>
                  </tr>
                );
              })}
            </Table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {matched.map((o) => (
              <li key={o.id}>{card(o, true)}</li>
            ))}
          </ul>
        </>
      )}

      {creating && (
        <CreateOrderModal
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            showToast(c.created);
            void load();
          }}
        />
      )}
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
    </div>
  );
}
