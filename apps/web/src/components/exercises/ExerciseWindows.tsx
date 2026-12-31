"use client";

// ============================================================================
// IRIS — les fenêtres d'un exercice (ADR 0060) : ouvrir, fermer avec son bilan,
// effacer, et la fiche qui se relit
// ============================================================================

import { useState } from "react";
import { AreaField, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, RecordAction, RecordModal, RecordNote, RecordSection, TextField } from "@/components/console";
import { useEnterExercise } from "@/components/exercises/useEnterExercise";
import { useExerciseGesture } from "@/components/exercises/useExerciseGesture";
import { useLength } from "@/components/exercises/useLength";
import { Pill } from "@/components/ui/Pill";
import { api } from "@/lib/api";
import { EXERCISE_LIMITS, EXERCISE_STARTS, type ExerciseStart, type ExerciseView } from "@/lib/exercises";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { isRole } from "@/lib/roles";
import { useModules } from "@/lib/store";

const START_ICON: Record<ExerciseStart, string> = { means: UI_ICONS.shield, sample: UI_ICONS.play };

export function useStatusPill() {
  const x = useModules().exercice;
  return function StatusPill(e: ExerciseView) {
    return <Pill tone={e.status === "open" ? "amber" : "gray"} label={x.status[e.status]} size="sm" />;
  };
}

function useSummary() {
  const x = useModules().exercice;
  const { n, when } = useFormat();
  const length = useLength();
  const pill = useStatusPill();
  return (e: ExerciseView) => (
    <ComposerSummary
      code={e.id}
      title={e.name}
      marks={pill(e)}
      facts={[
        { label: x.fact.opened, value: when(e.openedAt) },
        { label: x.fact.by, value: <bdi>{e.openedByName}</bdi> },
        { label: x.fact.start, value: x.start[e.start] },
        { label: x.fact.length, value: length(e) },
        { label: x.fact.people, value: n(e.participants.length) },
      ]}
    />
  );
}

export function OpenExerciseWindow({ onClose, onOpened }: { onClose: () => void; onOpened: (id: string) => void }) {
  const x = useModules().exercice;
  const c = x.compose;
  const { busy, error, play } = useExerciseGesture();
  const [name, setName] = useState("");
  const [start, setStart] = useState<ExerciseStart>("means");
  const [goal, setGoal] = useState("");
  const said = name.trim();
  const submit = async () => {
    const opened = await play(() => api.openExercise({ name: said, start, ...(goal.trim() ? { goal: goal.trim() } : {}) }), tpl(c.done, { name: said }));
    if (!opened) return;
    onOpened(opened.id);
    onClose();
  };
  return (
    <ComposerModal
      title={c.title}
      eyebrow={x.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={busy ? c.opening : c.submit}
      submitIcon={UI_ICONS.flag}
      busy={busy}
      error={error}
      checks={[{ key: "name", label: c.name, ok: said !== "" }]}
      preview={<ComposerSummary title={said || "—"} marks={<Pill tone="amber" label={x.word} size="sm" />} facts={[{ label: x.fact.start, value: x.start[start] }, ...(goal.trim() ? [{ label: x.goal, value: <bdi>{goal.trim()}</bdi> }] : [])]} />}
      previewHint={c.hint}
    >
      <ComposerStep index={1} title={c.step_name} hint={c.step_name_hint} done={said !== ""}>
        <TextField label={c.name} hideLabel maxLength={EXERCISE_LIMITS.name} placeholder={c.name_ph} value={name} onChange={setName} />
      </ComposerStep>
      <ComposerStep index={2} title={c.step_start} hint={c.step_start_hint} done>
        <ChoiceTiles label={c.step_start} hideLabel columns="grid-cols-1 sm:grid-cols-2" value={start} onChange={setStart} tiles={EXERCISE_STARTS.map((k) => ({ value: k, icon: START_ICON[k], title: x.start[k], sub: x.start_sub[k] }))} />
      </ComposerStep>
      <ComposerStep index={3} last title={c.step_goal} hint={x.goal} done={goal.trim() !== ""}>
        <AreaField label={x.goal} hideLabel rows={3} maxLength={EXERCISE_LIMITS.goal} placeholder={c.goal_ph} value={goal} onChange={setGoal} />
      </ComposerStep>
    </ComposerModal>
  );
}

export function CloseExerciseWindow({ exercise, onClose }: { exercise: ExerciseView; onClose: () => void }) {
  const x = useModules().exercice;
  const { busy, error, play } = useExerciseGesture();
  const [lesson, setLesson] = useState(exercise.lesson);
  const summary = useSummary();
  const submit = async () => {
    if (await play(() => api.closeExercise(exercise.id, lesson.trim() || undefined), x.close.done)) onClose();
  };
  return (
    <ComposerModal title={x.close.title} eyebrow={x.eyebrow} onClose={onClose} onSubmit={() => void submit()} submitLabel={x.close.act} busy={busy} error={error} preview={summary(exercise)} previewHint={x.close.hint}>
      <ComposerStep index={1} last title={x.close.step} hint={x.close.step_hint} done={lesson.trim() !== ""}>
        <AreaField label={x.lesson} hideLabel rows={6} maxLength={EXERCISE_LIMITS.lesson} placeholder={x.close.ph} value={lesson} onChange={setLesson} />
      </ComposerStep>
    </ComposerModal>
  );
}

export function EraseExerciseWindow({ exercise, onClose, onErased }: { exercise: ExerciseView; onClose: () => void; onErased: () => void }) {
  const x = useModules().exercice;
  const { busy, error, erase } = useExerciseGesture();
  const summary = useSummary();
  const submit = async () => {
    if (await erase(exercise.id)) onErased();
  };
  return (
    <ComposerModal title={x.erase.title} eyebrow={x.eyebrow} onClose={onClose} onSubmit={() => void submit()} submitLabel={x.erase.submit} submitIcon={UI_ICONS.trash} danger busy={busy} error={error} preview={summary(exercise)}>
      <ComposerStep index={1} last title={x.erase.step} done>
        <RecordNote warn>{x.erase.body}</RecordNote>
      </ComposerStep>
    </ComposerModal>
  );
}

/** Qui est entré, avec quel rôle, à quelle heure. */
export function ParticipantList({ exercise }: { exercise: ExerciseView }) {
  const m = useModules();
  const { when } = useFormat();
  if (exercise.participants.length === 0) return <p className="text-[13px] text-fg-3">{m.exercice.nobody}</p>;
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {exercise.participants.map((p) => (
        <li key={p.username} className="flex items-baseline gap-3 px-3.5 py-2 text-[13px]">
          <bdi className="min-w-0 truncate font-medium text-fg">{p.name}</bdi>
          <span className="min-w-0 flex-1 truncate text-fg-3">{isRole(p.role) ? m.roles[p.role] : p.role}</span>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-fg-3">{when(p.at)}</span>
        </li>
      ))}
    </ul>
  );
}

