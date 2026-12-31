"use client";

// ============================================================================
// IRIS — faire avancer un dossier : étape, prélèvements, remise à la famille
//
// Chaque enregistrement est signé du mot de passe du compte (chaîne de garde).
// Une morgue mobile ne fait que les prélèvements : l'identité et la remise à
// la famille reviennent à une morgue fixe (le serveur le refuse aussi).
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Pill } from "@/components/ui/Pill";
import { ChipPicker, ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { DVI_TONES } from "@/components/responsibility/Shared";
import { SignatureField } from "@/components/morgue/SignatureField";
import { personName } from "@/lib/victims";
import { DVI_SAMPLES, type DviSample, type DviStatus, type MortuaryRecord } from "@/lib/types";

/** Étapes atteignables — miroir de `dvi.rules.ts` côté API. */
const NEXT: Record<DviStatus, readonly DviStatus[]> = {
  unidentified: ["in_progress", "identified"],
  in_progress: ["identified", "unidentified"],
  identified: ["released", "in_progress"],
  released: [],
};

export function FollowBodyModal({ record, mobile, onClose, onDone }: { record: MortuaryRecord; mobile: boolean; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const b = m.poste.body;
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const known = record.identifiedAs ?? personName(record) ?? "";
  const [status, setStatus] = useState<DviStatus>(record.status);
  const [samples, setSamples] = useState<DviSample[]>(record.samples);
  const [identity, setIdentity] = useState(known);
  const [releasedTo, setReleasedTo] = useState(record.releasedTo ?? "");
  const [password, setPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const settled = status === "identified" || status === "released";
  const changed =
    status !== record.status ||
    samples.length !== record.samples.length || samples.some((s) => !record.samples.includes(s)) ||
    (settled && identity.trim() !== known) ||
    (status === "released" && releasedTo.trim() !== (record.releasedTo ?? ""));

  const submit = async () => {
    setBusy(true);
    setError(null);
    setPwError(null);
    const res = await api
      .updateMortuaryRecord(record.mid, record.id, {
        ...(status !== record.status ? { status } : {}),
        samples,
        ...(settled && identity.trim() ? { identifiedAs: identity.trim() } : {}),
        ...(status === "released" && releasedTo.trim() ? { releasedTo: releasedTo.trim() } : {}),
        password,
      })
      .catch(() => null);
    setBusy(false);
    const code = res?.response?.status;
    if (!res || res.error) {
      const message = (res?.error as { message?: unknown } | undefined)?.message;
      if (code === 403) setPwError(m.morgue.pw_wrong);
      else setError(code === 409 && typeof message === "string" ? message : m.resp.err_denied);
      return;
    }
    showToast(m.resp.g_record_saved);
    onDone();
  };

  const label = (s: DviStatus) => m.resp.dvi_status[s];
  let step = 0;
  return (
    <ComposerModal
      title={`${m.resp.g_record} ${record.reference}`}
      eyebrow={b.follow_eyebrow.replace("{name}", record.reference)}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={m.resp.save}
      busy={busy}
      error={error}
      checks={[
        { key: "change", label: b.check_status, ok: changed },
        ...(settled ? [{ key: "identity", label: b.check_identity, ok: identity.trim() !== "" }] : []),
        ...(status === "released" ? [{ key: "to", label: b.check_released, ok: releasedTo.trim() !== "" }] : []),
        { key: "sign", label: b.check_sign, ok: password !== "" },
      ]}
      preview={
        <ComposerSummary
          code={record.reference}
          title={(settled && identity.trim()) || known || m.victims.unidentified}
          marks={<Pill tone={DVI_TONES[status]} label={label(status)} size="sm" />}
          facts={[
            { label: b.step_samples, value: samples.length > 0 ? samples.map((s) => m.resp.dvi_sample[s]).join(", ") : b.samples_none },
            ...(status === "released" ? [{ label: m.resp.g_released_field, value: <span dir="auto">{releasedTo.trim() || "—"}</span> }] : []),
          ]}
        />
      }
    >
      {!mobile && (
        <ComposerStep index={++step} title={b.step_status} done={status !== record.status}>
          <ChoiceTiles<DviStatus>
            label={b.step_status}
            hideLabel
            compact
            columns="grid-cols-1 sm:grid-cols-3"
            value={status}
            onChange={setStatus}
            tiles={[record.status, ...NEXT[record.status]].map((s) => ({ value: s, title: label(s) }))}
          />
          {settled && (
            <div>
              <label htmlFor={`${uid}-id`} className={COMPOSE_LABEL}>{m.resp.g_identity}</label>
              <input id={`${uid}-id`} dir="auto" className={COMPOSE_INPUT} placeholder={m.resp.g_identity_ph} value={identity} onChange={(e) => setIdentity(e.target.value)} />
            </div>
          )}
        </ComposerStep>
      )}
      <ComposerStep index={++step} title={b.step_samples} hint={mobile ? b.mobile_hint : b.step_samples_hint} done={samples.length > 0}>
        <ChipPicker legend={m.resp.g_samples} options={DVI_SAMPLES.map((s) => ({ value: s, label: m.resp.dvi_sample[s] }))} value={samples} onChange={setSamples} />
      </ComposerStep>
      {status === "released" && (
        <ComposerStep index={++step} title={b.step_release} hint={m.resp.g_released_hint} done={releasedTo.trim() !== ""}>
          <div>
            <label htmlFor={`${uid}-to`} className={COMPOSE_LABEL}>{m.resp.g_released_field}</label>
            <input id={`${uid}-to`} dir="auto" className={COMPOSE_INPUT} placeholder={m.resp.g_released_ph} value={releasedTo} onChange={(e) => setReleasedTo(e.target.value)} />
          </div>
        </ComposerStep>
      )}
      <ComposerStep index={++step} last title={b.step_sign} hint={b.step_sign_hint} done={password !== ""}>
        <SignatureField value={password} onChange={(v) => { setPassword(v); setPwError(null); }} error={pwError} disabled={busy} />
      </ComposerStep>
    </ComposerModal>
  );
}
