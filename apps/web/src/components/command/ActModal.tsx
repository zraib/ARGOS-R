"use client";

import { useEffect, useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT } from "@/components/console";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { Badge } from "@/components/ui/Badge";
import { NOTE_MAX, farActive, noteRequired, type CommandActKind } from "@/lib/command";
import { sevBadge, stBadge } from "@/lib/helpers";
import { Icon } from "@/components/ui/Icon";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { standingOf } from "@/lib/tracings";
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
  const m = useModules();
  const d = m.dispositif;
  const c = d.acts[kind];
  const failure = useCommandFailure();
  const act = useArgos((s) => s.commandAct);
  const showToast = useArgos((s) => s.showToast);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Clore l'opération ne rouvre pas les routes : ce qui tient encore sur le terrain se dit avant.
  const closing = kind === "closure" || kind === "closure_proposal";
  const loadTracings = useArgos((s) => s.loadTracings);
  const board = useArgos((s) => s.tracingsBoard);
  useEffect(() => {
    if (closing) void loadTracings();
  }, [closing, loadTracings]);
  const inPlace = closing ? standingOf(board, incident.id).filter((t) => t.state === "active") : [];
  const required = noteRequired(kind, incident);
  const text = note.trim();
  // Ce qui a été proposé se relit avant de trancher.
  const proposal = kind === "end" ? incident.command?.far?.endProposed : kind === "closure" || kind === "closure_refusal" ? incident.closure?.proposed : undefined;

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
      title={c.title}
      eyebrow={c.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit}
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
        {inPlace.length > 0 && (
          <p role="status" className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[13px] leading-snug text-amber-800 dark:text-amber-400">
            <Icon path={UI_ICONS.alert} size={15} className="mt-0.5 shrink-0" />
            {tpl(inPlace.length === 1 ? m.traces.closure_one : m.traces.closure_many, { n: inPlace.length, names: inPlace.map((t) => t.name).join(", ") })}
          </p>
        )}
        {proposal?.note && (
          <blockquote className="rounded-lg border-s-2 border-sec bg-surface-2/60 px-3 py-2">
            <p dir="auto" className="text-sm leading-relaxed text-fg [text-align:match-parent]">{proposal.note}</p>
            <footer className="mt-1 text-xs text-fg-3">{proposal.byName}</footer>
          </blockquote>
        )}
      </ComposerStep>
      <ComposerStep index={2} last title={c.note} done={text !== ""} optional={required ? undefined : m.console.compose.optional}>
        <textarea aria-label={c.note} dir="auto" rows={4} className={COMPOSE_INPUT} value={note} maxLength={NOTE_MAX} placeholder={c.placeholder} onChange={(e) => setNote(e.target.value)} />
      </ComposerStep>
    </ComposerModal>
  );
}
