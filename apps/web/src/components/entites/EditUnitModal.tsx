"use client";

// ============================================================================
// IRIS — modifier une unité depuis sa fiche d'Opsnet
//
// Ce que le serveur laisse changer en opération (`PATCH /units/:id`) :
// commandant, effectif déclaré, posture, préparation, capacités. Le nom et la
// ville se fixent à la création. La route est cantonnée (@RequireScope) : un
// Responsable Unité ne modifie que la sienne, l'administrateur toutes. On
// n'envoie que ce qui a changé.
// ============================================================================

import { useId, useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { dispoLabel } from "@/lib/helpers";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { CapabilityPicker } from "@/components/units/CapabilityPicker";
import { unitFormInitial, type UnitFormState } from "@/components/responsibility/formState";
import type { UpdateUnitBody } from "@/lib/api-client";
import { failureOf, messageOf } from "@/lib/store/slices/roster";
import { registresFailure } from "@/components/registres/RegistresParts";
import type { Unit } from "@/lib/types";

/** Les seuls champs changés ; `null` quand rien ne change. */
export function unitChange(before: UnitFormState, after: UnitFormState): UpdateUnitBody | null {
  const body: UpdateUnitBody = {};
  if (after.cmdt.trim() !== before.cmdt) body.cmdt = after.cmdt.trim();
  if (after.eff !== before.eff) body.eff = after.eff;
  if (after.dispo !== before.dispo) body.dispo = after.dispo;
  if (after.readiness !== before.readiness) body.readiness = after.readiness;
  const caps = [...after.capabilities].sort().join(",");
  if (caps !== [...before.capabilities].sort().join(",")) body.capabilities = after.capabilities;
  return Object.keys(body).length > 0 ? body : null;
}

export function EditUnitModal({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const t = useDict();
  const m = useModules();
  const e = m.entites;
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const loadRoster = useArgos((s) => s.loadRoster);
  const [depart] = useState<UnitFormState>(() => unitFormInitial(unit));
  const [form, setForm] = useState<UnitFormState>(depart);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const change = unitChange(depart, form);

  const edit = (patch: Partial<UnitFormState>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErreur(null);
  };
  const fermer = () => {
    if (!busy) onClose();
  };
  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!change || busy) return;
    setBusy(true);
    setErreur(null);
    try {
      const res = await api.updateUnit(unit.id, change);
      if (res.error || !res.response.ok) {
        setErreur(registresFailure(failureOf(res.response.status), m.registres, messageOf(res.error)));
        return;
      }
    } catch {
      setErreur(m.registres.err_network);
      return;
    } finally {
      setBusy(false);
    }
    showToast(tpl(e.saved_unit, { nom: unit.nom }));
    void loadDomain();
    // La liste nominative rappelle l'effectif déclaré : on la relit aussi.
    void loadRoster();
    onClose();
  };

  return (
    <Modal open title={`${e.edit_unit} — ${unit.nom}`} onClose={fermer} size="lg">
      <form className="flex flex-col gap-4" onSubmit={(ev) => void enregistrer(ev)} noValidate>
        <p className={`${HINT} mt-0`}>{e.edit_unit_hint}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-cmdt`} className={LABEL}>{m.resp.u_cmdt}</label>
            <input id={`${uid}-cmdt`} dir="auto" className={FIELD} value={form.cmdt} maxLength={80} autoComplete="off" onChange={(ev) => edit({ cmdt: ev.target.value })} />
          </div>
          <div>
            <label htmlFor={`${uid}-eff`} className={LABEL}>{m.resp.u_effectif}</label>
            <input
              id={`${uid}-eff`}
              dir="ltr"
              className={`${FIELD} tabular-nums`}
              type="number"
              min={0}
              inputMode="numeric"
              value={form.eff}
              onChange={(ev) => edit({ eff: Math.max(0, parseInt(ev.target.value, 10) || 0) })}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-dispo`} className={LABEL}>{m.resp.u_posture}</label>
            <select id={`${uid}-dispo`} className={FIELD} value={form.dispo} onChange={(ev) => edit({ dispo: ev.target.value as Unit["dispo"] })}>
              {(["ready", "standby", "deployed"] as const).map((d) => (
                <option key={d} value={d}>{dispoLabel(d, t)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-ready`} className={LABEL}>{`${m.resp.u_readiness} (%)`}</label>
            <input
              id={`${uid}-ready`}
              dir="ltr"
              className={`${FIELD} tabular-nums`}
              type="number"
              min={0}
              max={100}
              inputMode="numeric"
              value={form.readiness}
              onChange={(ev) => edit({ readiness: Math.min(100, Math.max(0, parseInt(ev.target.value, 10) || 0)) })}
            />
          </div>
        </div>
        <CapabilityPicker value={form.capabilities} onChange={(capabilities) => edit({ capabilities })} />

        {!change && <p className={`${HINT} mt-0`}>{e.unchanged}</p>}
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {t.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!change || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {m.resp.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
