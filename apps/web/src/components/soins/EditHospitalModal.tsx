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

import { useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ComposerModal, ComposerStep, ComposerSummary, Delta, Stepper, loadSignal } from "@/components/console";
import { useSave } from "@/components/console/useSave";
import { hospitalChangeBody, hospitalFiguresOf, hospitalFiguresProblem, type HospitalFigures } from "@/lib/soins";
import type { Hospital } from "@/lib/types";

export function EditHospitalModal({ hospital, onClose }: { hospital: Hospital; onClose: () => void }) {
  const m = useModules();
  const s = m.soins;
  const r = m.resp;
  const k = m.console.compose;
  const f = m.fenetres;
  const { n, pct } = useFormat();
  const showToast = useArgos((st) => st.showToast);
  const loadDomain = useArgos((st) => st.loadDomain);
  const [before] = useState<HospitalFigures>(() => hospitalFiguresOf(hospital));
  const [d, setD] = useState<HospitalFigures>(before);
  const { busy, error, clear, save } = useSave();

  const problem = hospitalFiguresProblem(d);
  const change = hospitalChangeBody(hospital, d);
  const load = d.lits > 0 ? Math.round((d.occ / d.lits) * 100) : null;

  const enregistrer = () => {
    if (problem !== null || !change) return;
    void save(() => api.updateHospital(hospital.id, change), () => {
      showToast(tpl(s.saved_hospital, { name: hospital.nom }));
      void loadDomain();
      onClose();
    });
  };
  const count = (key: keyof HospitalFigures, label: string, step = 1, min = 0) => (
    <Stepper label={label} value={d[key]} min={min} step={step} onChange={(v) => { clear(); setD((cur) => ({ ...cur, [key]: v })); }} />
  );
  const row = (key: keyof HospitalFigures, label: string) => ({ label, value: <Delta from={n(before[key])} to={n(d[key])} /> });

  return (
    <ComposerModal
      title={tpl(f.edit_title, { what: s.edit_hospital, name: hospital.nom })}
      eyebrow={f.eb.hospital}
      size="2xl"
      onClose={onClose}
      onSubmit={enregistrer}
      submitLabel={m.capacite.roster.save}
      busy={busy}
      error={error}
      checks={[
        { key: "beds", label: f.ck.beds, ok: d.lits > 0 },
        { key: "occ", label: f.ck.occupied, ok: d.occ <= d.lits },
        { key: "icu", label: f.ck.icu, ok: d.reaOcc <= d.rea },
        { key: "change", label: k.check_change, ok: change !== null },
      ]}
      previewHint={s.edit_hospital_hint}
      preview={
        <ComposerSummary
          code={hospital.id}
          title={hospital.nom}
          facts={[
            { label: f.occupancy, value: load === null ? "—" : pct(load), signal: load === null ? undefined : loadSignal(load) },
            row("lits", r.f_beds),
            row("occ", r.f_occ),
            row("rea", r.f_icu),
            row("reaOcc", r.f_icu_occ),
            row("staff", r.f_staff),
            row("amb", r.f_amb),
            row("heli", r.f_heli),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={s.g_beds} hint={f.hint.beds} done={d.lits > 0 && d.occ <= d.lits}>
        <div className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2">
          {count("lits", r.f_beds, 10, 1)}
          {count("occ", r.f_occ, 5)}
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={s.g_icu} hint={f.hint.icu} done={d.reaOcc <= d.rea}>
        <div className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2">
          {count("rea", r.f_icu)}
          {count("reaOcc", r.f_icu_occ)}
        </div>
      </ComposerStep>
      <ComposerStep index={3} last title={s.g_means} hint={k.s_means_hint} done>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          {count("staff", r.f_staff, 10)}
          {count("amb", r.f_amb)}
          {count("heli", r.f_heli)}
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
