"use client";

import { useState, type FormEvent } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { FIELD, FormError, LABEL } from "@/components/responsibility/Shared";
import { nearestSites } from "@/lib/morgue";
import { pickOrDefault } from "@/components/responsibility/formState";
import { fromLocalInput } from "@/lib/victims";
import { EMPTY_IDENTITY, IdentityFields, identityBody, type IdentityDraft } from "@/components/morgue/IdentityFields";
import type { Hospital, MorgueSite, MortuaryRecord } from "@/lib/types";

/**
 * Décès en établissement : l'hôpital annonce le transfert du corps vers un
 * site mortuaire — le plus proche d'abord, avec ses places libres. Le dossier
 * naît là-bas, réception à confirmer ; chaque étape est datée et signée.
 */
export function HospitalDeathModal({
  hospital, sites, records, onClose, onDone,
}: {
  hospital: Hospital;
  sites: readonly MorgueSite[];
  records: readonly MortuaryRecord[];
  onClose: () => void;
  onDone: () => void;
}) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const incidents = useArgos((s) => s.incidents);
  // La chambre mortuaire de l'établissement d'abord, puis la régionale, puis le plus proche.
  const choix = nearestSites(hospital.ll, sites, records, { hospitalId: hospital.id, region: hospital.region });
  // Site d'accueil : celui choisi, sinon le premier qui a de la place — la
  // valeur affichée et la valeur envoyée restent la même si la liste arrive
  // après l'ouverture.
  const [choisi, setChoisi] = useState("");
  const mid = pickOrDefault(choisi, choix.map((c) => c.site.id), (choix.find((c) => c.free > 0) ?? choix[0])?.site.id);
  const [identity, setIdentity] = useState<IdentityDraft>(EMPTY_IDENTITY);
  const [deathAt, setDeathAt] = useState("");
  const [incidentId, setIncidentId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!mid) return;
    setBusy(true);
    try {
      const res = await api.declareHospitalDeath(hospital.id, {
        mid,
        ...identityBody(identity),
        deathAt: fromLocalInput(deathAt),
        incidentId: incidentId || undefined,
        note: note.trim() || undefined,
      });
      const code = res.response?.status;
      if (res.error || (code !== undefined && code >= 400)) {
        setError(code === 409 ? `${m.morgue.err_conflict} ${(res.error as { message?: string } | undefined)?.message ?? ""}` : m.morgue.err_denied);
        return;
      }
      const site = sites.find((s) => s.id === mid);
      showToast(`${m.morgue.h_declared} ${site?.nom ?? mid}.`);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={m.morgue.h_death_title}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
        <p className="text-[13px] leading-relaxed text-fg-2">{m.morgue.h_hint}</p>
        <label className="block">
          <span className={LABEL}>{m.morgue.h_to}</span>
          <select className={FIELD} value={mid} onChange={(e) => setChoisi(e.target.value)}>
            {choix.map(({ site, km, free, attached }) => (
              <option key={site.id} value={site.id} disabled={free <= 0}>
                {attached ? `★ ${m.morgue.attached_short} · ` : ""}{site.nom} · {km !== null ? `${Math.round(km)} km · ` : ""}{free} {m.morgue.t_free}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="min-w-0">
          <legend className="surtitre mb-2">{m.morgue.h_identity}</legend>
          <IdentityFields value={identity} onChange={setIdentity} />
        </fieldset>
        <label className="block">
          <span className={LABEL}>{m.victims.death_at}</span>
          <input type="datetime-local" className={FIELD} value={deathAt} onChange={(e) => setDeathAt(e.target.value)} />
        </label>
        <label className="block min-w-0">
          <span className={LABEL}>{m.morgue.h_incident}</span>
          <select className={FIELD} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
            <option value="">{m.resp.g_incident_none}</option>
            {incidents.filter((i) => !i.archived).map((i) => <option key={i.id} value={i.id}>{i.id} — {i.titre}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{m.morgue.h_note}</span>
          <input className={FIELD} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose}>{m.resp.cancel}</button>
          <button type="submit" className="btn-primaire cible-tactile text-sm" disabled={busy || !mid}>
            {busy ? m.resp.saving : m.morgue.h_death}
          </button>
        </div>
      </form>
    </Modal>
  );
}
