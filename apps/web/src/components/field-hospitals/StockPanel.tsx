"use client";

// ============================================================================
// IRIS — le stock d'un hôpital de campagne (réponse 67, ADR 0056)
//
// Ce qui manque passe en tête. Son responsable note ce qui sert, ce qui arrive
// et ce qui part, demande à son hôpital de rattachement ce qui manque, puis
// note l'arrivée ; les autres comptes lisent la même liste, sans les gestes.
// ============================================================================

import { useMemo, useState } from "react";
import { FilterChips, SIGNAL_FILL, SIGNAL_TEXT, TickMeter, type ChipOption } from "@/components/console";
import { DropStockItemModal, StockItemModal } from "@/components/field-hospitals/StockItemModals";
import { StockSlipModal, type SlipStart } from "@/components/field-hospitals/StockSlipModal";
import { useQuantity, type StockDesk } from "@/components/field-hospitals/useFieldStock";
import { usePoste } from "@/components/poste/PosteContext";
import { RequestModal } from "@/components/poste/RequestModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import type { DispatchNeed } from "@/lib/data/dispatch";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useServiceText } from "@/components/demandes/NeedService";
import { LEVEL_SIGNAL, STOCK_FAMILIES, askedFor, fill, toReceive, type StockFamily, type StockItem, type StockLevel, type StockSlip } from "@/lib/stock";
import { useArgos, useModules } from "@/lib/store";

const LEVEL_TONE: Record<StockLevel, Tone> = { out: "red", low: "amber", ok: "green" };
const NONE: readonly DispatchNeed[] = [];

type Dialog = { is: "slip"; start: SlipStart } | { is: "item"; item?: StockItem } | { is: "drop"; item: StockItem } | { is: "ask"; item: StockItem };

