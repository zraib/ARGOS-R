"use client";

// ============================================================================
// IRIS — ouvrir un bon de travail
//
// Le serveur l'enregistre à l'état « demandé ». Le titre de la fenêtre reprend
// le libellé du bouton qui l'ouvre.
// ============================================================================

import { useId, useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, SelectField, TextField, type Signal } from "@/components/console";
import { Pill, type Tone } from "@/components/ui/Pill";
import { api } from "@/lib/api";
import { useArgos, useDict, useModules } from "@/lib/store";
import { ORDER_PRIORITIES, type OrderPriority } from "@/lib/workorders";
import { PRIORITY } from "./tones";

const SIGNALS: Partial<Record<Tone, Signal>> = { red: "crit", amber: "warn", blue: "info", gray: "idle" };

export function CreateOrderModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const m = useModules();
  const w = m.workorders;
  const f = m.fenetres;
  const t = useDict();
  const id = useId();
  const units = useArgos((s) => s.units);
  const incidents = useArgos((s) => s.incidents);
  const [subject, setSubject] = useState("");
  const [unit, setUnit] = useState("");
  const [priority, setPriority] = useState<OrderPriority>("medium");
  const [sla, setSla] = useState("");
  const [assignee, setAssignee] = useState("");
  const [incidentId, setIncidentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actifs = incidents.filter((i) => i.st !== "closed" && !i.archived);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await api
      .createOrder({
        subject: subject.trim(),
        unit: unit.trim(),
        priority,
        sla: sla.trim(),
        ...(assignee.trim() ? { assignee: assignee.trim() } : {}),
        ...(incidentId ? { incidentId } : {}),
      })
      .catch(() => ({ error: true }));
    setBusy(false);
    if (res.error) setError(w.refused);
    else onCreated();
  };

  return (
    <ComposerModal
      title={m.conduite.orders.open_order}
      eyebrow={f.eb.order}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={m.conduite.orders.create_submit}
      busy={busy}
      error={error}
      checks={[
        { key: "subject", label: f.ck.subject, ok: !!subject.trim() },
        { key: "unit", label: f.ck.unit, ok: !!unit.trim() },
        { key: "sla", label: f.ck.deadline, ok: !!sla.trim() },
        { key: "assignee", label: f.ck.assignee, ok: !!assignee.trim(), optional: true },
      ]}
      preview={
        <ComposerSummary
          title={subject.trim() || w.col_subject}
          marks={<Pill tone={PRIORITY[priority].tone} label={w[PRIORITY[priority].key]} size="sm" />}
          facts={[
            { label: m.common.unit, value: <span dir="auto">{unit.trim() || "—"}</span> },
            { label: w.col_sla, value: <span dir="auto">{sla.trim() || "—"}</span> },
            { label: w.col_assignee, value: <span dir="auto">{assignee.trim() || m.conduite.orders.unassigned}</span> },
            ...(incidentId ? [{ label: t.post_incident, value: <span dir="ltr">{incidentId}</span> }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={f.step.work} done={!!subject.trim()}>
        <TextField label={w.col_subject} value={subject} maxLength={200} onChange={setSubject} />
        <ChoiceTiles compact columns="grid-cols-2" label={m.common.priority} tiles={ORDER_PRIORITIES.map((p) => ({ value: p, title: w[PRIORITY[p].key], signal: SIGNALS[PRIORITY[p].tone] }))} value={priority} onChange={setPriority} />
      </ComposerStep>
      <ComposerStep index={2} title={f.step.who_when} done={!!(unit.trim() && sla.trim())}>
        <TextField label={m.common.unit} list={`${id}-unites`} value={unit} placeholder={w.unit_ph} onChange={setUnit} />
        <datalist id={`${id}-unites`}>
          {units.map((u) => (
            <option key={u.id} value={u.nom} />
          ))}
        </datalist>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label={w.col_sla} value={sla} placeholder={w.sla_ph} onChange={setSla} />
          <TextField label={w.col_assignee} value={assignee} placeholder={w.assignee_ph} onChange={setAssignee} />
        </div>
      </ComposerStep>
      <ComposerStep index={3} last title={t.post_incident} optional={m.console.compose.optional} done={incidentId !== ""}>
        <SelectField hideLabel label={t.post_incident} value={incidentId} none={f.no_incident} onChange={setIncidentId} options={actifs.map((i) => ({ value: i.id, label: `${i.id} · ${i.titre}` }))} />
      </ComposerStep>
    </ComposerModal>
  );
}
