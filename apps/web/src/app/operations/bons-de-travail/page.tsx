"use client";

// ============================================================================
// IRIS — bons de travail (ADR 0066, 0095)
//
// La logistique y donne le travail et le contrôle ; le responsable d'une unité
// ou de son parc y lit le sien. Deux vues des mêmes bons : le tableau, rangé par
// qui doit agir, et la liste, qui garde aussi les bons annulés pour qu'on puisse
// en relire le motif. L'écran suit l'opération choisie dans le bandeau ; le bon
// ouvert est dans l'adresse (`?bon=`).
// ============================================================================

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useMemo, useState } from "react";
import { OrderComposer } from "@/components/bons/OrderComposer";
import { OrderCard, OrderDue, PriorityPill, StatusPill, useOrderDesk } from "@/components/bons/OrderParts";
import { OrderRecord } from "@/components/bons/OrderRecord";
import { STATUS_TONE } from "@/components/bons/tones";
import { useOrders } from "@/components/bons/useOrders";
import { ScopeEmpty } from "@/components/operations/ScopeEmpty";
import { useScope } from "@/components/operations/useFollowed";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { SearchBox } from "@/components/ui/SearchBox";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TD, TD_MUTED, TD_STRONG, TR } from "@/components/ui/Table";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { FLUX_ICONS, KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { hasPermission } from "@/lib/permissions";
import { useArgos, useModules } from "@/lib/store";
import { useMyPermissions } from "@/lib/usePermissions";
import { deadlineOf, isLate, isOrderClosed, ORDER_COLUMNS, waitsFor, type OrderDesk, type OrderStatus, type WorkOrder } from "@/lib/workorders";

type View = "board" | "list";

/** `useSearchParams` demande une frontière de chargement : la page l'enveloppe. */
export default function WorkOrdersPage() {
  return (
    <Suspense fallback={null}>
      <WorkOrders />
    </Suspense>
  );
}

function WorkOrders() {
  const m = useModules();
  const b = m.bons;
  const { n, when } = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const canCreate = hasPermission(useMyPermissions(), "workorders:create");
  const { desk, unitId } = useOrderDesk();
  const orders = useOrders();
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<View>("board");
  const [query, setQuery] = useState("");
  const path = usePathname();
  const asked = useSearchParams().get("bon");

  const open = useCallback(
    (id: string | null) => {
      const q = new URLSearchParams(window.location.search);
      if (id) q.set("bon", id);
      else q.delete("bon");
      const tail = q.toString();
      window.history.replaceState(null, "", tail ? `${path}?${tail}` : path);
    },
    [path],
  );
  const reread = orders.retry;
  const sel = orders.data?.find((o) => o.id === asked);
  const scope = useScope(sel?.incidentId);
  const data = useMemo(() => orders.data?.filter((o) => !scope || o.incidentId === scope), [orders.data, scope]);
  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((o) => !q || `${o.id} ${o.subject} ${o.unit} ${o.assignee}`.toLowerCase().includes(q));
  }, [data, query]);
  const onBoard = matched.filter((o) => o.status !== "cancelled");
  const failed = !data && orders.status === "error";
  const newLabel = desk === "unit" ? b.ask.title : b.give.title;
  const count = (test: (o: WorkOrder) => boolean) => (data ? n(data.filter(test).length) : "—");
  const late = data?.some((o) => isLate(o)) ?? false;

  // Un responsable sans unité n'a rien à lire ici : le dire vaut mieux qu'un tableau vide.
  if (desk === "unit" && !unitId) return <EmptyState carte label={b.no_unit} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={b.kpi.open} value={count((o) => !isOrderClosed(o.status))} icon={NAV_ICONS.plans} tint="gray" />
        <StatTile label={b.waits.logistics} value={count((o) => waitsFor(o.status) === "logistics")} icon={NAV_ICONS.dis} tint="amber" />
        <StatTile label={b.waits.unit} value={count((o) => waitsFor(o.status) === "unit")} icon={KPI_ICONS.units} tint="blue" />
        <StatTile label={b.kpi.late} value={count((o) => isLate(o))} icon={FLUX_ICONS.clock} tint={late ? "danger" : "gray"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<View>
          label={b.views}
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: b.view_board },
            { value: "list", label: b.view_list, count: data?.length },
          ]}
        />
        <div className="ms-auto flex w-full items-center gap-2 sm:w-auto">
          <SearchBox
            className="min-w-0 flex-1 sm:w-80 sm:flex-none xl:w-96"
            value={query}
            onChange={setQuery}
            onPick={(s) => open(s.id)}
            suggestions={matched.slice(0, 6).map((o) => ({ id: o.id, label: o.subject, sub: `${o.id} · ${o.unit}` }))}
            placeholder={b.search_ph}
            emptyLabel={m.common.none}
          />
          {canCreate && (
            <button className="btn-primaire shrink-0 text-sm" onClick={() => setCreating(true)}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {newLabel}
            </button>
          )}
        </div>
      </div>

      {!data && !failed && <EmptyState carte label={m.conduite.loading} />}
      {failed && (
        <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
          <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
          <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{m.conduite.load_failed}</p>
          <button className="btn-secondaire text-sm" onClick={reread}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {m.conduite.retry}
          </button>
        </div>
      )}
      {view === "board" && onBoard.length === 0 && matched.length > 0 && (
        // Le tableau ne montre pas les bons annulés : s'il ne reste qu'eux, on
        // le dit et on mène à la liste, où ils sont.
        <EmptyState carte label={tpl(b.board_only_cancelled, { n: matched.length })}>
          <button className="btn-discret mx-auto mt-2 text-xs max-lg:min-h-[44px]" onClick={() => setView("list")}>
            {b.board_see_list}
          </button>
        </EmptyState>
      )}
      {data && data.length === 0 && scope && <ScopeEmpty />}
      {data && matched.length === 0 && !(data.length === 0 && scope) && (
        // Aucun bon : à qui peut en créer, dire par où commencer.
        <EmptyState carte label={query.trim() ? m.conduite.no_match : canCreate ? tpl(b.empty_create, { action: newLabel }) : b.empty}>
          {query.trim() && (
            <button className="btn-discret mx-auto mt-2 text-xs max-lg:min-h-[44px]" onClick={() => setQuery("")}>
              {m.conduite.clear_filters}
            </button>
          )}
        </EmptyState>
      )}

      {view === "board" && onBoard.length > 0 && <Board orders={onBoard} desk={canCreate ? desk : null} onOpen={open} />}

      {/* Liste : à partir de `md` un tableau, en dessous une carte par bon. */}
      {view === "list" && matched.length > 0 && (
        <>
          <div className="hidden md:block">
            <Table caption={b.caption} headers={[m.common.ref, b.col.subject, b.col.unit, m.common.priority, m.common.status, b.col.assignee, b.col.due, b.col.created]}>
              {matched.map((o) => (
                <tr key={o.id} className={`${TR} cursor-pointer`} onClick={() => open(o.id)}>
                  <td className={TD}>
                    <button type="button" className="rounded font-mono text-xs font-semibold text-accent hover:underline" aria-label={tpl(b.open_named, { id: o.id })}>
                      {o.id}
                    </button>
                  </td>
                  <td dir="auto" className={`${TD_STRONG} max-w-[340px] [text-align:match-parent]`}>{o.subject}</td>
                  <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{o.unit}</td>
                  <td className={TD}><PriorityPill order={o} /></td>
                  <td className={TD}><StatusPill order={o} /></td>
                  <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{o.assignee || b.unassigned}</td>
                  <td className={TD_MUTED}><OrderDue order={o} /></td>
                  <td className={`${TD_MUTED} tabular-nums`}>{deadlineOf(o.created) === null ? o.created : when(o.created)}</td>
                </tr>
              ))}
            </Table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {matched.map((o) => (
              <li key={o.id}><OrderCard order={o} status onOpen={() => open(o.id)} /></li>
            ))}
          </ul>
        </>
      )}

      {creating && (
        <OrderComposer
          forIncident={scope ?? undefined}
          onClose={() => setCreating(false)}
          onSaved={(said) => {
            setCreating(false);
            showToast(said);
            reread();
          }}
        />
      )}
      {sel && <OrderRecord order={sel} onClose={() => open(null)} onChanged={reread} />}
    </div>
  );
}

