"use client";

import { useMemo, useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console";
import { SEVERITY_TILES } from "@/components/command/severity";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { Badge } from "@/components/ui/Badge";
import { distKmExact } from "@/lib/geo";
import { sevBadge, typeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { SIGNAL_LIMITS, type SignalView } from "@/lib/signals";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

type Choice = "confirm" | "attach" | "reject";

/** Trancher un signalement : ouvrir l'incident, le rattacher à un incident ouvert, ou l'écarter en disant pourquoi. */
export function DecideSignalModal({ signal, onDone, onClose }: { signal: SignalView; onDone?: (incidentId: string) => void; onClose: () => void }) {
  const t = useDict();
  const m = useModules();
  const c = m.dispositif.signals;
  const f = useFormat();
  const failure = useCommandFailure();
  const lang = useArgos((s) => s.lang);
  const types = useArgos((s) => s.incidentTypes);
  const incidents = useArgos((s) => s.incidents);
  const decide = useArgos((s) => s.decideSignal);
  const showToast = useArgos((s) => s.showToast);
  // Le doublon se cherche d'abord au plus près du point signalé.
  const open = useMemo(
    () =>
      incidents
        .filter((i) => i.st !== "closed" && !i.archived)
        .map((i) => ({ ...i, km: distKmExact(i.ll, signal.ll) }))
        .sort((a, b) => a.km - b.km),
    [incidents, signal.ll],
  );
  const [choice, setChoice] = useState<Choice>("confirm");
  const [sev, setSev] = useState<Incident["sev"]>(signal.sev);
  const [incidentId, setIncidentId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = note.trim();

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await decide(
      signal.id,
      choice === "confirm"
        ? { kind: "confirm", body: { sev, ...(text ? { note: text } : {}) } }
        : choice === "attach"
          ? { kind: "attach", incidentId, ...(text ? { note: text } : {}) }
          : { kind: "reject", note: text },
    );
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    const id = res.data.incidentId ?? "";
    showToast(choice === "confirm" ? tpl(c.done_confirm, { id }) : choice === "attach" ? tpl(c.done_attach, { id }) : c.done_reject);
    onClose();
    if (choice === "confirm" && id) onDone?.(id);
  };

  const badge = sevBadge(choice === "confirm" ? sev : signal.sev, t);
  const steps = { incident: 2, note: choice === "reject" ? 2 : 3 };
  return (
    <ComposerModal
      title={c.decide_title}
      eyebrow={tpl(c.decide_eyebrow, { id: signal.id })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={{ confirm: c.submit_confirm, attach: c.submit_attach, reject: c.submit_reject }[choice]}
      danger={choice === "reject"}
      busy={busy}
      error={error}
      checks={
        choice === "attach"
          ? [{ key: "incident", label: c.check_incident, ok: incidentId !== "" }]
          : choice === "reject"
            ? [{ key: "note", label: c.check_reason, ok: text !== "" }]
            : []
      }
      preview={
        <ComposerSummary
          code={signal.id}
          title={signal.title}
          marks={<Badge type={badge.type} label={badge.label} />}
          facts={[
            { label: c.type, value: typeLabel(signal.type, types, lang) },
            { label: c.place_fact, value: [signal.place, signal.region].filter(Boolean).join(" · ") },
            { label: c.source_fact, value: c.source[signal.source] },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.decision} hint={tpl(c.by, { name: signal.byName })} done>
        {signal.desc && (
          <p dir="auto" className="rounded-lg border-s-2 border-sec bg-surface-2/60 px-3 py-2 text-sm leading-relaxed text-fg [text-align:match-parent]">{signal.desc}</p>
        )}
        <ChoiceTiles
          label={c.decision}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-3"
          tiles={[
            { value: "confirm", icon: UI_ICONS.check, title: c.confirm, sub: c.confirm_sub },
            { value: "attach", icon: UI_ICONS.paperclip, title: c.attach, sub: c.attach_sub },
            { value: "reject", icon: UI_ICONS.close, title: c.reject, sub: c.reject_sub },
          ]}
          value={choice}
          onChange={setChoice}
        />
      </ComposerStep>
      {choice === "confirm" && (
        <ComposerStep index={2} title={c.severity_fact} done>
          <ChoiceTiles label={c.severity_fact} hideLabel compact columns="grid-cols-1 sm:grid-cols-3" tiles={SEVERITY_TILES(t)} value={sev} onChange={setSev} />
        </ComposerStep>
      )}
      {choice === "attach" && (
        <ComposerStep index={steps.incident} title={c.incident} done={incidentId !== ""}>
          {open.length === 0 ? (
            <p className="text-sm text-fg-2">{c.incident_none}</p>
          ) : (
            <label className="block">
              <span className={COMPOSE_LABEL}>{m.dispositif.about.incident}</span>
              <select className={COMPOSE_INPUT} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
                <option value="" disabled>{c.incident_pick}</option>
                {open.map((i) => (
                  <option key={i.id} value={i.id}>
                    {`${i.id} · ${i.titre} · ${tpl(m.dispositif.activate.unit_far, { km: f.n(Math.round(i.km)) })}`}
                  </option>
                ))}
              </select>
            </label>
          )}
        </ComposerStep>
      )}
      <ComposerStep index={steps.note} last title={choice === "reject" ? c.note_required : c.note} done={text !== ""} optional={choice === "reject" ? undefined : m.dispositif.about.optional}>
        <textarea aria-label={choice === "reject" ? c.note_required : c.note} dir="auto" rows={3} className={COMPOSE_INPUT} value={note} maxLength={SIGNAL_LIMITS.note} placeholder={choice === "reject" ? c.note_ph : undefined} onChange={(e) => setNote(e.target.value)} />
      </ComposerStep>
    </ComposerModal>
  );
}
