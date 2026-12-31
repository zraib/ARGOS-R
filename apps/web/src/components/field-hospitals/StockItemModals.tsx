"use client";

// ============================================================================
// IRIS — ajouter, modifier ou retirer un article de stock (ADR 0056)
//
// La quantité ne se saisit qu'à l'ajout : ensuite, elle bouge par un bon.
// ============================================================================

import { useId, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, Stepper } from "@/components/console";
import { useQuantity, useStockGesture, type StockDesk } from "@/components/field-hospitals/useFieldStock";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { STOCK_FAMILIES, STOCK_MAX, STOCK_UNITS, type FieldStock, type StockFamily, type StockItem, type StockUnit } from "@/lib/stock";
import { useModules } from "@/lib/store";

/** `item` absent : un article de plus. */
export function StockItemModal({ desk, stock, name: site, item, onClose }: { desk: StockDesk; stock: FieldStock; name: string; item?: StockItem; onClose: () => void }) {
  const s = useModules().stock;
  const t = s.item;
  const uid = useId();
  const quantity = useQuantity();
  const { busy, error, setError, play } = useStockGesture(desk);
  const [name, setName] = useState(item?.name ?? "");
  const [family, setFamily] = useState<StockFamily | "">(item?.family ?? "");
  const [unit, setUnit] = useState<StockUnit | "">(item?.unit ?? "");
  const [qty, setQty] = useState(item?.qty ?? 0);
  const [low, setLow] = useState(item?.low ?? 0);
  const said = name.trim().replace(/\s+/g, " ");
  const taken = stock.items.some((i) => i.id !== item?.id && i.name.localeCompare(said, "fr", { sensitivity: "base" }) === 0);
  const same = !!item && said === item.name && family === item.family && unit === item.unit && low === item.low;

  const submit = async () => {
    if (!family || !unit) return;
    const body = { name: said, family, unit, low };
    const done = item ? await play(() => api.editStockItem(stock.fieldId, item.id, body), t.saved) : await play(() => api.addStockItem(stock.fieldId, { ...body, qty }), t.added);
    if (done) onClose();
  };

  return (
    <ComposerModal
      title={item ? t.title_edit : t.title_new}
      eyebrow={tpl(t.eyebrow, { name: site })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={item ? t.submit_edit : t.submit_new}
      submitIcon={item ? UI_ICONS.check : UI_ICONS.plus}
      busy={busy}
      error={error}
      blocked={same}
      checks={[
        { key: "name", label: t.check_name, ok: said !== "" && !taken },
        { key: "family", label: t.family, ok: family !== "" },
        { key: "unit", label: t.unit, ok: unit !== "" },
      ]}
      preview={
        <ComposerSummary
          code={item?.id}
          title={said || "—"}
          facts={[
            { label: t.family, value: family ? s.families[family] : "—" },
            { label: t.qty, value: unit ? quantity(unit, qty) : "—" },
            { label: t.low, value: low > 0 && unit ? quantity(unit, low) : s.no_threshold },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={t.step_what} done={said !== "" && !taken && family !== "" && unit !== ""}>
        <div>
          <label htmlFor={`${uid}-name`} className={COMPOSE_LABEL}>{t.name}</label>
          <input
            id={`${uid}-name`}
            dir="auto"
            className={COMPOSE_INPUT}
            maxLength={STOCK_MAX.name}
            placeholder={t.name_ph}
            value={name}
            autoComplete="off"
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
          {taken && <p className="mt-1 text-xs text-red-700 dark:text-danger-400">{t.duplicate}</p>}
        </div>
        <ChoiceTiles<StockFamily> label={t.family} compact columns="grid-cols-2 sm:grid-cols-3" value={family} onChange={setFamily} tiles={STOCK_FAMILIES.map((v) => ({ value: v, title: s.families[v] }))} />
        <ChoiceTiles<StockUnit> label={t.unit} compact columns="grid-cols-3 sm:grid-cols-4" value={unit} onChange={setUnit} tiles={STOCK_UNITS.map((v) => ({ value: v, title: s.unit_names[v] }))} />
      </ComposerStep>
      <ComposerStep index={2} last title={t.step_level} hint={item ? t.step_level_hint_edit : t.step_level_hint} done={low > 0}>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {!item && <Stepper label={t.qty} value={qty} max={STOCK_MAX.qty} onChange={setQty} />}
          <Stepper label={t.low} value={low} max={STOCK_MAX.qty} onChange={setLow} />
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}

/** Un article épuisé quitte la liste ; ses bons restent. */
export function DropStockItemModal({ desk, stock, name, item, onClose }: { desk: StockDesk; stock: FieldStock; name: string; item: StockItem; onClose: () => void }) {
  const s = useModules().stock;
  const { busy, error, play } = useStockGesture(desk);
  return (
    <ComposerModal
      size="lg"
      danger
      title={s.drop.title}
      eyebrow={tpl(s.item.eyebrow, { name })}
      onClose={onClose}
      onSubmit={() => void play(() => api.removeStockItem(stock.fieldId, item.id), s.drop.done).then((ok) => ok && onClose())}
      submitLabel={s.drop.submit}
      submitIcon={UI_ICONS.trash}
      busy={busy}
      error={error}
      preview={<ComposerSummary code={item.id} title={item.name} facts={[{ label: s.item.family, value: s.families[item.family] }]} />}
    >
      <ComposerStep index={1} last title={s.drop.step} done>
        <p className="text-[13px] leading-relaxed text-fg-2">{s.drop.hint}</p>
      </ComposerStep>
    </ComposerModal>
  );
}