/**
 * Le tableau, une colonne par geste attendu. Celle qui attend ce compte le dit.
 * Cinq colonnes côte à côte demandent un écran de bureau ; en dessous elles
 * s'empilent, sans rien masquer.
 */
function Board({ orders, desk, onOpen }: { orders: readonly WorkOrder[]; /** `null` : ce compte lit, sans agir. */ desk: OrderDesk | null; onOpen: (id: string) => void }) {
  const b = useModules().bons;
  const { n } = useFormat();
  return (
    <div className="grid items-start gap-3 md:grid-cols-2 lg:grid-cols-5">
      {ORDER_COLUMNS.map(({ key, statuses, waits }) => {
        const items = orders.filter((w) => (statuses as readonly OrderStatus[]).includes(w.status));
        const mine = waits !== null && waits === desk && items.length > 0;
        return (
          <section key={key} aria-labelledby={`etape-${key}`} className={`flex min-w-0 flex-col rounded-card border bg-surface-2 ${mine ? "border-accent/50" : "border-line"}`}>
            <header className="px-3 py-2.5">
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${STATUS_TONE[statuses[0]].dot}`} />
                <h2 id={`etape-${key}`} className="surtitre min-w-0 truncate text-fg-2">{b.columns[key]}</h2>
                <span className="ms-auto shrink-0 rounded-full bg-surface-3 px-1.5 font-mono text-[11px] tabular-nums text-fg-2">{n(items.length)}</span>
              </span>
              <p className={`mt-0.5 ps-4 text-xs ${mine ? "font-semibold text-accent" : "text-fg-3"}`}>{b.waits[mine ? "you" : (waits ?? "none")]}</p>
            </header>
            {items.length > 0 ? (
              <ul className="flex flex-col gap-2 px-2 pb-2">
                {items.map((w) => (
                  <li key={w.id}><OrderCard order={w} unit={desk !== "unit"} onOpen={() => onOpen(w.id)} /></li>
                ))}
              </ul>
            ) : (
              // Une étape vide ne prend sa place qu'au bureau : empilée sur
              // téléphone, son en-tête à zéro suffit.
              <p className="mx-2 mb-2 rounded-lg border border-dashed border-line-strong py-5 text-center text-xs text-fg-3 max-lg:hidden">{b.col_empty}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
