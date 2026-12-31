"use client";

// ============================================================================
// IRIS — les demandes d'une entité et leurs réponses (ADR 0043)
//
// Celles qui attendent d'abord, retirables avec un motif ; puis les réponses :
// quel moyen a été désigné, ou pourquoi la demande a été refusée. Une demande
// dont l'unité ne vient plus redevient « en attente » et le dit.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { COMPOSE_INPUT, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { NEED_LIMITS, lastReopen, type DispatchNeed } from "@/lib/data/dispatch";
import { URGENCY_TONE } from "@/components/poste/tones";

/** L'entité a-t-elle retiré sa demande elle-même, ou lui a-t-on répondu non ? */
const refused = (r: DispatchNeed) => r.status === "cancelled" && r.history.some((e) => e.kind === "cancelled" && e.by !== r.by);

export function Requests({ name, onAsk }: { name: string; onAsk: () => void }) {
  const p = useModules().poste;
  const view = useArgos((s) => s.myRequests);
  const [withdrawing, setWithdrawing] = useState<DispatchNeed | null>(null);
  const open = view?.requests.filter((r) => r.status === "open") ?? [];
  const answered = view?.requests.filter((r) => r.status !== "open") ?? [];

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-sm font-semibold text-fg">{tpl(p.rq_list, { name })}</h3>
        <button type="button" className="btn-primaire cible-tactile ms-auto text-sm" onClick={onAsk}>
          <Icon path={UI_ICONS.plus} size={14} />
          {p.ask_title}
        </button>
      </header>
      {view && view.requests.length === 0 && (
        <div className="carte flex flex-col gap-1 p-5">
          <p className="text-[13px] font-medium text-fg">{p.rq_none}</p>
          <p className="text-xs text-fg-3">{p.rq_none_hint}</p>
        </div>
      )}
      {open.length > 0 && <List title={p.rq_waiting} rows={open} onWithdraw={setWithdrawing} />}
      {answered.length > 0 && <List title={p.rq_answered} rows={answered} />}
      {withdrawing && <WithdrawModal request={withdrawing} onClose={() => setWithdrawing(null)} />}
    </>
  );
}

function List({ title, rows, onWithdraw }: { title: string; rows: readonly DispatchNeed[]; onWithdraw?: (r: DispatchNeed) => void }) {
  return (
    <section className="flex flex-col gap-2">
      <h4 className="surtitre">{title}</h4>
      <ul className="carte divide-y divide-line overflow-hidden">
        {rows.map((r) => (
          <Row key={r.id} r={r} onWithdraw={onWithdraw} />
        ))}
      </ul>
    </section>
  );
}

function Row({ r, onWithdraw }: { r: DispatchNeed; onWithdraw?: (r: DispatchNeed) => void }) {
  const p = useModules().poste;
  const { dayTime } = useFormat();
  const units = useArgos((s) => s.units);
  const non = refused(r);
  const status: { tone: Tone; label: string } =
    r.status === "open" ? { tone: "amber", label: p.rq_status.open }
    : r.status === "served" ? { tone: "green", label: p.rq_status.served }
    : non ? { tone: "red", label: p.rq_refused }
    : { tone: "gray", label: p.rq_withdrawn };
  const back = r.status === "open" ? lastReopen(r) : null;
  const unit = r.served ? (units.find((u) => u.id === r.served!.unitId)?.nom ?? (r.served.unitId || p.rq_served_hidden)) : null;
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex flex-wrap items-center gap-2">
          <span dir="ltr" className="font-mono text-[11px] text-fg-3">{r.id}</span>
          <Pill tone={status.tone} label={status.label} size="sm" />
          <Pill tone={URGENCY_TONE[r.urgency]} label={p.rq_urg[r.urgency]} size="sm" />
        </p>
        <p dir="auto" className="mt-1 break-words text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{r.label}</p>
        <p className="mt-0.5 text-xs text-fg-3">
          {tpl(p.rq_sent, { when: dayTime(r.createdAt) })} · <span dir="ltr" className="font-mono">{r.incidentId}</span>
        </p>
        {unit && <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"><bdi>{tpl(p.rq_served_by, { unit })}</bdi></p>}
        {r.status === "cancelled" && r.cancelNote && <p className="mt-1 text-xs text-fg-2"><bdi>{tpl(p.rq_reason, { reason: r.cancelNote })}</bdi></p>}
        {back && <p className="mt-1 text-xs text-amber-800 dark:text-amber-400">{p.rq_reopened}</p>}
      </div>
      {onWithdraw && r.status === "open" && (
        <button type="button" className="btn-discret cible-tactile shrink-0 text-xs" onClick={() => onWithdraw(r)}>
          {p.rq_withdraw}
        </button>
      )}
    </li>
  );
}

function WithdrawModal({ request, onClose }: { request: DispatchNeed; onClose: () => void }) {
  const p = useModules().poste;
  const withdraw = useArgos((s) => s.withdrawRequest);
  const showToast = useArgos((s) => s.showToast);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const motif = reason.trim();
  const send = async () => {
    setBusy(true);
    setError(null);
    const res = await withdraw(request.id, motif);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? p.err[res.reason]);
      return;
    }
    showToast(p.rq_withdraw_toast);
    onClose();
  };
  return (
    <ComposerModal
      title={p.rq_withdraw_title}
      eyebrow={p.rq_withdraw_eyebrow}
      size="lg"
      onClose={onClose}
      onSubmit={() => void send()}
      submitLabel={p.rq_withdraw}
      submitIcon={UI_ICONS.close}
      danger
      busy={busy}
      error={error}
      checks={[{ key: "reason", label: p.rq_withdraw_reason, ok: motif.length > 0 }]}
      preview={<ComposerSummary code={request.id} title={request.label} marks={<Pill tone={URGENCY_TONE[request.urgency]} label={p.rq_urg[request.urgency]} size="sm" />} />}
    >
      <ComposerStep index={1} last title={p.rq_withdraw_reason} hint={p.rq_withdraw_reason_hint} done={motif.length > 0}>
        <textarea aria-label={p.rq_withdraw_reason} dir="auto" rows={3} className={`${COMPOSE_INPUT} resize-y`} maxLength={NEED_LIMITS.note} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      </ComposerStep>
    </ComposerModal>
  );
}
