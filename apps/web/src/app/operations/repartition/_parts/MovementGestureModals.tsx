"use client";

// ============================================================================
// IRIS — point de situation et annulation d'un mouvement de transport
//
// Le point de situation dit où est le convoi, combien de temps il lui reste,
// ou ce qui se passe sur la route ; il part de la position du moment et du
// temps restant annoncés, que l'opérateur corrige ou confirme. L'annulation
// clôt le mouvement sans arrivée, motif à l'appui. Dans les deux cas l'auteur
// et l'heure sont ceux du serveur.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { TRANSPORT_LIMITS, reportBody, reportDraftOf, type ReportDraft, type TransportMovement } from "@/lib/transport";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { Route, transportFailureText } from "./MovementParts";

function Summary({ m }: { m: TransportMovement }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3">
      <div dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{m.label}</div>
      <div className="mt-1 text-xs text-fg-2"><Route from={m.origin.label} to={m.destination.label} /></div>
    </div>
  );
}

export function ReportModal({ movement, onClose }: { movement: TransportMovement | null; onClose: () => void }) {
  if (!movement) return null;
  return <ReportForm key={movement.id} m={movement} onClose={onClose} />;
}

function ReportForm({ m, onClose }: { m: TransportMovement; onClose: () => void }) {
  const tr = useModules().conduite.transport;
  const t = useDict();
  const uid = useId();
  const reportTransport = useArgos((s) => s.reportTransport);
  const showToast = useArgos((s) => s.showToast);
  const [draft, setDraft] = useState<ReportDraft>(() => reportDraftOf(m));
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const edit = (patch: Partial<ReportDraft>) => {
    setErreur(null);
    setDraft((d) => ({ ...d, ...patch }));
  };
  const lu = reportBody(draft);
  const problem = "problem" in lu ? lu.problem : null;
  const PROBLEMS = { empty: tr.p_empty, position: tr.p_position, duration: tr.p_duration, too_long: tr.p_too_long } as const;

  const fermer = () => {
    if (!busy) onClose();
  };
  const envoyer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!("body" in lu) || busy) return;
    setBusy(true);
    setErreur(null);
    const r = await reportTransport(m.id, lu.body);
    setBusy(false);
    if (!r.ok) return setErreur(transportFailureText(r, tr));
    showToast(tpl(tr.reported, { id: m.id }));
    onClose();
  };

  return (
    <Modal open title={tpl(tr.report_title, { id: m.id })} onClose={fermer} size="md">
      <form className="flex flex-col gap-4" onSubmit={(e) => void envoyer(e)} noValidate>
        <Summary m={m} />
        <p className="text-xs text-fg-3">{tr.report_hint}</p>
        <fieldset className="min-w-0">
          <legend className={LABEL}>{tr.r_position}</legend>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${uid}-lat`} className="mb-1 block text-xs text-fg-3">{tr.f_lat}</label>
              <input id={`${uid}-lat`} dir="ltr" inputMode="decimal" className={`${FIELD} tabular-nums`} value={draft.lat} autoComplete="off" onChange={(e) => edit({ lat: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`${uid}-lon`} className="mb-1 block text-xs text-fg-3">{tr.f_lon}</label>
              <input id={`${uid}-lon`} dir="ltr" inputMode="decimal" className={`${FIELD} tabular-nums`} value={draft.lon} autoComplete="off" onChange={(e) => edit({ lon: e.target.value })} />
            </div>
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className={LABEL}>{tr.r_remaining}</legend>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${uid}-h`} className="mb-1 block text-xs text-fg-3">{tr.f_hours}</label>
              <input id={`${uid}-h`} dir="ltr" inputMode="numeric" className={`${FIELD} tabular-nums`} value={draft.hours} autoComplete="off" onChange={(e) => edit({ hours: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`${uid}-m`} className="mb-1 block text-xs text-fg-3">{tr.f_minutes}</label>
              <input id={`${uid}-m`} dir="ltr" inputMode="numeric" className={`${FIELD} tabular-nums`} value={draft.minutes} autoComplete="off" onChange={(e) => edit({ minutes: e.target.value })} />
            </div>
          </div>
        </fieldset>
        <div>
          <label htmlFor={`${uid}-note`} className={LABEL}>{tr.f_note}</label>
          <textarea id={`${uid}-note`} dir="auto" className={FIELD} rows={2} value={draft.note} maxLength={TRANSPORT_LIMITS.note} placeholder={tr.r_note_ph} onChange={(e) => edit({ note: e.target.value })} />
        </div>
        {problem && <p className="text-xs text-fg-3">{PROBLEMS[problem]}</p>}
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>{t.cancel}</button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={problem !== null || busy} aria-busy={busy}>{tr.submit_report}</button>
        </div>
      </form>
    </Modal>
  );
}

export function CancelMovementModal({ movement, onClose }: { movement: TransportMovement | null; onClose: () => void }) {
  if (!movement) return null;
  return <CancelForm key={movement.id} m={movement} onClose={onClose} />;
}

function CancelForm({ m, onClose }: { m: TransportMovement; onClose: () => void }) {
  const tr = useModules().conduite.transport;
  const uid = useId();
  const cancelTransport = useArgos((s) => s.cancelTransport);
  const showToast = useArgos((s) => s.showToast);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const motif = reason.trim();
  const ok = motif.length > 0 && motif.length <= TRANSPORT_LIMITS.note;

  const fermer = () => {
    if (!busy) onClose();
  };
  const annuler = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    setErreur(null);
    const r = await cancelTransport(m.id, motif);
    setBusy(false);
    if (!r.ok) return setErreur(transportFailureText(r, tr));
    showToast(tpl(tr.cancelled, { id: m.id }));
    onClose();
  };

  return (
    <Modal open title={tpl(tr.cancel_title, { id: m.id })} onClose={fermer} size="sm">
      <form className="flex flex-col gap-4" onSubmit={(e) => void annuler(e)} noValidate>
        <Summary m={m} />
        <p className="text-xs text-fg-3">{tr.cancel_hint}</p>
        <div>
          <label htmlFor={`${uid}-reason`} className={LABEL}>{tr.cancel_reason}</label>
          <textarea
            id={`${uid}-reason`}
            dir="auto"
            className={FIELD}
            rows={3}
            value={reason}
            maxLength={TRANSPORT_LIMITS.note}
            placeholder={tr.cancel_reason_ph}
            onChange={(e) => setReason(e.target.value)}
            autoFocus
          />
          <p className={HINT}>{`${motif.length} / ${TRANSPORT_LIMITS.note}`}</p>
        </div>
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>{tr.keep}</button>
          <button type="submit" className="btn-danger text-sm max-lg:min-h-[44px]" disabled={!ok || busy} aria-busy={busy}>{tr.cancel}</button>
        </div>
      </form>
    </Modal>
  );
}
