"use client";

import { useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT } from "@/components/console";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { Badge } from "@/components/ui/Badge";
import { NOTE_MAX, farActive, noteRequired, type CommandActKind } from "@/lib/command";
import { sevBadge, stBadge } from "@/lib/helpers";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

const ICON: Record<CommandActKind, string> = {
  request: UI_ICONS.send,
  end_proposal: UI_ICONS.send,
  end: UI_ICONS.flag,
  closure_proposal: UI_ICONS.send,
  closure_refusal: UI_ICONS.send,
  closure: UI_ICONS.check,
  reopening: UI_ICONS.alert,
};

/** Demander, proposer, valider, renvoyer, rouvrir : ce que le geste entraîne, puis le mot qui l'accompagne. */
export function ActModal({ incident, kind, onClose }: { incident: Incident; kind: CommandActKind; onClose: () => void }) {
  const t = useDict();
  const d = useModules().dispositif;
  const c = d.acts[kind];
  const failure = useCommandFailure();
  const act = useArgos((s) => s.commandAct);
  const showToast = useArgos((s) => s.showToast);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const required = noteRequired(kind, incident);
  const text = note.trim();
  // Ce qui a été proposé se relit avant de trancher.
  const proposal = kind === "end" ? incident.command?.far?.endProposed : kind === "closure" || kind === "closure_refusal" ? incident.closure?.proposed : undefined;
  const validating = kind === "closure" && !!proposal;
  const label = kind === "closure" && !required ? d.acts.closure.note_optional : c.note;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await act(kind, incident.id, text);
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    showToast(c.done);
    onClose();
  };

  const sev = sevBadge(incident.sev, t);
  const st = stBadge(incident.st, t);
  return (
    <ComposerModal
      title={validating ? d.acts.closure.validate : c.title}
      eyebrow={c.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={validating ? d.acts.closure.validate : c.submit}
      submitIcon={ICON[kind]}
      danger={kind === "end"}
      size="lg"
      busy={busy}
      error={error}
      checks={[{ key: "note", label: d.about.check_note, ok: text !== "", optional: !required }]}
      preview={
        <ComposerSummary
          code={incident.id}
          title={incident.titre}
          marks={
            <>
              <Badge type={sev.type} label={sev.label} />
              <Badge type={st.type} label={st.label} />
            </>
          }
          facts={[
            { label: d.about.region, value: incident.region },
            ...(proposal ? [{ label: d.about.last, value: proposal.byName }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={d.about.step_effect} done>
        <p className="text-sm leading-relaxed text-fg-2">{c.effect}</p>
        {kind === "closure" && farActive(incident) && <p className="text-sm leading-relaxed text-fg-2">{d.acts.closure.effect_far}</p>}
        {proposal?.note && (
          <blockquote className="rounded-lg border-s-2 border-sec bg-surface-2/60 px-3 py-2">
            <p dir="auto" className="text-sm leading-relaxed text-fg [text-align:match-parent]">{proposal.note}</p>
            <footer className="mt-1 text-xs text-fg-3">{proposal.byName}</footer>
          </blockquote>
        )}
      </ComposerStep>
      <ComposerStep index={2} last title={label} done={text !== ""} optional={required || kind === "closure" ? undefined : d.about.optional}>
        <textarea aria-label={label} dir="auto" rows={4} className={COMPOSE_INPUT} value={note} maxLength={NOTE_MAX} placeholder={kind === "closure" && !required ? undefined : c.placeholder} onChange={(e) => setNote(e.target.value)} />
      </ComposerStep>
    </ComposerModal>
  );
}
