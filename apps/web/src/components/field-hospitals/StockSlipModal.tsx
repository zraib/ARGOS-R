"use client";

// ============================================================================
// IRIS — établir un bon de stock, dans la fenêtre commune (ADR 0056)
//
// Ce qui s'est passé, sur quels articles, d'où ou vers où. L'aperçu dit ce
// qu'il restera de chacun. L'arrivée d'une demande ouvre la même fenêtre, sur
// son seul article, la quantité et la provenance déjà remplies.
// ============================================================================

import { useId, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, Stepper } from "@/components/console";
import { useQuantity, useStockGesture, type StockDesk } from "@/components/field-hospitals/useFieldStock";
import { api } from "@/lib/api";
import type { DispatchNeed } from "@/lib/data/dispatch";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SLIP_KINDS, STOCK_MAX, afterSlip, knownPlaces, slipItems, slipRows, type FieldStock, type SlipDraft, type SlipKind, type StockItem } from "@/lib/stock";
import { useArgos, useModules } from "@/lib/store";

/** Au-delà, une recherche aide à trouver l'article. */
const MANY = 8;

export interface SlipStart {
  /** L'article d'où vient le geste : il passe en tête. */
  item?: StockItem;
  /** La demande dont on note l'arrivée. */
  arrival?: { need: DispatchNeed; qty: number };
}