export function ExerciseRecord({ exercise, canRun, running, onClose, onAsk }: { exercise: ExerciseView; canRun: boolean; /** Un autre exercice est ouvert : celui-ci attend. */ running: ExerciseView | null; onClose: () => void; onAsk: (what: "close" | "erase") => void }) {
  const x = useModules().exercice;
  const { n } = useFormat();
  const { busy, error, play } = useExerciseGesture();
  const { enter, entering } = useEnterExercise();
  const summary = useSummary();
  const open = exercise.status === "open";
  const people = exercise.participants.length;
  return (
    <RecordModal
      title={exercise.name}
      eyebrow={x.eyebrow}
      onClose={onClose}
      error={error}
      summary={summary(exercise)}
      actions={
        <>
          {open && <RecordAction tone="main" icon={UI_ICONS.flag} label={entering ? x.entering : x.enter} disabled={entering} onClick={() => void enter(exercise.id)} />}
          {canRun && open && <RecordAction icon={UI_ICONS.check} label={x.close.act} onClick={() => onAsk("close")} />}
          {canRun && !open && !running && <RecordAction icon={UI_ICONS.play} label={x.reopen} disabled={busy} onClick={() => void play(() => api.reopenExercise(exercise.id), x.reopened)} />}
          {canRun && !open && <RecordAction tone="danger" icon={UI_ICONS.trash} label={x.erase.act} disabled={busy} onClick={() => onAsk("erase")} />}
        </>
      }
    >
      {canRun && !open && running && <RecordNote>{tpl(x.one_open, { name: running.name })}</RecordNote>}
      {exercise.goal && (
        <RecordSection title={x.goal}>
          <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed text-fg [text-align:match-parent]">{exercise.goal}</p>
        </RecordSection>
      )}
      {!open && (
        <RecordSection title={x.lesson}>
          {exercise.lesson ? <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed text-fg [text-align:match-parent]">{exercise.lesson}</p> : <p className="text-[13px] text-fg-3">{x.no_lesson}</p>}
        </RecordSection>
      )}
      <RecordSection title={x.fact.people} side={people === 1 ? x.people_one : people > 1 ? tpl(x.people_many, { n: n(people) }) : undefined}>
        <ParticipantList exercise={exercise} />
      </RecordSection>
    </RecordModal>
  );
}
