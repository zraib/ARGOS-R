"use client";

import { useState, type FormEvent } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { FIELD, FormError, HINT, LABEL, choiceCls } from "@/components/responsibility/Shared";
import { pickOrDefault } from "@/components/responsibility/formState";

/**
 * Déployer une morgue mobile : un conteneur réfrigéré posé sur le terrain, à
 * l'emplacement d'un incident (le cas ordinaire) ou près d'une ville.
 */
export function DeployMobileModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const incidents = useArgos((s) => s.incidents);
  const cities = useArgos((s) => s.cities);
  const actifs = incidents.filter((i) => !i.archived);
  const [nom, setNom] = useState("");
  const [type, setType] = useState<"truck" | "field" | "temporary">("truck");
  const [capacity, setCapacity] = useState(24);
  const [staff, setStaff] = useState(4);
  const [incidentId, setIncidentId] = useState(actifs[0]?.id ?? "");
  // Ville : celle choisie, sinon la première du référentiel — y compris s'il
  // arrive après l'ouverture de la fenêtre.
  const [villeChoisie, setVilleChoisie] = useState("");
  const cityName = pickOrDefault(villeChoisie, cities.map((c) => c.v), cities[0]?.v);
  const [site, setSite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const incident = actifs.find((i) => i.id === incidentId);
  const city = cities.find((c) => c.v === cityName);
  const ll: [number, number] | undefined = incident?.ll ?? city?.ll;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nom.trim() || !site.trim() || !ll) {
      setError(m.morgue.d_err);
      return;
    }
    setBusy(true);
    try {
      const res = await api.deployMobileMorgue({ nom: nom.trim(), type, capacity, staff, site: site.trim(), ll, incidentId: incidentId || undefined });
      const code = res.response?.status;
      if (res.error || (code !== undefined && code >= 400)) {
        setError(m.morgue.err_denied);
        return;
      }
      showToast(m.morgue.deployed);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={m.morgue.deploy}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
        <p className="text-[13px] leading-relaxed text-fg-2">{m.morgue.deploy_hint}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className={LABEL}>{m.morgue.d_name}</span>
            <input className={FIELD} placeholder={m.morgue.d_name_ph} value={nom} onChange={(e) => { setNom(e.target.value); setError(null); }} />
          </label>
          <fieldset className="min-w-0 sm:col-span-2">
            <legend className={LABEL}>{m.morgue.a_type}</legend>
            <div className="flex flex-wrap gap-2">
              {(["truck", "field", "temporary"] as const).map((k) => (
                <button key={k} type="button" onClick={() => setType(k)} aria-pressed={type === k} className={choiceCls(type === k)}>
                  {m.morgue.types[k]}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className={LABEL}>{m.morgue.d_capacity}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={1} inputMode="numeric" value={capacity} onChange={(e) => setCapacity(Math.max(1, parseInt(e.target.value, 10) || 1))} />
          </label>
          <label className="block">
            <span className={LABEL}>{m.morgue.d_staff}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" value={staff} onChange={(e) => setStaff(Math.max(0, parseInt(e.target.value, 10) || 0))} />
          </label>
          <label className="block min-w-0">
            <span className={LABEL}>{m.morgue.d_incident}</span>
            <select className={FIELD} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              <option value="">{m.morgue.d_incident_none}</option>
              {actifs.map((i) => (
                <option key={i.id} value={i.id}>{i.id} — {i.titre}</option>
              ))}
            </select>
          </label>
          <label className="block min-w-0">
            <span className={LABEL}>{m.morgue.d_city}</span>
            <select className={FIELD} value={cityName} onChange={(e) => setVilleChoisie(e.target.value)} disabled={!!incident}>
              {cities.map((c) => (
                <option key={c.v} value={c.v}>{c.v}</option>
              ))}
            </select>
            {incident && <span className={`${HINT} block`}>{m.morgue.d_position_incident}</span>}
          </label>
          <label className="block sm:col-span-2">
            <span className={LABEL}>{m.morgue.d_site}</span>
            <input className={FIELD} placeholder={m.morgue.d_site_ph} value={site} onChange={(e) => { setSite(e.target.value); setError(null); }} />
          </label>
        </div>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose}>{m.resp.cancel}</button>
          <button type="submit" className="btn-primaire cible-tactile text-sm" disabled={busy}>
            {busy ? m.resp.saving : m.morgue.deploy_btn}
          </button>
        </div>
      </form>
    </Modal>
  );
}
