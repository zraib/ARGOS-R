"use client";

import { useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { FIELD, FormError, HINT, LABEL, choiceCls } from "@/components/responsibility/Shared";
import { EMPTY_LOCATION, LocationCascade, locationLL, locationProvince, type LocationValue } from "@/components/org/LocationCascade";
import { MORGUE_TYPES, type MorgueLevel, type MorgueType } from "@/lib/types";

// La carte (MapLibre) a besoin de `window` : chargée côté client seulement, comme au wizard.
const LocationPreviewMap = dynamic(() => import("@/components/incidents/LocationPreviewMap").then((x) => x.LocationPreviewMap), { ssr: false });

/**
 * Un site mortuaire fixe de plus — même logique que l'ajout d'un hôpital :
 * la cascade région → province → ville, l'échelon (régional ou de ville),
 * l'établissement de rattachement, la capacité réfrigérée. La position est
 * celle de l'établissement, sinon celle de la ville.
 */
export function AddMorgueModal({ onClose, onDone, onCreated }: { onClose: () => void; onDone: () => void; onCreated?: (id: string) => void }) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const reloadMorgues = useArgos((s) => s.reloadMorgues);
  const hospitals = useArgos((s) => s.hospitals);
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const [nom, setNom] = useState("");
  const [level, setLevel] = useState<MorgueLevel>("city");
  const [type, setType] = useState<MorgueType>("hospital");
  /** Un point posé sur la carte prime sur l'établissement et la ville. */
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [loc, setLoc] = useState<LocationValue>(EMPTY_LOCATION);
  const [hospitalId, setHospitalId] = useState("");
  const [capacity, setCapacity] = useState(30);
  const [staff, setStaff] = useState(6);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Les établissements de la région choisie d'abord ; tous si aucune région.
  const candidats = [...hospitals].sort((a, b) => Number((b.region ?? "") === loc.region) - Number((a.region ?? "") === loc.region) || a.nom.localeCompare(b.nom, "fr"));
  const p = locationProvince(loc, provinces);
  const canSubmit = !!(nom.trim() && loc.region && (loc.city || hospitalId || pin) && capacity > 0);
  const hospSel = hospitals.find((h) => h.id === hospitalId);
  const apercu = pin ?? hospSel?.ll ?? locationLL(loc, provinces, cities) ?? null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    try {
      const hosp = hospitals.find((h) => h.id === hospitalId);
      const res = await api.createMorgue({
        nom: nom.trim(),
        type,
        level,
        region: loc.region,
        province: p?.v,
        ville: loc.city || hosp?.ville || "",
        hospitalId: hospitalId || undefined,
        capacity,
        staff,
        ll: pin ?? hosp?.ll ?? locationLL(loc, provinces, cities),
      });
      const code = res.response?.status;
      if (res.error || (code !== undefined && code >= 400)) {
        setError(m.morgue.err_denied);
        return;
      }
      showToast(m.morgue.added);
      // Les listes qui proposent les sites (affectation d'un responsable, wizard) se rechargent.
      await reloadMorgues();
      const created = res.data;
      if (created?.id) onCreated?.(created.id);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={m.morgue.add_title} size="lg">
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
        <label className="block">
          <span className={LABEL}>{m.morgue.a_name}</span>
          <input className={FIELD} placeholder={m.morgue.a_name_ph} value={nom} onChange={(e) => { setNom(e.target.value); setError(null); }} />
        </label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <fieldset className="min-w-0">
            <legend className={LABEL}>{m.morgue.a_level}</legend>
            <div className="flex flex-wrap gap-2">
              {(["regional", "city"] as MorgueLevel[]).map((l) => (
                <button key={l} type="button" onClick={() => setLevel(l)} aria-pressed={level === l} className={choiceCls(level === l)}>
                  {l === "regional" ? m.morgue.level_regional : m.morgue.level_city}
                </button>
              ))}
            </div>
            <p className={HINT}>{m.morgue.a_level_hint}</p>
          </fieldset>
          <fieldset className="min-w-0">
            <legend className={LABEL}>{m.morgue.a_type}</legend>
            <div className="flex flex-wrap gap-2">
              {MORGUE_TYPES.map((k) => (
                <button key={k} type="button" onClick={() => setType(k)} aria-pressed={type === k} className={choiceCls(type === k)}>
                  {m.morgue.types[k]}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        {/* La localisation, comme à la déclaration d'un incident : la cascade, puis un point sur la carte. */}
        <LocationCascade value={loc} onChange={(next) => { setLoc(next); setPin(null); }} />
        <div className="h-56 overflow-hidden rounded-xl border border-line">
          <LocationPreviewMap value={apercu} onPick={setPin} labels={{ hint: m.morgue.a_map_hint, full: m.morgue.a_map_full, exit: m.morgue.a_map_exit }} />
        </div>
        {pin && <p className="-mt-2 font-mono text-xs text-fg-2">{pin[1].toFixed(4)}, {pin[0].toFixed(4)}</p>}
        <label className="block">
          <span className={LABEL}>{m.morgue.a_hospital}</span>
          <select className={FIELD} value={hospitalId} onChange={(e) => setHospitalId(e.target.value)}>
            <option value="">{m.morgue.a_hospital_none}</option>
            {candidats.map((h) => (
              <option key={h.id} value={h.id}>{h.nom} · {h.ville}</option>
            ))}
          </select>
          <span className={`${HINT} block`}>{m.morgue.a_hospital_hint}</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className={LABEL}>{m.morgue.d_capacity}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={1} inputMode="numeric" value={capacity} onChange={(e) => setCapacity(Math.max(1, parseInt(e.target.value, 10) || 1))} />
          </label>
          <label className="block">
            <span className={LABEL}>{m.morgue.d_staff}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" value={staff} onChange={(e) => setStaff(Math.max(0, parseInt(e.target.value, 10) || 0))} />
          </label>
        </div>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose}>{m.resp.cancel}</button>
          <button type="submit" className="btn-primaire cible-tactile text-sm" disabled={busy || !canSubmit}>
            {busy ? m.resp.saving : m.morgue.add_btn}
          </button>
        </div>
      </form>
    </Modal>
  );
}