export function StockPanel({ desk, name, parent, served }: { desk: StockDesk; name: string; /** L'hôpital de rattachement ; vide pour un autonome. */ parent: string; /** L'opération servie. */ served: readonly string[] }) {
  const s = useModules().stock;
  const { n } = useFormat();
  const quantity = useQuantity();
  const { stock } = desk;
  // Seul le responsable demande au nom de son hôpital ; ses demandes disent ce qui est en route.
  const asks = usePoste()?.entityId === stock?.fieldId;
  const requests = useArgos((st) => st.myRequests)?.requests ?? NONE;
  const [family, setFamily] = useState<StockFamily | "all">("all");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);

  const items = useMemo(() => stock?.items ?? [], [stock]);
  const service = useServiceText();
  const due = useMemo(() => (stock && asks ? toReceive(stock, requests) : []), [stock, asks, requests]);
  if (desk.failed) return <EmptyState carte label={s.load_error} />;
  if (!stock) return <div className="carte h-64 animate-pulse" aria-hidden />;

  const short = items.filter((i) => i.level !== "ok").length;
  const families: ChipOption<StockFamily | "all">[] = [
    { value: "all", label: s.all, count: items.length },
    ...STOCK_FAMILIES.map((f) => ({ value: f, label: s.families[f], count: items.filter((i) => i.family === f).length })).filter((o) => o.count > 0),
  ];
  const here = items.filter((i) => family === "all" || i.family === family);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          {items.length > 0 && <p className={`text-sm font-medium ${short > 0 ? "text-amber-800 dark:text-amber-400" : "text-fg"}`}>{short === 0 ? s.short.none : short === 1 ? s.short.one : tpl(s.short.many, { n: n(short) })}</p>}
          {(!stock.canKeep || !stock.open) && <p className="mt-0.5 text-xs text-fg-3">{stock.canKeep ? s.closed : s.read_only}</p>}
        </div>
        {stock.canKeep && (
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            {stock.open && (
              <button type="button" className="btn-secondaire cible-tactile text-sm max-sm:flex-1 max-sm:justify-center" onClick={() => setDialog({ is: "item" })}>
                <Icon path={UI_ICONS.plus} size={14} />
                {s.add}
              </button>
            )}
            {items.length > 0 && (
              <button type="button" className="btn-primaire cible-tactile text-sm max-sm:flex-1 max-sm:justify-center" onClick={() => setDialog({ is: "slip", start: {} })}>
                <Icon path={UI_ICONS.edit} size={14} />
                {s.note}
              </button>
            )}
          </div>
        )}
      </div>

      {due.length > 0 && (
        <section className="carte overflow-hidden" aria-labelledby="stock-recevoir">
          <header className="border-b border-line px-4 py-3">
            <h3 id="stock-recevoir" className="text-[13px] font-semibold text-fg">{s.receive.title}</h3>
            <p className="mt-0.5 text-xs text-fg-3">{s.receive.hint}</p>
          </header>
          <ul className="divide-y divide-line">
            {due.map(({ need, item, qty }) => (
              <li key={need.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-[13px] font-medium text-fg"><bdi>{item.name}</bdi></p>
                  <p className="mt-0.5 text-xs text-fg-3">{tpl(s.receive.asked, { id: need.id, n: quantity(item.unit, qty) })}</p>
                  {(need.settleNote || need.served) && <p className="mt-0.5 text-xs text-fg-2"><bdi>{need.settleNote || service(need)}</bdi></p>}
                </div>
                <button type="button" className="btn-primaire cible-tactile shrink-0 text-sm" onClick={() => setDialog({ is: "slip", start: { item, arrival: { need, qty } } })}>
                  <Icon path={UI_ICONS.check} size={14} />
                  {s.receive.act}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {items.length === 0 ? (
        <EmptyState carte label={stock.canKeep && stock.open ? s.empty_keep : s.empty} />
      ) : (
        <div className="grid items-start gap-4 min-[1800px]:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-3">
            {families.length > 2 && <FilterChips options={families} value={families.some((f) => f.value === family) ? family : "all"} onChange={setFamily} label={s.filter} format={n} />}
            <ul className="carte divide-y divide-line overflow-hidden" aria-label={s.list}>
              {(here.length > 0 ? here : items).map((i) => (
                <Row
                  key={i.id}
                  item={i}
                  asked={asks ? askedFor(i, requests) : undefined}
                  onNote={stock.canKeep && (stock.open || i.qty > 0) ? () => setDialog({ is: "slip", start: { item: i } }) : undefined}
                  onAsk={asks && stock.open && i.level !== "ok" && !due.some((d) => d.item.id === i.id) ? () => setDialog({ is: "ask", item: i }) : undefined}
                  onEdit={stock.canKeep && stock.open ? () => setDialog({ is: "item", item: i }) : undefined}
                  onDrop={stock.canKeep && i.qty === 0 ? () => setDialog({ is: "drop", item: i }) : undefined}
                />
              ))}
            </ul>
          </div>
          <Slips slips={stock.slips} />
        </div>
      )}

      {dialog?.is === "slip" && <StockSlipModal desk={desk} stock={stock} name={name} parent={parent} start={dialog.start} onClose={close} />}
      {dialog?.is === "item" && <StockItemModal desk={desk} stock={stock} name={name} item={dialog.item} onClose={close} />}
      {dialog?.is === "drop" && <DropStockItemModal desk={desk} stock={stock} name={name} item={dialog.item} onClose={close} />}
      {dialog?.is === "ask" && <RequestModal kind="field_hospital" name={name} served={served} supply={dialog.item} onClose={close} onSent={() => undefined} />}
    </>
  );
}

function Row({ item: i, asked, onNote, onAsk, onEdit, onDrop }: { item: StockItem; asked?: DispatchNeed; onNote?: () => void; onAsk?: () => void; onEdit?: () => void; onDrop?: () => void }) {
  const s = useModules().stock;
  const quantity = useQuantity();
  const signal = LEVEL_SIGNAL[i.level];
  const named = (text: string) => tpl(text, { name: i.name });
  return (
    <li className="relative flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
      {i.level !== "ok" && <span aria-hidden className={`absolute inset-y-0 start-0 w-[3px] ${SIGNAL_FILL[signal]}`} />}
      <div className="min-w-0 flex-1 basis-52">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span dir="auto" className="text-[13px] font-semibold text-fg">{i.name}</span>
          {i.level !== "ok" && <Pill tone={LEVEL_TONE[i.level]} label={s.levels[i.level]} size="sm" />}
          {asked && <Pill tone="blue" label={tpl(s.asked, { n: quantity(i.unit, asked.supply!.qty) })} size="sm" />}
        </p>
        <p className="mt-0.5 text-xs text-fg-3">
          {s.families[i.family]} · {i.low > 0 ? tpl(s.threshold, { n: quantity(i.unit, i.low) }) : s.no_threshold}
          {i.usedDay > 0 && <> · {tpl(s.used_day, { n: quantity(i.unit, i.usedDay) })}</>}
        </p>
      </div>
      <div className="flex w-40 shrink-0 flex-col gap-1.5 max-sm:w-full">
        <p className={`text-sm font-semibold tabular-nums ${i.level === "ok" ? "text-fg" : SIGNAL_TEXT[signal]}`}>{quantity(i.unit, i.qty)}</p>
        {i.low > 0 && <TickMeter value={fill(i)} signal={signal} label={named("{name}")} display={quantity(i.unit, i.qty)} showValue={false} size="sm" />}
      </div>
      {(onNote || onAsk || onEdit || onDrop) && (
        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:min-w-[13.5rem] max-sm:w-full max-sm:justify-start">
          {onAsk && !asked && (
            <button type="button" className="btn-primaire cible-tactile px-3 py-1.5 text-xs" aria-label={named(s.ask_for)} onClick={onAsk}>{s.ask}</button>
          )}
          {onNote && (
            <button type="button" className="btn-secondaire cible-tactile px-3 py-1.5 text-xs" aria-label={named(s.note_for)} onClick={onNote}>{s.note_one}</button>
          )}
          {onEdit && (
            <button type="button" className="btn-discret cible-tactile px-2 py-1.5" aria-label={named(s.edit)} title={named(s.edit)} onClick={onEdit}>
              <Icon path={UI_ICONS.edit} size={14} />
            </button>
          )}
          {onDrop && (
            <button type="button" className="btn-discret cible-tactile px-2 py-1.5 text-red-700 dark:text-danger-400" aria-label={named(s.remove)} title={named(s.remove)} onClick={onDrop}>
              <Icon path={UI_ICONS.trash} size={14} />
            </button>
          )}
        </div>
      )}
    </li>
  );
}

const FIRST = 6;
const LINES = 4;

/** Les derniers bons : ce qui a bougé, par qui, quand. */
function Slips({ slips }: { slips: readonly StockSlip[] }) {
  const s = useModules().stock;
  const { n } = useFormat();
  const [all, setAll] = useState(false);
  const shown = all ? slips : slips.slice(0, FIRST);
  return (
    <section className="carte min-w-0 overflow-hidden" aria-labelledby="stock-bons">
      <h3 id="stock-bons" className="border-b border-line px-4 py-3 text-[13px] font-semibold text-fg">{s.log.title}</h3>
      {slips.length === 0 && <p className="px-4 py-4 text-[13px] text-fg-3">{s.log.none}</p>}
      <ol className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-1">
        {shown.map((x) => (
          <Slip key={x.id} slip={x} />
        ))}
      </ol>
      {shown.length < slips.length && (
        <button type="button" className="btn-discret cible-tactile w-full justify-center border-t border-line text-xs" onClick={() => setAll(true)}>{tpl(s.log.more, { n: n(slips.length - shown.length) })}</button>
      )}
    </section>
  );
}

function Slip({ slip: x }: { slip: StockSlip }) {
  const s = useModules().stock;
  const { n, dayTime } = useFormat();
  const quantity = useQuantity();
  const [open, setOpen] = useState(false);
  const rows = open ? x.rows : x.rows.slice(0, LINES);
  return (
    <li className="bg-surface px-4 py-3">
      <p className="flex items-baseline gap-2">
        <span dir="auto" className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{tpl(s.log[x.kind], { place: x.place })}</span>
        <span dir="ltr" className="font-mono text-[11px] text-fg-3">{x.id}</span>
      </p>
      <p className="mt-0.5 text-xs text-fg-3">{tpl(s.log.by, { name: x.byName, when: dayTime(x.at) })}</p>
      <ul className="mt-2 flex flex-col gap-1">
        {rows.map((r) => (
          <li key={r.itemId} className="flex items-baseline justify-between gap-3 text-xs text-fg-2">
            <bdi className="min-w-0 truncate">{r.name}</bdi>
            <span className="shrink-0 tabular-nums">{x.kind === "count" ? quantity(r.unit, r.after) : <bdi dir="ltr" className="font-mono">{n(r.delta, { signDisplay: "exceptZero" })}</bdi>}</span>
          </li>
        ))}
      </ul>
      {rows.length < x.rows.length && (
        <button type="button" className="mt-1 text-xs font-medium text-sec underline-offset-2 hover:underline max-lg:min-h-[44px]" onClick={() => setOpen(true)}>{tpl(s.log.rest, { n: n(x.rows.length - rows.length) })}</button>
      )}
      {x.note && <p dir="auto" className="mt-1.5 text-xs text-fg-2 [text-align:match-parent]">{x.note}</p>}
    </li>
  );
}
