"use client";

import { useId } from "react";
import { tpl } from "@/lib/i18n/format";
import { useDict, useModules, type ArgosState } from "@/lib/store";
import type { NrbcRelease, NrbcSpill, WizardForm } from "@/lib/incidents/wizard";
import type { Lang, NrbcFamily } from "@/lib/types";
import { choiceCls, fieldCls, labelCls, sectionCls } from "./styles";

type Substance = ArgosState["nrbcSubstances"][number];

/**
 * Volet NRBC — visible uniquement pour le type dédié. La famille pilote le
 * reste : substance, ampleur et rejet n'existent qu'en chimique.
 */
export function NrbcSection({
  form,
  lang,
  substances,
  onChange,
}: {
  form: Pick<WizardForm, "nrbcFamily" | "nrbcSubstance" | "nrbcSpill" | "nrbcRelease">;
  lang: Lang;
  substances: Substance[];
  onChange: (p: Partial<WizardForm>) => void;
}) {
  const t = useDict();
  const wz = useModules().operations.wizard;
  const uid = useId();
  const familles: [NrbcFamily, string][] = [
    ["N", t.nrbc_fam_n],
    ["R", t.nrbc_fam_r],
    ["B", t.nrbc_fam_b],
    ["C", t.nrbc_fam_c],
  ];
  const ampleurs: [NrbcSpill, string][] = [
    ["small", t.nrbc_spill_small],
    ["large", t.nrbc_spill_large],
  ];
  const rejets: [NrbcRelease, string][] = [
    ["instant", t.nrbc_release_instant],
    ["continuous", t.nrbc_release_continuous],
  ];
  const sel = substances.find((s) => s.id === form.nrbcSubstance);
  return (
    <section className="rounded-xl border border-line bg-surface-2 p-3">
      <h3 className={sectionCls}>{t.nrbc_section}</h3>
      <fieldset>
        <legend className={labelCls}>{t.nrbc_family}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {familles.map(([fam, label]) => (
            <button key={fam} type="button" aria-pressed={form.nrbcFamily === fam} onClick={() => onChange({ nrbcFamily: fam })} className={`flex flex-col items-center ${choiceCls(form.nrbcFamily === fam)}`}>
              <span className="text-base font-bold" aria-hidden>{fam}</span>
              <span className="text-center text-[11px] leading-tight">{label}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {form.nrbcFamily === "C" && (
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor={`${uid}-sub`} className={labelCls}>{t.nrbc_substance}</label>
            <select id={`${uid}-sub`} className={fieldCls} value={form.nrbcSubstance} onChange={(e) => onChange({ nrbcSubstance: e.target.value })}>
              <option value="">{t.nrbc_substance_none}</option>
              {substances.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.un ? tpl(wz.substance_option, { name: s.labels[lang], un: s.un }) : s.labels[lang]}
                </option>
              ))}
            </select>
            {sel && !sel.ergVerified && <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">{t.nrbc_unverified}</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <fieldset>
              <legend className={labelCls}>{t.nrbc_spill}</legend>
              <div className="grid grid-cols-2 gap-2">
                {ampleurs.map(([v, label]) => (
                  <button key={v} type="button" aria-pressed={form.nrbcSpill === v} onClick={() => onChange({ nrbcSpill: v })} className={choiceCls(form.nrbcSpill === v)}>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className={labelCls}>{t.nrbc_release}</legend>
              <div className="grid grid-cols-2 gap-2">
                {rejets.map(([v, label]) => (
                  <button key={v} type="button" aria-pressed={form.nrbcRelease === v} onClick={() => onChange({ nrbcRelease: v })} className={choiceCls(form.nrbcRelease === v)}>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        </div>
      )}
    </section>
  );
}
