"use client";

// ============================================================================
// IRIS — modifier les chiffres déclarés d'un établissement de santé
//
// La route du serveur (`PATCH /hospitals/:id`) ne tient que les chiffres :
// lits armés et occupés, réanimation, effectif et flotte déclarés. Le nom, la
// catégorie et l'adresse viennent du référentiel national et ne se modifient
// pas ici. On n'envoie que ce qui change ; un responsable d'établissement ne
// modifie que le sien (le serveur le vérifie de nouveau).
// ============================================================================

import { useId, useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { hospitalChangeBody, hospitalFiguresOf, hospitalFiguresProblem, type HospitalFigures } from "@/lib/soins";
import { failureOf, messageOf } from "@/lib/store/slices/roster";
import { registresFailure } from "@/components/registres/RegistresParts";
import type { Hospital } from "@/lib/types";

export function EditHospitalModal({ hospital, onClose }: { hospital: Hospital; onClose: () => void }) {
  const m = useModules();
  const s = m.soins;
  const r = m.resp;
  const t = useDict();
  const uid = useId();
  const showToast = useArgos((st) => st.showToast);
  const loadDomain = useArgos((st) => st.loadDomain);
  const [f, setF] = useState<HospitalFigures>(() => hospitalFiguresOf(hospital));
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const problem = hospitalFiguresProblem(f);
  const change = hospitalChangeBody(hospital, f);
  const pret = problem === null && change !== null;
  const indice = problem === "beds" ? s.err_beds : problem === "occ" ? r.err_occ : problem === "rea" ? r.err_rea : change === null ? m.capacite.roster.unchanged : null;

  const set = (k: keyof HospitalFigures) => (v: string) => {
    setErreur(null);
    setF((cur) => ({ ...cur, [k]: Math.max(0, Math.floor(Number(v) || 0)) }));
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
      const res = await api.updateHospital(hospital.id, change);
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
    showToast(tpl(s.saved_hospital, { name: hospital.nom }));
    void loadDomain();
    onClose();
  };

  // Trois groupes qui se lisent ensemble : un total et ce qui en est occupé.
  const groups: { title: string; fields: [keyof HospitalFigures, string][] }[] = [
    { title: s.g_beds, fields: [["lits", r.f_beds], ["occ", r.f_occ]] },
    { title: s.g_icu, fields: [["rea", r.f_icu], ["reaOcc", r.f_icu_occ]] },
    { title: s.g_means, fields: [["staff", r.f_staff], ["amb", r.f_amb], ["heli", r.f_heli]] },
  ];

  return (
    <Modal open title={s.edit_hospital} onClose={fermer} size="md">
      <form className="flex flex-col gap-4" onSubmit={(e) => void enregistrer(e)} noValidate>
        <p className="text-sm text-fg-2">
          <bdi className="font-semibold text-fg">{hospital.nom}</bdi>
        </p>
        <p className={`${HINT} mt-0`}>{s.edit_hospital_hint}</p>
        {groups.map((g) => (
          <fieldset key={g.title} className="flex flex-col gap-2">
            <legend className="surtitre mb-1.5">{g.title}</legend>
            <div className={`grid gap-3 ${g.fields.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}>
              {g.fields.map(([k, label]) => (
                <div key={k} className="min-w-0">
                  <label htmlFor={`${uid}-${k}`} className={`${LABEL} truncate`} title={label}>{label}</label>
                  <input
                    id={`${uid}-${k}`}
                    className={`${FIELD} tabular-nums`}
                    type="number"
                    min={k === "lits" ? 1 : 0}
                    inputMode="numeric"
                    dir="ltr"
                    value={f[k]}
                    aria-invalid={(problem === "beds" && k === "lits") || (problem === "occ" && k === "occ") || (problem === "rea" && k === "reaOcc")}
                    onChange={(e) => set(k)(e.target.value)}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        ))}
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
