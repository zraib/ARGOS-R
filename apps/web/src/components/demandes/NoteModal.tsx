"use client";

// ============================================================================
// IRIS — régler, refuser ou retirer une demande : une phrase, toujours lue par l'autre
// ============================================================================

import { useState } from "react";
import { COMPOSE_INPUT, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { Pill } from "@/components/ui/Pill";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { NEED_LIMITS, type DispatchNeed } from "@/lib/data/dispatch";
import type { DispatchResult } from "@/lib/store/slices/dispatch";
import { URGENCY_TONE } from "@/components/demandes/tones";

export type NoteGesture = "settle" | "refuse" | "withdraw";

export function NoteModal({ need, gesture, send, onClose }: { need: DispatchNeed; gesture: NoteGesture; send: (id: string, note: string) => Promise<DispatchResult>; onClose: () => void }) {
  const m = useModules();
  const d = m.demandes;
  const showToast = useArgos((s) => s.showToast);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const said = note.trim();
  const words = {
    settle: { title: d.settle_title, hint: d.settle_hint, label: d.settle_label, ph: d.settle_ph, done: d.settled },
    refuse: { title: d.refuse_title, hint: d.refuse_hint, label: d.refuse_label, ph: d.refuse_ph, done: d.refused },
    withdraw: { title: d.withdraw_title, hint: d.withdraw_hint, label: d.withdraw_label, ph: d.withdraw_ph, done: d.withdrawn },
  }[gesture];
  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await send(need.id, said);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? m.poste.err[res.reason]);
      return;
    }
    showToast(tpl(words.done, { id: need.id }));
    onClose();
  };
  return (
    <ComposerModal
      title={tpl(words.title, { id: need.id })}
      eyebrow={d.eyebrow}
      size="lg"
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={d[gesture]}
      submitIcon={gesture === "settle" ? UI_ICONS.check : UI_ICONS.close}
      cancelLabel={d.keep}
      danger={gesture !== "settle"}
      busy={busy}
      error={error}
      checks={[{ key: "note", label: words.label, ok: said.length > 0 && said.length <= NEED_LIMITS.note }]}
      preview={
        <ComposerSummary
          code={need.id}
          title={need.label}
          marks={<Pill tone={URGENCY_TONE[need.urgency]} label={d.urgency[need.urgency]} size="sm" />}
          facts={[
            { label: d.asked_by, value: <span dir="auto">{need.entity?.name || need.byName || need.by}</span> },
            { label: d.operation, value: <span dir="ltr">{need.incidentId}</span> },
            { label: d.waits_fact, value: d.at[need.level] },
          ]}
        />
      }
    >
      <ComposerStep index={1} last title={words.label} hint={words.hint} done={said.length > 0}>
        <textarea
          aria-label={words.label}
          dir="auto"
          rows={4}
          className={`${COMPOSE_INPUT} resize-y`}
          maxLength={NEED_LIMITS.note}
          placeholder={words.ph}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          autoFocus
        />
      </ComposerStep>
    </ComposerModal>
  );
}
