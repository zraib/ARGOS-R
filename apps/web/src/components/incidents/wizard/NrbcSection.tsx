"use client";

import { ChoiceTiles, SelectField } from "@/components/console";
import { tpl } from "@/lib/i18n/format";
import { useDict, useModules, type ArgosState } from "@/lib/store";
import type { NrbcRelease, NrbcSpill, WizardForm } from "@/lib/incidents/wizard";
import type { Lang, NrbcFamily } from "@/lib/types";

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
    <>
      <ChoiceTiles<NrbcFamily>
        label={t.nrbc_family}
        tiles={familles.map(([value, title]) => ({ value, code: value, title }))}
        value={form.nrbcFamily ?? ""}
        onChange={(nrbcFamily) => onChange({ nrbcFamily })}
      />
      {form.nrbcFamily === "C" && (
        <>
          <SelectField
            label={t.nrbc_substance}
            value={form.nrbcSubstance}
            none={t.nrbc_substance_none}
            onChange={(nrbcSubstance) => onChange({ nrbcSubstance })}
            options={substances.map((s) => ({ value: s.id, label: s.un ? tpl(wz.substance_option, { name: s.labels[lang], un: s.un }) : s.labels[lang] }))}
            hint={sel && !sel.ergVerified && <span className="font-medium text-amber-800 dark:text-amber-400">{t.nrbc_unverified}</span>}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <ChoiceTiles<NrbcSpill> compact columns="grid-cols-2" label={t.nrbc_spill} tiles={ampleurs.map(([value, title]) => ({ value, title }))} value={form.nrbcSpill} onChange={(nrbcSpill) => onChange({ nrbcSpill })} />
            <ChoiceTiles<NrbcRelease> compact columns="grid-cols-2" label={t.nrbc_release} tiles={rejets.map(([value, title]) => ({ value, title }))} value={form.nrbcRelease} onChange={(nrbcRelease) => onChange({ nrbcRelease })} />
          </div>
        </>
      )}
    </>
  );
}