export function StockSlipModal({ desk, stock, name, parent, start, onClose }: { desk: StockDesk; stock: FieldStock; name: string; /** L'hôpital de rattachement. */ parent: string; start: SlipStart; onClose: () => void }) {
  const s = useModules().stock;
  const t = s.slip;
  const uid = useId();
  const { n } = useFormat();
  const quantity = useQuantity();
  const receive = useArgos((x) => x.receiveRequest);
  const { busy, error, setError, play } = useStockGesture(desk);
  const { item: first, arrival } = start;
  // Replié, l'hôpital ne reçoit ni ne consomme plus.
  const kinds = SLIP_KINDS.filter((k) => stock.open || k === "sent" || k === "count");
  const [kind, setKind] = useState<SlipKind>(arrival ? "in" : first?.level === "out" ? "in" : kinds[0]);
  const [draft, setDraft] = useState<SlipDraft>(() => (arrival && first ? { [first.id]: arrival.qty } : {}));
  const [place, setPlace] = useState(arrival ? (arrival.need.hospital?.name ?? "") : "");
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");

  const items = arrival && first ? stock.items.filter((i) => i.id === first.id) : slipItems(kind, stock.items);
  const ordered = first ? [...items].sort((a, b) => Number(b.id === first.id) - Number(a.id === first.id)) : items;
  const shown = ordered.filter((i) => i.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const rows = slipRows(kind, items, draft);
  const places = kind === "in" || kind === "sent";
  const known = places ? knownPlaces(stock.slips, kind, parent) : [];

  const choose = (next: SlipKind) => {
    setKind(next);
    setDraft({});
    setPlace("");
    setError(null);
  };
  const set = (id: string, qty: number) => {
    setDraft((d) => ({ ...d, [id]: qty }));
    setError(null);
  };
  const submit = async () => {
    const body = {
      kind,
      rows: rows.map((r) => ({ itemId: r.item.id, qty: r.qty })),
      ...(places ? { place: place.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(arrival ? { needId: arrival.need.id } : {}),
    };
    if (!(await play(() => api.recordStockSlip(stock.fieldId, body), t.done))) return;
    // Le matériel est entré : le convoi qui l'apportait est donc arrivé (ADR 0094).
    if (arrival?.need.canReceive) void receive(arrival.need.id);
    onClose();
  };

  const outcome = (i: StockItem) => {
    const qty = draft[i.id];
    if (qty === undefined || (qty === 0 && kind !== "count")) return tpl(t.now, { n: quantity(i.unit, i.qty) });
    const after = afterSlip(kind, i, qty);
    if (kind === "count") return tpl(t.after_count, { n: n(after - i.qty, { signDisplay: "exceptZero" }) });
    return tpl(kind === "in" ? t.after_in : t.after, { n: quantity(i.unit, after) });
  };

  const steps = arrival ? 0 : 1;
  return (
    <ComposerModal
      title={arrival ? t.title_in : t.title}
      eyebrow={tpl(t.eyebrow, { name })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={t.submit}
      busy={busy}
      error={error ?? (rows.length > STOCK_MAX.rows ? tpl(t.too_many, { n: n(STOCK_MAX.rows) }) : null)}
      blocked={rows.length > STOCK_MAX.rows}
      checks={[
        { key: "items", label: t.check_items, ok: rows.length > 0 },
        ...(places ? [{ key: "place", label: t.check_place, ok: place.trim() !== "" }] : []),
      ]}
      preview={
        <ComposerSummary
          code={arrival?.need.id}
          title={places ? tpl(s.log[kind], { place: place.trim() || "…" }) : s.log[kind]}
          facts={rows.slice(0, 8).map((r) => ({ label: r.item.name, value: quantity(r.item.unit, kind === "count" ? r.after : r.qty) }))}
        />
      }
    >
      {!arrival && (
        <ComposerStep index={1} title={t.step_kind} done>
          <ChoiceTiles<SlipKind> label={t.step_kind} hideLabel compact columns="grid-cols-1 sm:grid-cols-2" value={kind} onChange={choose} tiles={kinds.map((k) => ({ value: k, title: t.kinds[k].t, sub: t.kinds[k].s }))} />
        </ComposerStep>
      )}
      <ComposerStep index={steps + 1} title={t.step_items} hint={arrival ? undefined : kind === "count" ? t.step_items_hint_count : t.step_items_hint} done={rows.length > 0}>
        {items.length > MANY && (
          <input type="search" dir="auto" className={COMPOSE_INPUT} aria-label={t.search} placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} />
        )}
        {shown.length === 0 ? (
          <p className="text-[13px] text-fg-3">{items.length === 0 ? t.nothing : t.no_match}</p>
        ) : (
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
            {shown.map((i) => (
              <div key={i.id} className="flex min-w-0 flex-col gap-1">
                <Stepper label={i.name} value={draft[i.id] ?? (kind === "count" ? i.qty : 0)} max={kind === "used" || kind === "sent" ? i.qty : STOCK_MAX.qty} onChange={(v) => set(i.id, v)} />
                <p className="text-xs tabular-nums text-fg-3">{outcome(i)}</p>
              </div>
            ))}
          </div>
        )}
      </ComposerStep>
      <ComposerStep index={steps + 2} last title={kind === "in" ? t.step_place_in : kind === "sent" ? t.step_place_sent : t.step_note} done={places ? place.trim() !== "" : note.trim() !== ""}>
        {places && (
          <div className="flex flex-col gap-2">
            <div>
              <label htmlFor={`${uid}-place`} className={COMPOSE_LABEL}>{kind === "in" ? t.place_in : t.place_sent}</label>
              <input id={`${uid}-place`} dir="auto" className={COMPOSE_INPUT} maxLength={STOCK_MAX.place} placeholder={t.place_ph} value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="off" />
            </div>
            {known.length > 0 && (
              <div role="group" aria-label={t.known} className="flex flex-wrap gap-1.5">
                {known.map((k) => (
                  <button key={k} type="button" aria-pressed={place === k} onClick={() => setPlace(k)} className={`rounded-md border px-2 py-1 text-xs transition-colors max-lg:min-h-[44px] ${place === k ? "border-sec bg-sec/10 text-sec" : "border-line text-fg-2 hover:border-line-strong hover:text-fg"}`}>
                    <bdi>{k}</bdi>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div>
          <label htmlFor={`${uid}-note`} className={COMPOSE_LABEL}>{t.note}</label>
          <textarea id={`${uid}-note`} dir="auto" rows={2} className={`${COMPOSE_INPUT} resize-y`} maxLength={STOCK_MAX.note} placeholder={t.note_ph} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
