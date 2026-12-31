"use client";

import { useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT } from "@/components/console";
import { StandingList, StandingState, useStanding } from "@/components/command/StandingList";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { Badge } from "@/components/ui/Badge";
import { NOTE_MAX, farActive, noteRequired, type CommandActKind } from "@/lib/command";
import { sevBadge, stBadge } from "@/lib/helpers";
import { blocksClosure, holdsFar } from "@/lib/standing";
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

interface ActProps {
  incident: Incident;
  kind: CommandActKind;
  onClose: () => void;
}

/** Demander, proposer, valider, renvoyer, rouvrir : ce que le geste entraîne, puis le mot qui l'accompagne. */
export function ActModal(props: ActProps) {
  // Clore, ou retirer le PC FAR d'une opération close : on lit d'abord ce qu'elle tient encore (ADR 0061).
  const reads = props.kind === "closure" || props.kind === "closure_proposal" || (props.incident.st === "closed" && (props.kind === "end" || props.kind === "end_proposal"));
  return reads ? <ClosingAct {...props} /> : <Act {...props} />;
}

function ClosingAct(props: ActProps) {
  return <Act {...props} standing={useStanding(props.incident.id)} />;
}

function Act({ incident, kind, onClose, standing }: ActProps & { standing?: ReturnType<typeof useStanding> }) {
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
  const k = m.cloture;
  const closed = incident.st === "closed";
  const held = standing?.data ?? [];
  const known = standing?.status !== "loading";
  // La même règle que le serveur : ce qu'il refuserait ne s'envoie pas.
  const checks = [
    ...(kind === "closure" ? [{ key: "blocks", label: k.check_blocks, ok: known && !blocksClosure(held) }] : []),
    ...(kind === "end" && closed ? [{ key: "far", label: k.check_far, ok: known && !holdsFar(held) }] : []),
  ];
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
      checks={[...checks, { key: "note", label: d.about.check_note, ok: text !== "", optional: !required }]}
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
      {standing && (
        <ComposerStep index={2} title={closed ? k.step_far : k.step} done={standing.data !== null && checks.every((x) => x.ok)}>
          {kind === "closure_proposal" && blocksClosure(held) && <p className="text-sm font-medium leading-relaxed text-red-700 dark:text-danger-400">{k.wait}</p>}
          <StandingState {...standing}>{(items) => <StandingList items={items} incident={incident} />}</StandingState>
        </ComposerStep>
      )}
      <ComposerStep index={standing ? 3 : 2} last title={c.note} done={text !== ""} optional={required ? undefined : m.console.compose.optional}>
        <textarea aria-label={c.note} dir="auto" rows={4} className={COMPOSE_INPUT} value={note} maxLength={NOTE_MAX} placeholder={c.placeholder} onChange={(e) => setNote(e.target.value)} />
      </ComposerStep>
    </ComposerModal>
  );
}
