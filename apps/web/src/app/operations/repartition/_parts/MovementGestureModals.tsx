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

import { useState, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { AreaField, ComposerModal, ComposerStep, ComposerSummary, Stepper, TextField } from "@/components/console";
import { TRANSPORT_LIMITS, reportBody, reportDraftOf, type ReportDraft, type TransportMovement } from "@/lib/transport";
import { MovementStatusPill, Route, transportFailureText, useDuration } from "./MovementParts";

function Summary({ m, facts }: { m: TransportMovement; facts?: { label: string; value: ReactNode }[] }) {
  const tr = useModules().conduite.transport;
  return <ComposerSummary code={m.id} title={m.label} marks={<MovementStatusPill status={m.status} />} facts={[{ label: tr.col_route, value: <Route from={m.origin.label} to={m.destination.label} /> }, ...(facts ?? [])]} />;
}

export function ReportModal({ movement, onClose }: { movement: TransportMovement | null; onClose: () => void }) {
  if (!movement) return null;
  return <ReportForm key={movement.id} m={movement} onClose={onClose} />;
}

function ReportForm({ m, onClose }: { m: TransportMovement; onClose: () => void }) {
  const mod = useModules();
  const tr = mod.conduite.transport;
  const f = mod.fenetres;
  const optional = mod.console.compose.optional;
  const duree = useDuration();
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
  const PROBLEMS = { position: tr.p_position, duration: tr.p_duration, too_long: tr.p_too_long } as const;

  const envoyer = async () => {
    if (!("body" in lu) || busy) return;
    setBusy(true);
    setErreur(null);
    const r = await reportTransport(m.id, lu.body);
    setBusy(false);
    if (!r.ok) return setErreur(transportFailureText(r, tr));
    showToast(tpl(tr.reported, { id: m.id }));
    onClose();
  };

  const said = "body" in lu ? lu.body : null;
  return (
    <ComposerModal
      title={tpl(tr.report_title, { id: m.id })}
      eyebrow={f.eb.transport}
      onClose={onClose}
      onSubmit={() => void envoyer()}
      submitLabel={tr.submit_report}
      busy={busy}
      error={erreur ?? (problem && problem !== "empty" ? PROBLEMS[problem] : null)}
      blocked={problem !== null}
      checks={[{ key: "said", label: f.ck.report, ok: problem !== "empty" }]}
      preview={
        <Summary
          m={m}
          facts={[
            { label: tr.r_position, value: said?.ll ? <span dir="ltr" className="font-mono text-xs">{`${said.ll[1]}, ${said.ll[0]}`}</span> : "—" },
            { label: tr.r_remaining, value: said?.etaMin !== undefined ? duree(said.etaMin) : "—" },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={tr.r_position} hint={tr.report_hint} done={!!said?.ll}>
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <TextField code inputMode="decimal" label={tr.f_lat} value={draft.lat} onChange={(lat) => edit({ lat })} />
          <TextField code inputMode="decimal" label={tr.f_lon} value={draft.lon} onChange={(lon) => edit({ lon })} />
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={tr.r_remaining} done={said?.etaMin !== undefined}>
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <Stepper label={tr.f_hours} value={Number(draft.hours) || 0} max={168} onChange={(v) => edit({ hours: String(v) })} />
          <Stepper label={tr.f_minutes} value={Number(draft.minutes) || 0} max={59} step={5} onChange={(v) => edit({ minutes: String(v) })} />
        </div>
      </ComposerStep>
      <ComposerStep index={3} last title={tr.f_note} optional={optional} done={!!draft.note.trim()}>
        <AreaField hideLabel label={tr.f_note} value={draft.note} rows={2} maxLength={TRANSPORT_LIMITS.note} placeholder={tr.r_note_ph} onChange={(note) => edit({ note })} />
      </ComposerStep>
    </ComposerModal>
  );
}

export function CancelMovementModal({ movement, onClose }: { movement: TransportMovement | null; onClose: () => void }) {
  if (!movement) return null;
  return <CancelForm key={movement.id} m={movement} onClose={onClose} />;
}

function CancelForm({ m, onClose }: { m: TransportMovement; onClose: () => void }) {
  const mod = useModules();
  const tr = mod.conduite.transport;
  const f = mod.fenetres;
  const cancelTransport = useArgos((s) => s.cancelTransport);
  const showToast = useArgos((s) => s.showToast);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const motif = reason.trim();
  const ok = motif.length > 0 && motif.length <= TRANSPORT_LIMITS.note;

  const annuler = async () => {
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
    <ComposerModal
      danger
      size="lg"
      title={tpl(tr.cancel_title, { id: m.id })}
      eyebrow={f.eb.transport}
      onClose={onClose}
      onSubmit={() => void annuler()}
      submitLabel={tr.cancel}
      cancelLabel={tr.keep}
      busy={busy}
      error={erreur}
      checks={[{ key: "reason", label: f.ck.motive, ok }]}
      preview={<Summary m={m} />}
    >
      <ComposerStep index={1} last title={tr.cancel_reason} hint={tr.cancel_hint} done={ok}>
        <AreaField hideLabel label={tr.cancel_reason} value={reason} maxLength={TRANSPORT_LIMITS.note} placeholder={tr.cancel_reason_ph} onChange={setReason} hint={`${motif.length} / ${TRANSPORT_LIMITS.note}`} />
      </ComposerStep>
    </ComposerModal>
  );
}
