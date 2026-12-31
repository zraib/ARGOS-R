"use client";

// ============================================================================
// IRIS — les fenêtres d'un ordre : signaler un empêchement, refuser, relever,
// et trancher sur un empêchement (ADR 0046)
//
// Chaque geste s'écrit en une phrase, que l'autre lit telle quelle.
// ============================================================================

import { useState } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, SideMark } from "@/components/console";
import { NOTE_MAX } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { pendingImpediment, unitOf } from "@/lib/engagements";
import { sideOfUnit } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import type { Role } from "@/lib/roles";
import type { Mission } from "@/lib/types";

export type OrderNote = "impede" | "decline" | "cancel";

/** Ce que l'aperçu dit de l'ordre : l'unité, l'incident, et qui l'a donné. */
function OrderSummary({ mission }: { mission: Mission }) {
  const m = useModules();
  const o = m.ordres;
  const unit = useArgos((s) => s.units.find((u) => u.id === unitOf(mission)));
  return (
    <ComposerSummary
      code={mission.id}
      title={unit?.nom ?? unitOf(mission)}
      marks={unit ? <SideMark side={sideOfUnit(unit)} /> : undefined}
      facts={[
        { label: o.incident, value: <span dir="ltr">{mission.incidentId}</span> },
        { label: o.given_by, value: m.roles[mission.from.role as Role] ?? mission.from.role },
      ]}
    />
  );
}

/** Une phrase, et le geste part : empêchement, refus, relève. */
export function OrderNoteModal({ mission, gesture, onClose }: { mission: Mission; gesture: OrderNote; onClose: () => void }) {
  const o = useModules().ordres;
  const act = useArgos((s) => s.actOnMission);
  const showToast = useArgos((s) => s.showToast);
  const unit = useArgos((s) => s.units.find((u) => u.id === unitOf(mission))?.nom) ?? unitOf(mission);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const said = note.trim();
  const vars = { id: mission.id, unit };
  const words = {
    impede: { title: o.impede_title, label: o.impede_label, hint: o.impede_hint, ph: o.impede_ph, submit: o.impede, done: o.impede_done },
    decline: { title: o.decline_title, label: o.decline_label, hint: o.decline_hint, ph: o.decline_ph, submit: o.decline, done: o.decline_done },
    cancel: { title: o.relieve_title, label: o.relieve_label, hint: o.relieve_hint, ph: o.relieve_ph, submit: o.relieve, done: o.relieve_done },
  }[gesture];
  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await act(mission.id, { act: gesture, reason: said });
    setBusy(false);
    if (!res.ok) return setError(res.message ?? o.failed);
    showToast(tpl(words.done, vars));
    onClose();
  };
  return (
    <ComposerModal
      title={tpl(words.title, vars)}
      eyebrow={o.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={words.submit}
      submitIcon={gesture === "impede" ? UI_ICONS.alert : UI_ICONS.close}
      danger={gesture !== "impede"}
      busy={busy}
      error={error}
      checks={[{ key: "note", label: words.label, ok: said !== "" }]}
      preview={<OrderSummary mission={mission} />}
    >
      <ComposerStep index={1} last title={words.label} hint={words.hint} done={said !== ""}>
        <textarea aria-label={words.label} dir="auto" rows={4} className={`${COMPOSE_INPUT} resize-y`} maxLength={NOTE_MAX} placeholder={words.ph} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
      </ComposerStep>
    </ComposerModal>
  );
}

const VERDICTS = ["maintained", "released"] as const;

/** Celui qui a affecté l'unité tranche : l'ordre tient, avec une consigne, ou l'unité est relevée. */
export function DecideModal({ mission, onClose }: { mission: Mission; onClose: () => void }) {
  const o = useModules().ordres;
  const f = useFormat();
  const act = useArgos((s) => s.actOnMission);
  const showToast = useArgos((s) => s.showToast);
  const unit = useArgos((s) => s.units.find((u) => u.id === unitOf(mission))?.nom) ?? unitOf(mission);
  const [verdict, setVerdict] = useState<(typeof VERDICTS)[number] | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const block = pendingImpediment(mission);
  const said = note.trim();
  const submit = async () => {
    if (!verdict) return;
    setBusy(true);
    setError(null);
    const res = await act(mission.id, { act: "decide", verdict, note: said });
    setBusy(false);
    if (!res.ok) return setError(res.message ?? o.failed);
    showToast(tpl(o.decide_done[verdict], { unit }));
    onClose();
  };
  return (
    <ComposerModal
      title={tpl(o.decide_title, { unit })}
      eyebrow={o.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={verdict ? o.verdict[verdict] : o.decide}
      submitIcon={UI_ICONS.check}
      danger={verdict === "released"}
      busy={busy}
      error={error}
      checks={[
        { key: "verdict", label: o.decide_choice, ok: verdict !== "" },
        ...(verdict === "maintained" ? [{ key: "note", label: o.decide_note.maintained, ok: said !== "" }] : []),
      ]}
      preview={<OrderSummary mission={mission} />}
    >
      <ComposerStep index={1} title={o.decide_said} done>
        <blockquote className="rounded-xl border border-line bg-surface-2/50 px-3 py-2.5">
          <p dir="auto" className="text-sm font-medium text-fg [text-align:match-parent]">{block?.reason}</p>
          {block && <p className="mt-1 text-xs text-fg-3">{tpl(o.waiting, { time: f.when(block.at) })}</p>}
        </blockquote>
      </ComposerStep>
      <ComposerStep index={2} last title={o.decide_choice} done={verdict !== "" && (verdict === "released" || said !== "")}>
        <ChoiceTiles
          label={o.decide_choice}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-2"
          tiles={VERDICTS.map((v) => ({ value: v, title: o.verdict[v], sub: o.verdict_hint[v], signal: v === "released" ? ("crit" as const) : ("ok" as const) }))}
          value={verdict}
          onChange={setVerdict}
        />
        {verdict && (
          <label className="block">
            <span className={COMPOSE_LABEL}>{o.decide_note[verdict]}</span>
            <textarea dir="auto" rows={3} className={`${COMPOSE_INPUT} resize-y`} maxLength={NOTE_MAX} placeholder={o.decide_ph[verdict]} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        )}
      </ComposerStep>
    </ComposerModal>
  );
}
