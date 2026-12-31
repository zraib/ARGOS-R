"use client";

import { useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { useFamilyGesture } from "@/components/families/useFamilyGesture";
import { api } from "@/lib/api";
import { adviceOf, CLOSINGS, FAMILY_LIMITS, soughtName, type RelativeRequest, type RelativesBoard } from "@/lib/families";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";

type Props = { request: RelativeRequest; onClose: () => void; onSaved: (board: RelativesBoard) => void };

/** Ce qu'on peut dire à la famille, selon ce que les registres savent. */
export function FamilyAdvice({ match }: { match: NonNullable<RelativeRequest["match"]> }) {
  const d = useModules().familles.detail;
  const advice = adviceOf(match.trace);
  const grave = advice === "unsigned" || advice === "signed" || advice === "missing";
  return (
    <div className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed ${grave ? "border-amber-500/50 bg-amber-500/10" : "border-line bg-surface-2"} text-fg`}>
      <Icon path={grave ? UI_ICONS.alert : UI_ICONS.info} size={16} className={`mt-0.5 shrink-0 ${grave ? "text-amber-800 dark:text-amber-400" : "text-fg-3"}`} />
      <div>
        <p>{d.advice[advice]}</p>
        {match.trace.military && <p className="mt-1 font-medium">{d.military}</p>}
      </div>
    </div>
  );
}

/** Noter un appel. Jointe, la famille est informée et la demande se ferme, sauf tant qu'on ne sait pas ce que la personne est devenue. */
export function FamilyCallModal({ request, onClose, onSaved }: Props) {
  const m = useModules();
  const f = m.familles;
  const c = f.call;
  const { busy, error, play } = useFamilyGesture();
  const [result, setResult] = useState<"reached" | "no_answer" | "">("");
  const [note, setNote] = useState("");
  const name = soughtName(request.sought);

  const submit = async () => {
    if (!result) return;
    const data = await play(
      () => api.callFamily(request.id, { result, ...(note.trim() ? { note: note.trim() } : {}) }),
      (board) => (board.requests.find((x) => x.id === request.id)?.stage === "closed" ? c.done_closed : c.done),
    );
    if (data) onSaved(data);
  };

  return (
    <ComposerModal
      title={c.title}
      eyebrow={tpl(c.eyebrow, { name })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit}
      busy={busy}
      error={error}
      checks={[{ key: "result", label: c.step_result, ok: result !== "" }]}
      preview={
        <ComposerSummary
          code={request.id}
          title={request.caller.name}
          facts={[
            { label: f.request.phone, value: <a dir="ltr" className="font-mono text-sec hover:underline" href={`tel:${request.caller.phone.replace(/[^\d+]/g, "")}`}>{request.caller.phone}</a> },
            { label: f.request.link, value: <span dir="auto">{request.caller.link ?? f.detail.unknown}</span> },
            ...(request.match ? [{ label: name, value: `${f.trace.state[request.match.trace.state]} · ${request.match.trace.place.name}` }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.step_result} done={result !== ""}>
        {request.match && <FamilyAdvice match={request.match} />}
        <ChoiceTiles
          label={c.step_result}
          hideLabel
          columns="sm:grid-cols-2"
          value={result}
          onChange={setResult}
          tiles={[
            { value: "reached", icon: UI_ICONS.check, title: f.detail.call_result.reached, sub: request.match?.conclusive ? c.reached_sub : c.reached_open },
            { value: "no_answer", icon: UI_ICONS.clock, title: f.detail.call_result.no_answer, sub: c.no_answer_sub },
          ]}
        />
      </ComposerStep>
      <ComposerStep index={2} last title={c.step_note} optional={m.console.compose.optional} done={!!note.trim()}>
        <NoteField label={c.note} placeholder={c.note_ph} value={note} onChange={setNote} />
      </ComposerStep>
    </ComposerModal>
  );
}

export function CloseRequestModal({ request, onClose, onSaved }: Props) {
  const m = useModules();
  const f = m.familles;
  const c = f.close;
  const { busy, error, play } = useFamilyGesture();
  const [how, setHow] = useState<(typeof CLOSINGS)[number] | "">("");
  const [note, setNote] = useState("");

  const submit = async () => {
    if (!how) return;
    const data = await play(() => api.closeRelative(request.id, { how, ...(note.trim() ? { note: note.trim() } : {}) }), c.done);
    if (data) onSaved(data);
  };

  return (
    <ComposerModal
      title={c.title}
      eyebrow={tpl(f.call.eyebrow, { name: soughtName(request.sought) })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit}
      busy={busy}
      error={error}
      checks={[{ key: "how", label: c.step_how, ok: how !== "" }]}
      preview={<ComposerSummary code={request.id} title={soughtName(request.sought)} facts={[{ label: f.detail.caller, value: <span dir="auto">{request.caller.name}</span> }, { label: c.step_how, value: how ? f.detail.closed[how] : "—" }]} />}
    >
      <ComposerStep index={1} title={c.step_how} hint={c.step_how_hint} done={how !== ""}>
        <ChoiceTiles label={c.step_how} hideLabel compact columns="grid-cols-1" value={how} onChange={setHow} tiles={CLOSINGS.map((v) => ({ value: v, title: f.detail.closed[v], sub: c.subs[v] }))} />
      </ComposerStep>
      <ComposerStep index={2} last title={f.call.step_note} optional={m.console.compose.optional} done={!!note.trim()}>
        <NoteField label={f.call.note} value={note} onChange={setNote} />
      </ComposerStep>
    </ComposerModal>
  );
}

function NoteField({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className={COMPOSE_LABEL}>{label}</span>
      <textarea dir="auto" rows={3} className={COMPOSE_INPUT} maxLength={FAMILY_LIMITS.noteChars} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
