"use client";

// ============================================================================
// IRIS — modifier la fiche d'un site mortuaire
//
// Nom, type, emplacements réfrigérés, effectif déclaré et statut. « Plein »
// n'est pas proposé : il se constate quand tous les emplacements sont pris.
// On n'envoie que ce qui change ; un responsable de site ne modifie que le
// sien (le serveur le vérifie de nouveau).
// ============================================================================

import { useId, useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { morgueChangeBody, morgueDraftOf, morgueProblem, type MorgueDeclaredStatus, type MorgueDraft } from "@/lib/soins";
import { failureOf, messageOf } from "@/lib/store/slices/roster";
import { registresFailure } from "@/components/registres/RegistresParts";
import { MORGUE_TYPES, type MorgueSite } from "@/lib/types";
import { SidePicker } from "@/components/console";
import { sideOfMorgue } from "@/lib/sides";

const STATUSES: readonly MorgueDeclaredStatus[] = ["op", "partial", "closed"];

export function EditMorgueModal({ site, onClose, onSaved }: { site: MorgueSite; onClose: () => void; onSaved?: () => void }) {
  const m = useModules();
  const s = m.soins;
  const t = useDict();
  const uid = useId();
  const showToast = useArgos((st) => st.showToast);
  const reloadMorgues = useArgos((st) => st.reloadMorgues);
  const hospitals = useArgos((st) => st.hospitals);
  const [d, setD] = useState<MorgueDraft>(() => morgueDraftOf(site));
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const problem = morgueProblem(d);
  const change = morgueChangeBody(site, d);
  const pret = problem === null && change !== null;
  const indice = problem === "name" ? s.err_name : change === null ? m.capacite.roster.unchanged : null;

  const edit = (patch: Partial<MorgueDraft>) => {
    setErreur(null);
    setD((cur) => ({ ...cur, ...patch }));
  };
  const fermer = () => {
    if (!busy) onClose();
  };
  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!pret || busy || !change) return;
    setBusy(true);
    setErreur(null);
    try {
      const res = await api.updateMorgue(site.id, change);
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
    showToast(tpl(s.saved_morgue, { name: d.nom.trim() }));
    void reloadMorgues();
    onSaved?.();
    onClose();
  };

  return (
    <Modal open title={s.edit_morgue} onClose={fermer} size="lg">
      <form className="flex flex-col gap-4" onSubmit={(e) => void enregistrer(e)} noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor={`${uid}-nom`} className={LABEL}>{s.f_site_name}</label>
            <input
              id={`${uid}-nom`}
              dir="auto"
              className={FIELD}
              value={d.nom}
              maxLength={120}
              autoComplete="off"
              aria-invalid={problem === "name"}
              onChange={(e) => edit({ nom: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-type`} className={LABEL}>{m.morgue.f_type}</label>
            <select id={`${uid}-type`} className={FIELD} value={d.type} onChange={(e) => edit({ type: e.target.value as MorgueDraft["type"] })}>
              {MORGUE_TYPES.map((k) => (
                <option key={k} value={k}>{m.morgue.types[k]}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-statut`} className={LABEL}>{m.resp.g_status}</label>
            <select id={`${uid}-statut`} className={FIELD} value={d.statut} aria-describedby={`${uid}-full`} onChange={(e) => edit({ statut: e.target.value as MorgueDeclaredStatus })}>
              {STATUSES.map((k) => (
                <option key={k} value={k}>{m.resp.morgue_statut[k]}</option>
              ))}
            </select>
            <p id={`${uid}-full`} className={HINT}>{s.full_note}</p>
          </div>
          <div>
            <label htmlFor={`${uid}-cap`} className={LABEL}>{m.resp.g_capacity}</label>
            <input id={`${uid}-cap`} className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" dir="ltr" value={d.capacity} onChange={(e) => edit({ capacity: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
          </div>
          <div>
            <label htmlFor={`${uid}-staff`} className={LABEL}>{m.resp.g_staff}</label>
            <input id={`${uid}-staff`} className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" dir="ltr" value={d.staff} onChange={(e) => edit({ staff: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
          </div>
        </div>
        <SidePicker value={d.side ?? sideOfMorgue(site, hospitals)} onChange={(side) => edit({ side })} />
        {indice && <p className={`${HINT} mt-0`} role={problem ? "alert" : undefined}>{indice}</p>}
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {t.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!pret || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {m.capacite.roster.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
