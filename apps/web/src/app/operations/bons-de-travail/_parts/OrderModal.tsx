"use client";

// ============================================================================
// IRIS — un bon de travail : ce qu'il demande, et les gestes de son cycle
//
// Chaque geste est validé par le serveur. Désigner un exécutant et annuler se
// disent en toutes lettres : ils ont leur fenêtre.
// ============================================================================

import { useState, type ReactNode } from "react";
import { AreaField, ComposerModal, ComposerStep, ComposerSummary, Delta, FactList, RecordAction, RecordModal, RecordNote, RecordSection, TextField } from "@/components/console";
import { Pill } from "@/components/ui/Pill";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useDict, useModules } from "@/lib/store";
import { canCancelOrder, isOrderClosed, nextOrderSteps, stepNeedsAssignee, type OrderSnapshot, type OrderStatus } from "@/lib/workorders";
import { PRIORITY, STATUS } from "./tones";

export function OrderModal({ order, canUpdate, onClose, onChanged }: { order: OrderSnapshot; canUpdate: boolean; onClose: () => void; onChanged: () => void }) {
  const m = useModules();
  const w = m.workorders;
  const c = m.conduite.orders;
  const f = m.fenetres;
  const t = useDict();
  const [mode, setMode] = useState<"view" | "assign" | "cancel">("view");
  const [assignee, setAssignee] = useState(order.assignee);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closed = isOrderClosed(order.status);
  const p = PRIORITY[order.priority];
  const st = STATUS[order.status];

  /** Exécute un geste ; un refus du serveur est dit, jamais masqué. */
  const act = async (fn: () => Promise<{ error?: unknown }>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await fn().catch(() => ({ error: true }));
    setBusy(false);
    if (res.error) return setError(w.refused);
    setMode("view");
    onChanged();
  };
  const back = () => {
    setError(null);
    setMode("view");
  };

  const statusLabel = (s: OrderStatus) => w[STATUS[s].key];
  const steps = nextOrderSteps(order.status);
  const summary = (facts: { label: string; value: ReactNode }[]) => (
    <ComposerSummary
      code={order.id}
      title={order.subject}
      marks={
        <>
          <Pill tone={st.tone} label={statusLabel(order.status)} size="sm" />
          <Pill tone={p.tone} label={w[p.key]} size="sm" />
        </>
      }
      facts={facts}
    />
  );

  if (mode === "assign") {
    const name = assignee.trim();
    return (
      <ComposerModal
        size="lg"
        title={`${w.assign} — ${order.id}`}
        eyebrow={f.eb.order}
        onClose={back}
        onSubmit={() => void act(() => api.assignOrder(order.id, name))}
        submitLabel={w.assign}
        busy={busy}
        error={error}
        checks={[{ key: "name", label: f.ck.assignee, ok: name !== "" && name !== order.assignee }]}
        preview={summary([{ label: w.col_assignee, value: <Delta from={order.assignee || c.unassigned} to={name || c.unassigned} /> }])}
      >
        <ComposerStep index={1} last title={w.col_assignee} done={name !== "" && name !== order.assignee}>
          <TextField hideLabel label={w.col_assignee} value={assignee} placeholder={w.assignee_ph} onChange={setAssignee} />
        </ComposerStep>
      </ComposerModal>
    );
  }

  if (mode === "cancel")
    return (
      <ComposerModal
        danger
        size="lg"
        title={`${w.cancel_order} — ${order.id}`}
        eyebrow={f.eb.order}
        onClose={back}
        onSubmit={() => void act(() => api.cancelOrder(order.id, reason.trim()))}
        submitLabel={w.cancel_order}
        submitIcon={UI_ICONS.close}
        cancelLabel={t.cp_close}
        busy={busy}
        error={error}
        checks={[{ key: "reason", label: f.ck.motive, ok: !!reason.trim() }]}
        preview={summary([])}
      >
        <ComposerStep index={1} last title={w.cancel_reason} done={!!reason.trim()}>
          <AreaField hideLabel label={w.cancel_reason} value={reason} onChange={setReason} />
        </ComposerStep>
      </ComposerModal>
    );

  const needsName = steps.some((n) => stepNeedsAssignee(order, n));
  return (
    <RecordModal
      size="lg"
      title={order.id}
      eyebrow={f.eb.order}
      onClose={onClose}
      error={error}
      summary={summary([{ label: w.col_created, value: <span className="font-mono text-xs">{order.created}</span> }])}
      actions={
        canUpdate &&
        !closed && (
          <>
            {steps.map((next, i) => (
              <RecordAction key={next} tone={i === 0 && !needsName ? "main" : "other"} label={tpl(c.move_to, { step: statusLabel(next) })} disabled={busy || stepNeedsAssignee(order, next)} onClick={() => void act(() => api.changeOrderStatus(order.id, next))} />
            ))}
            <RecordAction tone={needsName ? "main" : "other"} label={w.assign} disabled={busy} onClick={() => setMode("assign")} />
            {canCancelOrder(order.status) && <RecordAction tone="danger" label={w.cancel_order} disabled={busy} onClick={() => setMode("cancel")} />}
          </>
        )
      }
    >
      <RecordSection title={w.col_subject}>
        <p dir="auto" className="break-words text-sm leading-relaxed text-fg [text-align:match-parent]">{order.subject}</p>
        <FactList
          facts={[
            { label: m.common.unit, value: <span dir="auto">{order.unit}</span> },
            { label: w.col_sla, value: <span dir="auto">{order.sla}</span> },
            { label: w.col_assignee, value: <span dir="auto">{order.assignee || c.unassigned}</span> },
            ...(order.incidentId ? [{ label: t.post_incident, value: <span dir="ltr" className="font-mono text-xs">{order.incidentId}</span> }] : []),
            ...(order.cancelReason ? [{ label: w.cancel_reason, value: <span dir="auto">{order.cancelReason}</span> }] : []),
          ]}
        />
      </RecordSection>
      {closed && <RecordNote>{w.closed}</RecordNote>}
      {canUpdate && !closed && needsName && <RecordNote warn>{w.assign_first}</RecordNote>}
    </RecordModal>
  );
}
