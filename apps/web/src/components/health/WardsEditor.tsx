"use client";

import { useDict, useModules } from "@/lib/store";
import { labelValue } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useMemo, useState } from "react";
import { ARGOS_WARD_REFERENCE, type HospitalStoredService, type HospitalServiceKey } from "@/lib/types";
import { UI_ICONS } from "@/lib/icons";
import { useServiceName } from "@/lib/useServiceName";
import { FIELD, IconButton, LOAD_TEXT, loadLevel } from "@/components/responsibility/Shared";

export interface WardsEditorValue extends HospitalStoredService {}

const num = (v: string, min = 0) => Math.max(min, Number(v) || 0);

/** Pistes de la grille au bureau : service, lits, occupés, taux, retrait. */
const COLS = "gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_3.5rem_2.5rem]";

/**
 * Éditeur des services d'un établissement.
 *  - ajout depuis le référentiel ARGOS (une vingtaine de services) ou libre
 *  - retrait d'une ligne
 *  - occupés bornés au total du service, totaux recalculés
 */
export function WardsEditor({
  value,
  onChange,
}: {
  value: WardsEditorValue[];
  onChange: (v: WardsEditorValue[]) => void;
}) {
  const m = useModules();
  const t = useDict();
  const { pct: pourcent } = useFormat();
  const serviceName = useServiceName();
  // Intitulé du service libre en cours de saisie.
  const [pendingCustom, setPendingCustom] = useState<string>("");

  const usedKeys = useMemo(() => new Set(value.map((s) => s.key)), [value]);

  const totals = useMemo(() => {
    const total = value.reduce((a, s) => a + s.total, 0);
    const occ = value.reduce((a, s) => a + s.occ, 0);
    const reaRow = value.find((s) => s.key === "rea");
    return { total, occ, rea: reaRow?.total ?? 0, reaOcc: reaRow?.occ ?? 0 };
  }, [value]);

  const addWard = (key: HospitalServiceKey, forcedName?: string) => {
    const ref = ARGOS_WARD_REFERENCE.find((r) => r.key === key);
    const name = forcedName ?? ref?.label ?? String(key);
    onChange([...value, { key, name, total: 0, occ: 0 }]);
  };

  const removeWard = (key: HospitalServiceKey) => {
    onChange(value.filter((s) => s.key !== key));
  };

  const updateField = (key: HospitalServiceKey, field: "total" | "occ", v: number) => {
    onChange(
      value.map((s) =>
        s.key === key
          ? {
              ...s,
              [field]: field === "occ" ? Math.min(s.total, Math.max(0, v)) : Math.max(0, v),
            }
          : s,
      ),
    );
  };

  const submitCustom = () => {
    const n = pendingCustom.trim();
    if (!n) return;
    const key: HospitalServiceKey = `custom_${Date.now().toString(36)}`;
    addWard(key, n);
    setPendingCustom("");
  };

  const availableOptions = ARGOS_WARD_REFERENCE.filter((r) => !usedKeys.has(r.key));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="surtitre">{m.hospinet.wards_capacities}</h3>
        <p className="text-xs text-fg-2">
          {m.hospinet.total_colon} <span className="font-semibold tabular-nums text-fg">{totals.total}</span> {m.sante.wd_beds_unit} ·{" "}
          <span className="font-semibold tabular-nums text-fg">{totals.occ}</span> {m.hospinet.occ_abbr}
        </p>
      </div>

      {/* Liste des services. Au bureau, une grille à colonnes titrées ; au
          téléphone, chaque service tient sur deux lignes (nom et taux, puis
          les deux saisies) — cinq colonnes n'y laissaient pas la place du nom. */}
      <div className="overflow-hidden rounded-xl border border-line bg-surface-2">
        <div className={`${COLS} hidden border-b border-line px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3 sm:grid`} aria-hidden="true">
          <span>{m.hospinet.col_service}</span>
          <span>{m.hospinet.col_beds}</span>
          <span>{m.hospinet.col_occupied}</span>
          <span className="text-end">{m.hospinet.col_occ_rate}</span>
          <span />
        </div>
        {value.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-fg-3" role="status">
            {m.hospinet.no_ward_hint}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {value.map((s) => {
              const pct = s.total > 0 ? Math.round((s.occ / s.total) * 100) : 0;
              return (
                <li key={s.key} className={`${COLS} grid grid-cols-2 items-center px-3 py-2.5`}>
                  <div className="col-span-2 flex min-w-0 items-center gap-2 sm:contents">
                    <span dir="auto" className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg [text-align:match-parent] sm:order-1">{serviceName(s.name)}</span>
                    <span className={`shrink-0 text-end text-[13px] font-semibold tabular-nums sm:order-4 ${s.total === 0 ? "text-fg-3" : LOAD_TEXT[loadLevel(pct, 92)]}`}>
                      {s.total > 0 ? pourcent(pct) : "—"}
                    </span>
                    <span className="flex shrink-0 justify-end sm:order-5">
                      <IconButton icon={UI_ICONS.trash} label={labelValue(t, m.hospinet.remove_ward, serviceName(s.name))} onClick={() => removeWard(s.key)} danger />
                    </span>
                  </div>
                  <label className="block min-w-0 sm:order-2">
                    <span className="mb-1 block text-xs text-fg-2 sm:sr-only">
                      {m.hospinet.col_beds}
                      <span className="sr-only"> — {serviceName(s.name)}</span>
                    </span>
                    <input type="number" min={0} inputMode="numeric" className={`${FIELD} tabular-nums`} value={s.total} onChange={(e) => updateField(s.key, "total", num(e.target.value))} />
                  </label>
                  <label className="block min-w-0 sm:order-3">
                    <span className="mb-1 block text-xs text-fg-2 sm:sr-only">
                      {m.hospinet.col_occupied}
                      <span className="sr-only"> — {serviceName(s.name)}</span>
                    </span>
                    <input type="number" min={0} max={s.total} inputMode="numeric" className={`${FIELD} tabular-nums`} value={s.occ} onChange={(e) => updateField(s.key, "occ", num(e.target.value))} />
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Ajout d'un service.
          Deux pistes seulement, et la première en `minmax(0, 1fr)` : un
          `<select>` en grille ne rétrécit pas sous la largeur de sa plus longue
          option (« Hépato-gastro-entérologie »), et la piste `1fr` nue le
          laissait déborder — d'où le défilement horizontal de la modale. */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <select
          className={`${FIELD} min-w-0`}
          aria-label={m.hospinet.add_from_ref}
          disabled={availableOptions.length === 0}
          value=""
          onChange={(e) => {
            if (!e.target.value) return;
            addWard(e.target.value as HospitalServiceKey);
            e.currentTarget.value = "";
          }}
        >
          <option value="">{m.hospinet.add_from_ref}</option>
          {availableOptions.map((r) => (
            <option key={r.key} value={r.key}>
              {serviceName(r.label)}
            </option>
          ))}
        </select>
        <div className="flex min-w-0 gap-2">
          <input
            type="text"
            className={`${FIELD} min-w-0 sm:w-44`}
            placeholder={m.hospinet.custom_ward}
            aria-label={m.hospinet.custom_ward}
            value={pendingCustom}
            onChange={(e) => setPendingCustom(e.target.value)}
            onKeyDown={(e) => {
              // Entrée ajoute le service : sans cela elle soumettrait la fiche entière.
              if (e.key === "Enter") {
                e.preventDefault();
                submitCustom();
              }
            }}
          />
          <button type="button" onClick={submitCustom} disabled={!pendingCustom.trim()} className="btn-secondaire shrink-0 text-sm">
            {m.hospinet.add}
          </button>
        </div>
      </div>
    </div>
  );
}

export function autosumServices(value: WardsEditorValue[]) {
  const total = value.reduce((a, s) => a + s.total, 0);
  const occ = value.reduce((a, s) => a + s.occ, 0);
  const reaRow = value.find((s) => s.key === "rea");
  return {
    lits: total,
    occ,
    rea: reaRow?.total ?? 0,
    reaOcc: reaRow?.occ ?? 0,
  };
}
