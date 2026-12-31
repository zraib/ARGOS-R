"use client";

// ============================================================================
// IRIS — ajouter, modifier ou retirer un article d'un parc d'équipement
//
// Le seuil dit quand l'article passe en alerte. Un stock qui bouge s'inscrit
// plutôt comme un mouvement (entrée, sortie, transfert) : ici on corrige la
// fiche, et le journal garde l'écart.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, Stepper, type Signal } from "@/components/console";
import { CondPill } from "@/components/materiel/MaterielParts";
import type { components } from "@/lib/api-client/openapi";

export type EquipItem = components["schemas"]["EquipItem"];
const CONDITIONS = ["ok", "repair", "oos"] as const satisfies readonly EquipItem["cond"][];
const COND_SIGNAL: Record<EquipItem["cond"], Signal> = { ok: "ok", repair: "warn", oos: "crit" };

const messageOf = (res: unknown): string | null => {
  const m = (res as { error?: { message?: unknown } } | null)?.error?.message;
  return typeof m === "string" ? m : null;
};

export function ItemModal({ unitId, parkName, item, cats, onClose, onDone }: { unitId: string; parkName: string; item?: EquipItem; cats: readonly string[]; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const p = m.poste.park;
  const r = m.resp;
  const { n } = useFormat();
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const [desig, setDesig] = useState(item?.desig ?? "");
  const [cat, setCat] = useState(item?.cat ?? "");
  const [stock, setStock] = useState(item?.stock ?? 0);
  const [threshold, setThreshold] = useState(item?.threshold ?? 0);
  const [cond, setCond] = useState<EquipItem["cond"]>(item?.cond ?? "ok");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const same = !!item && desig.trim() === item.desig && cat.trim() === item.cat && stock === item.stock && threshold === item.threshold && cond === item.cond;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const body = { desig: desig.trim(), cat: cat.trim(), stock, threshold, cond };
    const res = await (item ? api.updateParkItem(unitId, item.id, body) : api.addParkItem(unitId, body)).catch(() => null);
    setBusy(false);
    if (!res?.data) {
      setError(messageOf(res) ?? r.err_denied);
      return;
    }
    showToast(item ? r.e_saved : r.e_added);
    onDone();
  };

  return (
    <ComposerModal
      title={item ? r.e_edit : r.e_add}
      eyebrow={p.item_eyebrow.replace("{name}", parkName)}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={r.save}
      submitIcon={item ? UI_ICONS.check : UI_ICONS.plus}
      busy={busy}
      blocked={same}
      error={error}
      checks={[
        { key: "name", label: p.item_check_name, ok: desig.trim() !== "" },
        { key: "cat", label: p.item_check_cat, ok: cat.trim() !== "" },
      ]}
      preview={
        <ComposerSummary
          code={item?.id}
          title={desig.trim() || r.e_desig_ph}
          marks={<CondPill cond={cond} size="sm" />}
          facts={[
            { label: r.e_category, value: <span dir="auto">{cat.trim() || "—"}</span> },
            { label: r.e_stock, value: n(stock), signal: stock < threshold ? "crit" : undefined },
            { label: r.e_threshold_field, value: n(threshold) },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={p.item_step_what} hint={p.item_step_what_hint} done={desig.trim() !== "" && cat.trim() !== ""}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-nom`} className={COMPOSE_LABEL}>{r.e_desig}</label>
            <input id={`${uid}-nom`} dir="auto" className={COMPOSE_INPUT} placeholder={r.e_desig_ph} value={desig} onChange={(e) => setDesig(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${uid}-cat`} className={COMPOSE_LABEL}>{r.e_category}</label>
            <input id={`${uid}-cat`} dir="auto" list={`${uid}-cats`} className={COMPOSE_INPUT} placeholder={r.e_category_ph} value={cat} onChange={(e) => setCat(e.target.value)} />
            <datalist id={`${uid}-cats`}>
              {cats.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={p.item_step_stock} hint={p.item_step_stock_hint} done>
        <div className="grid gap-5 sm:grid-cols-2">
          <Stepper label={r.e_stock} value={stock} onChange={setStock} />
          <Stepper label={r.e_threshold_field} value={threshold} onChange={setThreshold} />
        </div>
      </ComposerStep>
      <ComposerStep index={3} last title={p.item_step_cond} done>
        <ChoiceTiles<EquipItem["cond"]>
          label={r.e_condition}
          compact
          columns="grid-cols-1 sm:grid-cols-3"
          value={cond}
          onChange={setCond}
          tiles={CONDITIONS.map((v) => ({ value: v, title: r.equip_cond[v], signal: COND_SIGNAL[v] }))}
        />
      </ComposerStep>
    </ComposerModal>
  );
}

export function RemoveItemModal({ unitId, parkName, item, onClose, onDone }: { unitId: string; parkName: string; item: EquipItem; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const p = m.poste.park;
  const { n } = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await api.removeParkItem(unitId, item.id).catch(() => null);
    setBusy(false);
    if (!res?.response.ok) {
      setError(messageOf(res) ?? m.resp.err_denied);
      return;
    }
    showToast(m.resp.e_removed);
    onDone();
  };
  return (
    <ComposerModal
      size="lg"
      danger
      title={p.remove_title}
      eyebrow={p.item_eyebrow.replace("{name}", parkName)}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={p.remove_title}
      submitIcon={UI_ICONS.trash}
      busy={busy}
      error={error}
      checks={[]}
      preview={<ComposerSummary code={item.id} title={item.desig} marks={<CondPill cond={item.cond} size="sm" />} facts={[{ label: m.resp.e_stock, value: n(item.stock) }]} />}
    >
      <ComposerStep index={1} last title={item.desig} done>
        <p className="text-[13px] leading-relaxed text-fg-2">{p.remove_hint}</p>
      </ComposerStep>
    </ComposerModal>
  );
}
