"use client";

import { useState } from "react";
import { COMPOSE_INPUT, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { TracingSymbol } from "@/components/tracings/TracingSymbol";
import { STATE_BADGE, useTracingWords } from "@/components/tracings/useTracingWords";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { TRACING_LIMITS, type TracingView } from "@/lib/tracings";

export type TracingGesture = "place" | "lift" | "erase";
const ICON: Record<TracingGesture, string> = { place: UI_ICONS.check, lift: UI_ICONS.flag, erase: UI_ICONS.trash };

/** Mettre en place, lever, effacer : ce que le geste entraîne, avant de le faire. */
export function TracingActModal({ tracing: t, kind, onClose }: { tracing: TracingView; kind: TracingGesture; onClose: () => void }) {
  const c = useModules().traces;
  const optional = useModules().dispositif.about.optional;
  const g = c[kind];
  const w = useTracingWords();
  const cancel = useDict().cancel;
  const failure = useCommandFailure();
  const act = useArgos((s) => s.tracingAct);
  const erase = useArgos((s) => s.eraseTracing);
  const showToast = useArgos((s) => s.showToast);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = kind === "erase" ? await erase(t.id) : await act(() => (kind === "place" ? api.placeTracing(t.id) : api.liftTracing(t.id, note.trim() || undefined)));
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    showToast(tpl({ place: c.done.active, lift: c.done.lifted, erase: c.done.erased }[kind], { name: t.name }));
    onClose();
  };

  return (
    <ComposerModal
      title={g.title}
      eyebrow={w.rule(t.kind, t.rule)}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={g.submit}
      submitIcon={ICON[kind]}
      cancelLabel={cancel}
      danger={kind === "erase"}
      size="lg"
      busy={busy}
      error={error}
      preview={
        <ComposerSummary
          code={t.incidentId}
          title={
            <span className="flex items-center gap-2">
              <TracingSymbol kind={t.kind} rule={t.rule} state={t.state} />
              <bdi className="min-w-0">{t.name}</bdi>
            </span>
          }
          marks={<Badge type={STATE_BADGE[t.state]} label={c.states[t.state]} />}
        />
      }
    >
      <ComposerStep index={1} last={kind !== "lift"} title={c.step_effect} done>
        <p className="text-sm leading-relaxed text-fg-2">{g.effect}</p>
      </ComposerStep>
      {kind === "lift" && (
        <ComposerStep index={2} last title={c.lift.note} done={note.trim() !== ""} optional={optional}>
          <textarea aria-label={c.lift.note} dir="auto" rows={3} className={COMPOSE_INPUT} value={note} maxLength={TRACING_LIMITS.note} placeholder={c.lift.note_ph} onChange={(e) => setNote(e.target.value)} />
        </ComposerStep>
      )}
    </ComposerModal>
  );
}
