"use client";

// ============================================================================
// IRIS — donner un bon de travail, en demander un, ou le corriger (ADR 0066)
//
// La logistique le donne à une unité de son côté ; le responsable d'une unité
// en demande un pour la sienne. L'échéance est une date et une heure : c'est
// elle qui dit qu'un travail est en retard.
// ============================================================================

import { useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, Delta, RecordNote, SelectField, TextField } from "@/components/console";
import { useSave } from "@/components/console/useSave";
import { PriorityPill, useDue, useOrderDesk } from "@/components/bons/OrderParts";
import { PRIORITY_SIGNAL } from "@/components/bons/tones";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useArgos, useDict, useModules } from "@/lib/store";
import { fromLocalInput, toLocalInput } from "@/lib/victims";
import { deadlineOf, ORDER_PRIORITIES, unitsToOrder, type OrderPriority, type WorkOrder } from "@/lib/workorders";

export function OrderComposer({ order, onClose, onSaved }: { /** Le bon à corriger ; absent, on en ouvre un. */ order?: WorkOrder; onClose: () => void; onSaved: (said: string) => void }) {
  const m = useModules();
  const b = m.bons;
  const f = m.fenetres;
  const t = useDict();
  const { desk, unitId: mine } = useOrderDesk();
  const role = useArgos((s) => s.role);
  const units = useArgos((s) => s.units);
  const incidents = useArgos((s) => s.incidents);
  const due = useDue();
  const { busy, error, save } = useSave();

  const [subject, setSubject] = useState(order?.subject ?? "");
  const [unitId, setUnitId] = useState(order?.unitId ?? mine ?? "");
  const [priority, setPriority] = useState<OrderPriority>(order?.priority ?? "medium");
  const [at, setAt] = useState(order && deadlineOf(order.sla) !== null ? toLocalInput(order.sla) : "");
  const [assignee, setAssignee] = useState("");
  const [incidentId, setIncidentId] = useState(order?.incidentId ?? "");

  const sla = fromLocalInput(at);
  // L'échéance déjà passée d'un bon en retard reste écrite ; en choisir une autre demande un moment à venir.
  const kept = !!order && at === toLocalInput(order.sla);
  const past = !!sla && !kept && Date.parse(sla) < Date.now();
  const { given, asksItself } = unitsToOrder(units, role);
  const unit = units.find((u) => u.id === unitId);
  const name = unit?.nom ?? order?.unit ?? "";
  const moved = !!order && unitId !== (order.unitId ?? "");
  const started = order?.status === "inprogress" || order?.status === "done";
  const open = incidents.filter((i) => (i.st !== "closed" && !i.archived) || i.id === order?.incidentId);
  const changed =
    !order || subject.trim() !== order.subject || moved || priority !== order.priority || (!!sla && !kept) || (!order.incidentElsewhere && incidentId !== (order.incidentId ?? ""));

  const texts = order ? b.edit : desk === "unit" ? b.ask : b.give;
  const submit = () => {
    if (order) {
      const patch = {
        ...(subject.trim() !== order.subject ? { subject: subject.trim() } : {}),
        ...(moved ? { unitId } : {}),
        ...(priority !== order.priority ? { priority } : {}),
        ...(sla && !kept ? { sla } : {}),
        ...(!order.incidentElsewhere && incidentId !== (order.incidentId ?? "") ? { incidentId } : {}),
      };
      return save(() => api.amendOrder(order.id, patch), () => onSaved(texts.done));
    }
    const body = {
      subject: subject.trim(),
      unitId,
      priority,
      sla: sla ?? "",
      ...(assignee.trim() ? { assignee: assignee.trim() } : {}),
      ...(incidentId ? { incidentId } : {}),
    };
    return save(() => api.createOrder(body), () => onSaved(texts.done));
  };

  return (
    <ComposerModal
      title={order ? tpl(b.edit.title, { id: order.id }) : texts.title}
      eyebrow={f.eb.order}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={texts.submit}
      busy={busy}
      error={error}
      blocked={!changed}
      checks={[
        { key: "subject", label: b.ck.subject, ok: !!subject.trim() },
        { key: "unit", label: b.ck.unit, ok: !!unitId },
        { key: "due", label: b.ck.due, ok: (!!sla && !past) || (kept && !!order) },
        ...(order ? [{ key: "changed", label: b.ck.changed, ok: changed }] : [{ key: "assignee", label: b.ck.assignee, ok: !!assignee.trim(), optional: true }]),
      ]}
      preview={
        <ComposerSummary
          code={order?.id}
          title={subject.trim() || b.col.subject}
          marks={<PriorityPill order={{ priority }} size="sm" />}
          facts={[
            { label: b.col.unit, value: moved ? <Delta from={order.unit} to={name || "—"} /> : <span dir="auto">{name || "—"}</span> },
            { label: b.col.due, value: order && sla && !kept ? <Delta from={due(order.sla)} to={due(sla)} /> : sla ? due(sla) : order ? due(order.sla) : "—" },
            ...(order ? [] : [{ label: b.col.assignee, value: <span dir="auto">{assignee.trim() || b.unassigned}</span> }]),
            ...(incidentId ? [{ label: b.col.incident, value: <span dir="ltr">{incidentId}</span> }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={b.step_work} done={!!subject.trim()}>
        <TextField label={b.col.subject} value={subject} maxLength={200} onChange={setSubject} hint={desk === "unit" && !order ? b.ask.hint : undefined} />
        <ChoiceTiles compact columns="grid-cols-2" label={m.common.priority} tiles={ORDER_PRIORITIES.map((p) => ({ value: p, title: b.priority[p], signal: PRIORITY_SIGNAL[p] }))} value={priority} onChange={setPriority} />
      </ComposerStep>
      <ComposerStep index={2} title={b.step_who} done={!!unitId && !!sla && !past}>
        {desk === "logistics" && !started && (
          <SelectField label={b.col.unit} value={unitId} choose={b.unit_choose} hint={asksItself ? b.unit_hint : undefined} onChange={setUnitId} options={given.map((u) => ({ value: u.id, label: `${u.nom} · ${u.ville}` }))} />
        )}
        {moved && order.assignee && <RecordNote warn>{b.edit.moves}</RecordNote>}
        <TextField label={b.col.due} type="datetime-local" value={at} onChange={setAt} hint={b.due_hint} error={past ? b.due_past : null} />
        {!order && <TextField label={b.col.assignee} value={assignee} maxLength={120} placeholder={b.assignee_ph} hint={desk === "logistics" ? b.assignee_hint : undefined} onChange={setAssignee} />}
      </ComposerStep>
      <ComposerStep index={3} last title={b.step_incident} optional={m.console.compose.optional} done={incidentId !== ""}>
        {order?.incidentElsewhere ? (
          <RecordNote>{b.incident_hidden}</RecordNote>
        ) : (
          <SelectField hideLabel label={t.post_incident} value={incidentId} none={b.incident_none} onChange={setIncidentId} options={open.map((i) => ({ value: i.id, label: `${i.id} · ${i.titre}` }))} />
        )}
      </ComposerStep>
    </ComposerModal>
  );
}
