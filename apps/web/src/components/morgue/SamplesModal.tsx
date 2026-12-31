"use client";

import { useState } from "react";
import { ChipPicker, ComposerModal, ComposerStep } from "@/components/console";
import { BodySummary } from "@/components/morgue/BodySummary";
import { SignatureField } from "@/components/morgue/SignatureField";
import { useSignedUpdate } from "@/components/morgue/useSignedUpdate";
import { tpl } from "@/lib/i18n/format";
import { useArgos, useModules } from "@/lib/store";
import { DVI_SAMPLES, type DviSample, type MortuaryRecord } from "@/lib/types";

/** Les prélèvements faits sur un corps : le geste commun à toutes les morgues, mobile comprise. */
export function SamplesModal({ record, mobile, onClose, onDone }: { record: MortuaryRecord; mobile: boolean; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const b = m.pertes.body;
  const showToast = useArgos((s) => s.showToast);
  const [samples, setSamples] = useState<DviSample[]>(record.samples);
  const { send, busy, error, signature, signed } = useSignedUpdate(record);
  const changed = samples.length !== record.samples.length || samples.some((s) => !record.samples.includes(s));

  const submit = async () => {
    if (!(await send({ samples }))) return;
    showToast(m.resp.g_record_saved);
    onDone();
  };

  return (
    <ComposerModal
      title={b.samples}
      eyebrow={tpl(b.samples_eyebrow, { name: record.reference })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={b.submit_save}
      busy={busy}
      error={error}
      checks={[
        { key: "samples", label: b.check_samples, ok: changed },
        { key: "sign", label: m.poste.body.check_sign, ok: signed },
      ]}
      preview={<BodySummary record={record} facts={[{ label: b.samples, value: samples.length > 0 ? samples.map((s) => m.resp.dvi_sample[s]).join(", ") : m.poste.body.samples_none }]} />}
    >
      <ComposerStep index={1} title={b.samples} hint={mobile ? m.poste.body.mobile_hint : m.poste.body.step_samples_hint} done={samples.length > 0}>
        <ChipPicker legend={b.samples} hideLegend options={DVI_SAMPLES.map((s) => ({ value: s, label: m.resp.dvi_sample[s] }))} value={samples} onChange={setSamples} />
      </ComposerStep>
      <ComposerStep index={2} last title={m.poste.body.step_sign} hint={m.poste.body.step_sign_hint} done={signed}>
        <SignatureField {...signature} />
      </ComposerStep>
    </ComposerModal>
  );
}
