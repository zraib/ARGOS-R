"use client";

// Vue « Ma responsabilité » pour le PARC D'ÉQUIPEMENT.
// Pas de tableau de bord dédié (non demandé) : les deux routes affichent la
// gestion, précédée d'un bandeau d'alerte sur les articles sous seuil.
// Écriture via /equipment-parks/:unitId/items, cantonnée (@RequireScope("equipment")).
// Sous l'inventaire, le parc de véhicules nommés (/units/:unitId/vehicles,
// ADR 0026) : le responsable du parc n'ouvre pas la liste des unités, c'est
// donc ici qu'il inscrit et suit ses véhicules.
// Entre les deux, le matériel du parc sorti sur des incidents (ADR 0032), lu
// dans la recherche des moyens : le chef de parc sait ce qui doit rentrer, et
// depuis quand (relève due, incident clos).

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useArgos, useDict, useModules } from "@/lib/store";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hoursLabel } from "@/lib/registres";
import { NO_ENGAGEMENTS_FILTER, openMeansEngagements } from "@/lib/materiel";
import { FlagPill } from "@/components/materiel/MaterielParts";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill, type Tone } from "@/components/ui/Pill";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { FIELD, FormError, IconButton, LABEL, Loading, RespHeader, ROW, Section } from "@/components/responsibility/Shared";
import type { components } from "@/lib/api-client/openapi";
import { StatTile } from "@/components/ui/StatTile";
import { VehiclesPanel, useUnitRoster } from "@/components/roster/RosterPanels";

/** Article du parc d'équipement (contrat OpenAPI). */
export type EquipItem = components["schemas"]["EquipItem"];

export const EQUIP_CONDITIONS = ["ok", "repair", "oos"] as const;

const COND_TONES: Record<EquipItem["cond"], Tone> = { ok: "green", repair: "amber", oos: "red" };

/**
 * Parc d'équipement : vue d'ensemble et gestion sur le même écran. `children`
 * s'insère sous l'identité — la page y place ce qui attend un geste.
 */
