"use client";

// ============================================================================
// IRIS — identifier un corps, au fil des jours
//
// Rien n'est imposé : la préliminaire du terrain (ou ce que l'hôpital a dit) se
// complète au fur et à mesure. Chaque enregistrement ne porte que ce qui a
// changé, est signé par le mot de passe du compte et se retrouve dans
// l'historique. Valider l'identité est un choix explicite, réservé au
// responsable de la morgue fixe, qui note l'autorité signataire (ADR 0050).
// ============================================================================

import { useId, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep } from "@/components/console";
import { AuthorityFields } from "@/components/morgue/AuthorityFields";
import { BodySummary } from "@/components/morgue/BodySummary";
import { IdentityFields, identityDraftOf, type IdentityDraft } from "@/components/morgue/IdentityFields";
import { SignatureField } from "@/components/morgue/SignatureField";
import { useSignedUpdate } from "@/components/morgue/useSignedUpdate";
import { Pill } from "@/components/ui/Pill";
import { tpl } from "@/lib/i18n/format";
import { identificationSteps, recordPatch } from "@/lib/morgue";
import { useArgos, useModules } from "@/lib/store";
import type { DviStatus, IdAuthority, IdMethod, MortuaryRecord } from "@/lib/types";
import { ID_METHOD_ORDER, missingFields, personName, toLocalInput } from "@/lib/victims";

export function IdentifyModal({ record, validates, onClose, onDone }: { record: MortuaryRecord; validates: boolean; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const b = m.pertes.body;
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const sessionUser = useArgos((s) => s.sessionUser);
  const [identity, setIdentity] = useState<IdentityDraft>(() => identityDraftOf(record));
  const [deathAt, setDeathAt] = useState(toLocalInput(record.deathAt));
  const [method, setMethod] = useState<IdMethod | "">(record.idMethod ?? "");
  const [identifiedAt, setIdentifiedAt] = useState(toLocalInput(record.identifiedAt));
  const [identifiedBy, setIdentifiedBy] = useState(record.identifiedBy ?? "");
  const [note, setNote] = useState(record.note ?? "");
  const [authority, setAuthority] = useState<IdAuthority | "">(record.idAuthority ?? "");
  const [authorityRef, setAuthorityRef] = useState(record.idAuthorityRef ?? "");
  const [status, setStatus] = useState<DviStatus>(record.status);
  const { send, busy, error, signature, signed } = useSignedUpdate(record);

  const name = personName({ lastName: identity.lastName, firstName: identity.firstName });
  const patch = recordPatch(record, { identity, deathAt, method, identifiedAt, identifiedBy, note, authority, authorityRef, status });
  const settled = status === "identified";
  const validating = settled && record.status !== "identified";
  const steps = identificationSteps(record.status, validates);
  const missing = missingFields(record);
  const missingLabel: Record<(typeof missing)[number], string> = {
    name: m.victims.f_name, cni: m.victims.f_cni, sex: m.resp.g_sex, age: m.victims.f_age, deathAt: m.victims.death_at, method: m.morgue.id_method,
  };

  const submit = async () => {
    if (!(await send(patch))) return;
    showToast(validating ? b.validated : m.morgue.id_saved);
    onDone();
  };

  return (
    <ComposerModal
      title={validates ? m.morgue.identify : m.morgue.edit_title}
      eyebrow={tpl(b.identify_eyebrow, { name: record.reference })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={validating ? b.submit_validate : b.submit_save}
      busy={busy}
      error={error}
      checks={[
        { key: "change", label: b.check_change, ok: Object.keys(patch).length > 0 },
        ...(settled ? [{ key: "name", label: b.check_name, ok: !!name || !!record.identifiedAs }] : []),
        ...(validating ? [{ key: "authority", label: b.check_authority, ok: authority !== "" }] : []),
        { key: "sign", label: m.poste.body.check_sign, ok: signed },
      ]}
      preview={
        <BodySummary
          record={record}
          title={name ?? undefined}
          status={status}
          facts={[
            ...(method ? [{ label: m.morgue.id_method, value: m.morgue.id_methods[method] }] : []),
            ...(settled && authority ? [{ label: b.authority, value: b.authorities[authority] }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={b.step_who} hint={b.step_who_hint} done={!!name}>
        {missing.length > 0 && (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-fg-2">
            {m.morgue.id_to_confirm}
            {missing.map((k) => <Pill key={k} tone="amber" label={missingLabel[k]} size="sm" />)}
          </p>
        )}
        <IdentityFields value={identity} onChange={setIdentity} disabled={busy} />
        <div>
          <label htmlFor={`${uid}-death`} className={COMPOSE_LABEL}>{m.victims.death_at}</label>
          <input id={`${uid}-death`} type="datetime-local" className={COMPOSE_INPUT} value={deathAt} onChange={(e) => setDeathAt(e.target.value)} />
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={b.step_how} done={method !== ""}>
        <ChoiceTiles<IdMethod> label={m.morgue.id_method} compact value={method} onChange={setMethod} tiles={ID_METHOD_ORDER.map((k) => ({ value: k, title: m.morgue.id_methods[k] }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-at`} className={COMPOSE_LABEL}>{m.morgue.id_at}</label>
            <input id={`${uid}-at`} type="datetime-local" className={COMPOSE_INPUT} value={identifiedAt} onChange={(e) => setIdentifiedAt(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${uid}-by`} className={COMPOSE_LABEL}>{m.morgue.id_by}</label>
            <input id={`${uid}-by`} dir="auto" maxLength={120} className={COMPOSE_INPUT} placeholder={sessionUser?.matricule ?? ""} value={identifiedBy} onChange={(e) => setIdentifiedBy(e.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor={`${uid}-note`} className={COMPOSE_LABEL}>{m.pertes.person.note}</label>
          <input id={`${uid}-note`} dir="auto" maxLength={500} className={COMPOSE_INPUT} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </ComposerStep>
      <ComposerStep index={3} title={b.step_state} hint={validates ? b.authority_hint : b.step_state_waits} done={status !== record.status || record.status === "identified"}>
        <ChoiceTiles<DviStatus> label={b.step_state} hideLabel compact columns="grid-cols-1 sm:grid-cols-3" value={status} onChange={setStatus} tiles={steps.map((s) => ({ value: s, title: m.resp.dvi_status[s] }))} />
        {settled && <AuthorityFields authority={authority} reference={authorityRef} onAuthority={setAuthority} onReference={setAuthorityRef} />}
      </ComposerStep>
      <ComposerStep index={4} last title={m.poste.body.step_sign} hint={m.poste.body.step_sign_hint} done={signed}>
        <SignatureField {...signature} />
      </ComposerStep>
    </ComposerModal>
  );
}
