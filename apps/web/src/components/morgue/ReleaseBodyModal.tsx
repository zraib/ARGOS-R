"use client";

import { useId, useState } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep } from "@/components/console";
import { AuthorityFields } from "@/components/morgue/AuthorityFields";
import { BodySummary } from "@/components/morgue/BodySummary";
import { SignatureField } from "@/components/morgue/SignatureField";
import { useSignedUpdate } from "@/components/morgue/useSignedUpdate";
import { tpl } from "@/lib/i18n/format";
import { useArgos, useModules } from "@/lib/store";
import type { IdAuthority, MortuaryRecord } from "@/lib/types";

/** Remettre un corps identifié à la famille : le dossier se clôt et ne se modifie plus. */
export function ReleaseBodyModal({ record, onClose, onDone }: { record: MortuaryRecord; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const b = m.pertes.body;
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const [releasedTo, setReleasedTo] = useState(record.releasedTo ?? "");
  // Un corps identifié avant que l'autorité soit demandée : on la note avant de le remettre.
  const [authority, setAuthority] = useState<IdAuthority | "">(record.idAuthority ?? "");
  const [authorityRef, setAuthorityRef] = useState(record.idAuthorityRef ?? "");
  const unsigned = !record.idAuthority;
  const { send, busy, error, signature, signed } = useSignedUpdate(record);
  const to = releasedTo.trim();

  const submit = async () => {
    if (!(await send({ status: "released", releasedTo: to, ...(unsigned && authority ? { idAuthority: authority, idAuthorityRef: authorityRef.trim() || undefined } : {}) }))) return;
    showToast(b.released);
    onDone();
  };

  const shownAuthority = record.idAuthority ?? authority;
  let step = 0;
  return (
    <ComposerModal
      title={b.release}
      eyebrow={tpl(b.release_eyebrow, { name: record.reference })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={b.submit_release}
      busy={busy}
      error={error}
      previewHint={m.resp.g_released_hint}
      checks={[
        ...(unsigned ? [{ key: "authority", label: b.check_authority, ok: authority !== "" }] : []),
        { key: "to", label: m.poste.body.check_released, ok: to !== "" },
        { key: "sign", label: m.poste.body.check_sign, ok: signed },
      ]}
      preview={
        <BodySummary
          record={record}
          status="released"
          facts={[
            { label: m.resp.g_released_field, value: <span dir="auto">{to || "—"}</span> },
            ...(shownAuthority ? [{ label: b.authority, value: b.authorities[shownAuthority] }] : []),
          ]}
        />
      }
    >
      {unsigned && (
        <ComposerStep index={++step} title={b.authority} hint={b.authority_hint} done={authority !== ""}>
          <AuthorityFields authority={authority} reference={authorityRef} onAuthority={setAuthority} onReference={setAuthorityRef} />
        </ComposerStep>
      )}
      <ComposerStep index={++step} title={b.step_to} hint={m.resp.g_released_hint} done={to !== ""}>
        <div>
          <label htmlFor={`${uid}-to`} className={COMPOSE_LABEL}>{m.resp.g_released_field}</label>
          <input id={`${uid}-to`} dir="auto" maxLength={160} className={COMPOSE_INPUT} placeholder={m.resp.g_released_ph} value={releasedTo} onChange={(e) => setReleasedTo(e.target.value)} />
        </div>
      </ComposerStep>
      <ComposerStep index={++step} last title={m.poste.body.step_sign} hint={m.poste.body.step_sign_hint} done={signed}>
        <SignatureField {...signature} />
      </ComposerStep>
    </ComposerModal>
  );
}