export function EquipmentPark({ unitId, children }: { unitId: string; children?: ReactNode }) {
  const m = useModules();
  const t = useDict();
  const units = useArgos((s) => s.units);
  const showToast = useArgos((s) => s.showToast);
  const [items, setItems] = useState<EquipItem[] | null>(null);
  const [editing, setEditing] = useState<EquipItem | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmDel, setConfirmDel] = useState<EquipItem | null>(null);
  const vehicles = useArgos((s) => s.holderVehicles);
  useUnitRoster(unitId);

  const load = useCallback(async () => {
    const res = await api.getParkItems(unitId);
    setItems(res.data ?? []);
  }, [unitId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!items) return <Loading>{children}</Loading>;

  const unit = units.find((u) => u.id === unitId);
  const belowThreshold = items.filter((i) => i.stock < i.threshold);
  const outOfService = items.filter((i) => i.cond === "oos");

  const remove = async (it: EquipItem) => {
    const res = await api.removeParkItem(unitId, it.id);
    if (res.error) { showToast(m.resp.err_denied); return; }
    showToast(m.resp.e_removed);
    setConfirmDel(null);
    void load();
  };

  return (
    <section className="flex flex-col gap-4">
      <RespHeader
        icon={NAV_ICONS.res}
        title={m.resp.e_park}
        subtitle={unit ? `${unit.nom} — ${unit.ville}` : unitId}
        badge={belowThreshold.length > 0 ? <Pill tone="red" label={`${m.resp.e_below} : ${belowThreshold.length}`} /> : undefined}
        action={
          <button type="button" className="btn-primaire shrink-0 text-sm max-sm:w-full" onClick={() => setAdding(true)}>
            <Icon path={UI_ICONS.plus} size={15} />
            {m.resp.e_add}
          </button>
        }
      />

      {children}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label={m.resp.e_articles} value={items.length} icon={UI_ICONS.package} tint="gray" />
        <StatTile label={m.resp.e_below} value={belowThreshold.length} icon={UI_ICONS.alert} tint={belowThreshold.length > 0 ? "danger" : "green"} />
        <StatTile label={m.resp.e_oos} value={outOfService.length} icon={UI_ICONS.power} tint={outOfService.length > 0 ? "amber" : "green"} />
      </div>

      <Section title={m.resp.e_inventory} count={items.length}>
        {items.length === 0 ? (
          <EmptyState label={m.resp.e_empty} />
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((it) => {
              const low = it.stock < it.threshold;
              return (
                // Bases souples : des largeurs figées débordaient sous 375 px.
                <li key={it.id} className={ROW}>
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 break-words text-[13px] font-semibold text-fg">{it.desig}</span>
                      <Pill tone={COND_TONES[it.cond]} label={m.resp.equip_cond[it.cond]} />
                      {low && <Pill tone="red" label={m.resp.e_low} />}
                    </div>
                    <p className="mt-0.5 text-xs text-fg-3">
                      <span className="font-mono">{it.id}</span> · {it.cat}
                    </p>
                  </div>
                  <dl className="shrink-0 text-end">
                    <dt className="sr-only">{m.resp.e_stock}</dt>
                    <dd className={`text-base font-semibold tabular-nums ${low ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{it.stock}</dd>
                    <dd className="text-xs tabular-nums text-fg-3">
                      {m.resp.e_threshold} {it.threshold}
                    </dd>
                  </dl>
                  <div className="flex shrink-0 gap-1">
                    <IconButton icon={UI_ICONS.edit} label={labelValue(t, m.resp.edit, it.desig)} onClick={() => setEditing(it)} />
                    <IconButton icon={UI_ICONS.trash} label={labelValue(t, m.resp.delete, it.desig)} danger onClick={() => setConfirmDel(it)} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <ParkOut unitId={unitId} />

      <Section title={t.vehicles} count={vehicles?.holderId === unitId && vehicles.holderKind === "unit" ? vehicles.vehicles.length : undefined}>
        <VehiclesPanel />
      </Section>

      {(adding || editing) && (
        <ItemForm
          unitId={unitId}
          item={editing ?? undefined}
          onClose={() => { setAdding(false); setEditing(null); }}
          onDone={() => { setAdding(false); setEditing(null); void load(); }}
        />
      )}

      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} size="sm" title={m.resp.e_remove_title}>
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed text-fg-2">
            {m.resp.e_remove_text} <strong className="font-semibold text-fg">{confirmDel?.desig}</strong> ?
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-discret cible-tactile text-sm" onClick={() => setConfirmDel(null)}>{m.resp.cancel}</button>
            <button type="button" className="btn-danger cible-tactile text-sm" onClick={() => confirmDel && void remove(confirmDel)}>
              {m.resp.delete}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}

/**
 * Le matériel du parc engagé sur des incidents, le plus ancien d'abord. En
 * lecture : la libération appartient à qui conduit l'incident ; un lien mène
 * aux engagements de Moyens et équipement.
 */
function ParkOut({ unitId }: { unitId: string }) {
  const m = useModules();
  const d = m.materiel;
  const fmt = useFormat();
  const dir = useArgos((s) => s.meansDir);
  const status = useArgos((s) => s.meansStatus);
  const permissions = useArgos((s) => s.permissions);
  const loadMeans = useArgos((s) => s.loadMeans);
  useEffect(() => {
    void loadMeans();
  }, [loadMeans, permissions]);
  const rows = useMemo(
    () => (dir ? openMeansEngagements(dir.open, { ...NO_ENGAGEMENTS_FILTER, kind: "stock" }).filter((e) => e.holderId === unitId) : []),
    [dir, unitId],
  );
  if (status === "denied" || !dir) return null;
  return (
    <Section title={d.park_out_title} count={rows.length}>
      {rows.length === 0 ? (
        <EmptyState label={d.park_out_empty} />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((e) => (
            <li key={e.id} className={ROW}>
              <div className="min-w-0 flex-1 basis-40">
                <p dir="auto" className="break-words text-[13px] font-semibold text-fg [text-align:match-parent]">
                  <bdi>{tpl(d.park_out_row, { qty: String(e.qty), item: e.label, incident: e.incidentLabel })}</bdi>
                </p>
                <p className="mt-0.5 text-xs text-fg-3">
                  {fmt.dayTime(e.assignedAt)} · {hoursLabel(e.hours, m.registres.hours)}
                  {e.mission && <> · <bdi>{e.mission}</bdi></>}
                </p>
              </div>
              <FlagPill engagement={e} />
            </li>
          ))}
        </ul>
      )}
      <Link href="/capacite/moyens?vue=engagements" className="btn-discret mt-2 self-start text-sm max-lg:min-h-[44px]">
        <Icon path={UI_ICONS.target} size={14} />
        {d.park_open}
      </Link>
    </Section>
  );
}

function ItemForm({ unitId, item, onClose, onDone }: { unitId: string; item?: EquipItem; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const editing = !!item;
  const [desig, setDesig] = useState(item?.desig ?? "");
  const [cat, setCat] = useState(item?.cat ?? "");
  const [stock, setStock] = useState(item?.stock ?? 0);
  const [threshold, setThreshold] = useState(item?.threshold ?? 0);
  const [cond, setCond] = useState<EquipItem["cond"]>(item?.cond ?? "ok");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!desig.trim() || !cat.trim()) { setError(m.resp.e_err_fields); return; }
    setBusy(true);
    try {
      const body = { desig: desig.trim(), cat: cat.trim(), stock, threshold, cond };
      const res = editing && item
        ? await api.updateParkItem(unitId, item.id, body)
        : await api.addParkItem(unitId, body);
      if (res.error) { showToast(m.resp.err_denied); return; }
      showToast(editing ? m.resp.e_saved : m.resp.e_added);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={editing ? m.resp.e_edit : m.resp.e_add}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
        <label className="block">
          <span className={LABEL}>{m.resp.e_desig}</span>
          <input className={FIELD} placeholder={m.resp.e_desig_ph} value={desig} onChange={(e) => { setDesig(e.target.value); setError(null); }} />
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={LABEL}>{m.resp.e_category}</span>
            <input className={FIELD} placeholder={m.resp.e_category_ph} value={cat} onChange={(e) => { setCat(e.target.value); setError(null); }} />
          </label>
          <label className="block">
            <span className={LABEL}>{m.resp.e_condition}</span>
            <select className={FIELD} value={cond} onChange={(e) => setCond(e.target.value as EquipItem["cond"])}>
              {EQUIP_CONDITIONS.map((c) => <option key={c} value={c}>{m.resp.equip_cond[c]}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={LABEL}>{m.resp.e_stock}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" value={stock} onChange={(e) => setStock(Math.max(0, parseInt(e.target.value, 10) || 0))} />
          </label>
          <label className="block">
            <span className={LABEL}>{m.resp.e_threshold_field}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" value={threshold} onChange={(e) => setThreshold(Math.max(0, parseInt(e.target.value, 10) || 0))} />
          </label>
        </div>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose}>{m.resp.cancel}</button>
          <button type="submit" className="btn-primaire cible-tactile text-sm" disabled={busy}>
            {busy ? m.resp.saving : m.resp.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
