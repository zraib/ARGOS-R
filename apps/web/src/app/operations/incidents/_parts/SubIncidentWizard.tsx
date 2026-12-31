"use client";

import { useId, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { useCan } from "@/lib/usePermissions";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { UI_ICONS } from "@/lib/icons";
import { sevBadge, subTypeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import type { Incident, Severity } from "@/lib/types";
import { assignableSides, sideOfUnit } from "@/lib/sides";
import { SEVS } from "@/app/operations/incidents/_parts/shared";
import { apiOutcome, failureMessage } from "@/components/incidents/apiResult";
import { StepRegion } from "@/components/incidents/wizard/StepRegion";
import { Stepper } from "@/components/incidents/wizard/Stepper";
import { choiceCls, fieldCls, footerCls, hintCls, labelCls, sectionCls } from "@/components/incidents/wizard/styles";


/**
 * Modale SÉPARÉE d'ajout d'un sous-incident : assistant en 3 étapes (mêmes
 * rubriques qu'un incident principal). Rendue au niveau de la page, en frère de
 * la modale de détails — jamais imbriquée dedans.
 */
export function SubIncidentWizard({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const t = useDict();
  const op = useModules().operations;
  const wz = op.wizard;
  const lang = useArgos((s) => s.lang);
  const subCatalog = useArgos((s) => s.subCatalog);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);

  // Sous-types suggérés pour le type d'incident parent, « Autre » toujours en fin.
  const suggested = subCatalog.byParent[incident.type] ?? [];
  const options = useMemo(() => {
    const ids = [...suggested, ...(suggested.includes("other") ? [] : ["other"])];
    return ids
      .map((id) => ({ value: id, label: subTypeLabel(id, subCatalog.types, lang) }))
      .filter((o) => o.label);
  }, [suggested, subCatalog.types, lang]);

  // Chaque côté affecte ses unités : le COIA et le PC FAR les militaires, le PC opérationnel les civiles.
  const role = useArgos((s) => s.role);
  const mayAssign = useCan("assignments:create");
  const sides = useMemo(() => (mayAssign ? assignableSides(role) : []), [mayAssign, role]);
  const [type, setType] = useState("");
  const [sev, setSev] = useState<Severity>("medium");
  const [note, setNote] = useState("");
  // Coordonnées pré-remplies avec celles de l'incident parent (modifiables).
  const [lat, setLat] = useState(incident.ll[1].toFixed(4));
  const [lng, setLng] = useState(incident.ll[0].toFixed(4));
  const [dead, setDead] = useState("");
  const [injured, setInjured] = useState("");
  const [missing, setMissing] = useState("");
  const [selUnits, setSelUnits] = useState<string[]>([]);
  const [selHosps, setSelHosps] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1); // 1 type/gravité · 2 localisation · 3 victimes & moyens

  const toggle = (setter: (fn: (a: string[]) => string[]) => void, id: string) =>
    setter((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  const submit = async () => {
    if (!type || busy) return;
    setBusy(true);
    try {
      const latN = parseFloat(lat), lngN = parseFloat(lng);
      const d = parseInt(dead, 10) || 0, inj = parseInt(injured, 10) || 0, mis = parseInt(missing, 10) || 0;
      const hasCasualties = d > 0 || inj > 0 || mis > 0;
      const hasResp = selUnits.length > 0 || selHosps.length > 0;
      const outcome = await apiOutcome(
        api.addSubIncident(incident.id, {
          type,
          sev,
          note: note.trim() || undefined,
          ll: Number.isFinite(latN) && Number.isFinite(lngN) ? [lngN, latN] : undefined,
          casualties: hasCasualties ? { dead: d, injured: inj, missing: mis } : undefined,
          responders: hasResp ? { units: selUnits, hospitals: selHosps } : undefined,
        }),
      );
      if (outcome !== "ok") {
        // Refus ou panne : la fenêtre reste ouverte avec la saisie intacte. Rien n'a été rattaché.
        showToast(`${failureMessage(op.failure, outcome, t.si_add)} ${op.failure.kept}`);
        return;
      }
      await loadDomain();
      showToast(t.si_added);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  // Un libellé par étape, dans l'ordre : type et gravité, localisation, victimes et moyens.
  const stepLabels = [t.si_type, t.wz2, t.wz3];

  const uid = useId();
  const chip = (on: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md border px-2 py-2 text-xs font-medium transition-colors max-lg:min-h-[44px] lg:py-1 ${
      on ? "border-accent bg-accent-fill/15 text-fg" : "border-line bg-surface-2 text-fg-2 hover:border-accent/60 hover:text-fg"
    }`;
  const tick = (on: boolean) => (on ? <Icon path={UI_ICONS.check} size={11} strokeWidth={3} className="text-accent" /> : null);
  const count = (id: string, label: string, value: string, set: (v: string) => void) => (
    <div>
      <label htmlFor={`${uid}-${id}`} className={labelCls}>{label}</label>
      <input id={`${uid}-${id}`} className={fieldCls} type="number" inputMode="numeric" min="0" placeholder="0" value={value} onChange={(e) => set(e.target.value)} />
    </div>
  );

  return (
    <Modal open title={`${t.si_add} — ${incident.id}`} onClose={onClose} size="lg">
      <div className="flex flex-col gap-5">
        <Stepper steps={stepLabels} step={step} />

        <StepRegion step={step} label={tpl(wz.step_named, { n: step, total: stepLabels.length, label: stepLabels[step - 1] })}>
          {/* Étape 1 — type & gravité + précision */}
          {step === 1 && (
            <div className="flex flex-col gap-4">
              <fieldset>
                <legend className={labelCls}>{t.si_type}</legend>
                {/* Tuiles compactes : deux colonnes tiennent à 375 px, trois dès sm. */}
                <div className="grid max-h-[36dvh] grid-cols-2 gap-2 overflow-y-auto p-0.5 sm:grid-cols-3">
                  {options.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={type === o.value}
                      onClick={() => setType(o.value)}
                      className={`${choiceCls(type === o.value)} px-3 py-3 text-start leading-tight`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className={labelCls}>{t.col_sev}</legend>
                <div className="grid grid-cols-3 gap-2">
                  {SEVS.map((s) => (
                    <button key={s} type="button" aria-pressed={sev === s} onClick={() => setSev(s)} className={choiceCls(sev === s)}>
                      {sevBadge(s, t).label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div>
                <label htmlFor={`${uid}-note`} className={labelCls}>{t.si_note}</label>
                <input id={`${uid}-note`} dir="auto" className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>
          )}

          {/* Étape 2 — localisation (pré-remplie depuis l'incident parent) */}
          {step === 2 && (
            <div className="flex flex-col gap-3">
              <p className={hintCls}>{t.si_loc_hint}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={`${uid}-lat`} className={labelCls}>{t.wz_lat}</label>
                  <input id={`${uid}-lat`} className={`${fieldCls} font-mono`} type="number" inputMode="decimal" step="0.0001" value={lat} onChange={(e) => setLat(e.target.value)} />
                </div>
                <div>
                  <label htmlFor={`${uid}-lng`} className={labelCls}>{t.wz_lng}</label>
                  <input id={`${uid}-lng`} className={`${fieldCls} font-mono`} type="number" inputMode="decimal" step="0.0001" value={lng} onChange={(e) => setLng(e.target.value)} />
                </div>
              </div>
              <dl className="flex flex-wrap items-baseline gap-x-2 rounded-lg bg-surface-2 px-3 py-2 text-xs">
                <dt className="text-fg-3">{t.f_coords}</dt>
                <dd className="font-mono text-fg-2"><bdi dir="ltr">{lat || "—"}, {lng || "—"}</bdi></dd>
              </dl>
            </div>
          )}

          {/* Étape 3 — victimes & moyens */}
          {step === 3 && (
            <div className="flex flex-col gap-5">
              <fieldset>
                <legend className={sectionCls}>
                  {t.wz_casualties} <span className="normal-case tracking-normal">({t.si_optional})</span>
                </legend>
                <div className="grid grid-cols-3 gap-2">
                  {count("dead", t.wz_dead, dead, setDead)}
                  {count("injured", t.wz_injured, injured, setInjured)}
                  {count("missing", t.wz_missing, missing, setMissing)}
                </div>
              </fieldset>
              <fieldset>
                <legend className={sectionCls}>{t.lg_units}</legend>
                {sides.length < 2 && <p className={`mb-2 ${hintCls}`}>{wz.units_by_command_sub}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {units.filter((u) => sides.includes(sideOfUnit(u))).map((u) => (
                    <button key={u.id} type="button" aria-pressed={selUnits.includes(u.id)} className={chip(selUnits.includes(u.id))} onClick={() => toggle(setSelUnits, u.id)}>
                      {tick(selUnits.includes(u.id))}
                      {u.nom}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className={sectionCls}>{t.lg_hosp}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {hospitals.map((h) => (
                    <button key={h.id} type="button" aria-pressed={selHosps.includes(h.id)} className={chip(selHosps.includes(h.id))} onClick={() => toggle(setSelHosps, h.id)}>
                      {tick(selHosps.includes(h.id))}
                      {h.nom}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
        </StepRegion>

        {/* Navigation de l'assistant : la raison d'un « Suivant » éteint est dite, pas devinée. */}
        <div className={footerCls}>
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={() => (step > 1 ? setStep(step - 1) : onClose())}>
            {step > 1 ? t.prev : t.cancel}
          </button>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {step === 1 && !type && <p className={hintCls}>{wz.need_subtype}</p>}
            {step < 3 ? (
              <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm" onClick={() => setStep(step + 1)} disabled={step === 1 && !type}>{t.next}</button>
            ) : (
              <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm" onClick={() => void submit()} disabled={!type || busy} aria-busy={busy}>{t.si_add}</button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
