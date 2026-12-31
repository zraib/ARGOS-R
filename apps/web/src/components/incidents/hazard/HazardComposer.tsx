"use client";

import { useEffect, useState } from "react";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { useSubstance } from "@/components/incidents/hazard/useSubstance";
import { NrbcSection } from "@/components/incidents/wizard/NrbcSection";
import { nrbcFamilyLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { buildNrbc, EMPTY_FORM } from "@/lib/incidents/wizard";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** Dire ce qu'est le danger, ou corriger ce qu'on en a dit : toute l'opération l'apprend (ADR 0065). */
export function HazardComposer({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const t = useDict();
  const m = useModules();
  const { hazard: h, detail } = m.operations;
  const f = useFormat();
  const failure = useCommandFailure();
  const lang = useArgos((s) => s.lang);
  const substances = useArgos((s) => s.nrbcSubstances);
  const ensure = useArgos((s) => s.ensureNrbcSubstances);
  const identify = useArgos((s) => s.identifyHazard);
  const showToast = useArgos((s) => s.showToast);
  useEffect(() => {
    void ensure();
  }, [ensure]);

  const was = incident.nrbc;
  const [form, setForm] = useState({
    nrbcFamily: was?.family ?? null,
    nrbcSubstance: was?.substanceId ?? "",
    nrbcSpill: was?.spill ?? EMPTY_FORM.nrbcSpill,
    nrbcRelease: was?.release ?? EMPTY_FORM.nrbcRelease,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const said = buildNrbc({ ...EMPTY_FORM, ...form, type: "nrbc" });
  const same = !!said && !!was && (["family", "substanceId", "spill", "release"] as const).every((k) => said[k] === was[k]);
  const { substance, distances } = useSubstance(said);
  const chemical = form.nrbcFamily === "C";

  const submit = async () => {
    if (!said || busy) return;
    setBusy(true);
    setError(null);
    const res = await identify(incident.id, said);
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    showToast(h.saved);
    onClose();
  };

  return (
    <ComposerModal
      title={was ? h.title_correct : h.title_identify}
      eyebrow={tpl(h.eyebrow, { id: incident.id })}
      size="xl"
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={was ? h.submit_correct : h.submit_identify}
      busy={busy}
      error={error}
      blocked={same}
      checks={[
        { key: "family", label: t.nrbc_family, ok: said !== undefined },
        ...(chemical ? [{ key: "substance", label: t.nrbc_substance, ok: form.nrbcSubstance !== "", optional: true }] : []),
      ]}
      preview={
        <ComposerSummary
          code={incident.id}
          title={substance?.labels[lang] ?? (form.nrbcFamily ? nrbcFamilyLabel(form.nrbcFamily, t) : "—")}
          facts={[
            { label: t.nrbc_family, value: form.nrbcFamily ? nrbcFamilyLabel(form.nrbcFamily, t) : "—" },
            ...(distances
              ? [
                  { label: t.nrbc_iso, value: tpl(detail.meters, { n: f.n(distances.isolationM) }), signal: "crit" as const },
                  { label: t.nrbc_protect_day, value: tpl(detail.km, { n: f.n(distances.protectDayKm) }) },
                  { label: t.nrbc_protect_night, value: tpl(detail.km, { n: f.n(distances.protectNightKm) }) },
                ]
              : []),
          ]}
        />
      }
      previewHint={h.told}
    >
      <ComposerStep index={1} last title={h.step} hint={h.step_hint} done={said !== undefined}>
        <NrbcSection form={form} lang={lang} substances={substances} onChange={(p) => setForm((now) => ({ ...now, ...p }))} />
      </ComposerStep>
    </ComposerModal>
  );
}
