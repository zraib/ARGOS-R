"use client";

// ============================================================================
// IRIS — inscrire à la main courante, ou corriger une ligne (ADR 0090)
//
// L'heure des faits d'abord : on écrit souvent après coup. Puis ce qui s'est
// passé et ce qui a été fait, et qui le lit. Une correction garde ce que la
// ligne disait.
// ============================================================================

import { useState } from "react";
import { AreaField, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, SIDE_ICONS, TextField } from "@/components/console";
import { COMPOSE_LABEL } from "@/components/console/Composer";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { LOG_LIMITS, logBody, logChanged, logDraftOf, logSaid, newLog, timeIssue, type LogAudience, type LogDraft, type LogEntryView } from "@/lib/logbook";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";
import { fromLocalInput } from "@/lib/victims";

const AGO = [0, 5, 15, 30] as const;

export function LogComposer({ incident, entry, onClose }: { incident: Incident; /** La ligne qu'on corrige. */ entry?: LogEntryView; onClose: () => void }) {
  const j = useModules().journal;
  const c = j.compose;
  const f = useFormat();
  const mine = useAccountSide();
  const side = entry?.side ?? mine;
  const act = useArgos((s) => s.logAct);
  const showToast = useArgos((s) => s.showToast);
  const [draft, setDraft] = useState<LogDraft>(() => (entry ? logDraftOf(entry) : newLog(Date.now())));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<LogDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const issue = timeIssue(draft.at, Date.now());
  const said = logSaid(draft);
  const at = fromLocalInput(draft.at);

  const submit = async () => {
    const body = logBody(draft, entry);
    if (!body) return;
    setBusy(true);
    setError(null);
    const res = await act(() => (entry ? api.amendLog(incident.id, entry.id, body) : api.writeLog(incident.id, body)));
    setBusy(false);
    if (!res.ok) return setError(res.detail ?? c.failed);
    showToast(tpl(entry ? c.amended : c.written, { n: f.n(res.data.n) }));
    onClose();
  };

  return (
    <ComposerModal
      title={entry ? tpl(c.title_edit, { n: f.n(entry.n) }) : c.title}
      eyebrow={tpl(c.eyebrow, { id: incident.id })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={entry ? c.submit_edit : c.submit}
      submitIcon={UI_ICONS.edit}
      busy={busy}
      error={error}
      blocked={!!entry && !logChanged(draft, entry)}
      checks={[
        { key: "when", label: c.check_when, ok: issue === null },
        { key: "what", label: c.check_what, ok: said },
      ]}
      previewHint={entry ? c.kept : undefined}
      preview={
        <ComposerSummary
          code={at && !issue ? f.when(at) : undefined}
          title={draft.event.trim() || draft.action.trim() || incident.titre}
          facts={[
            ...(draft.event.trim() && draft.action.trim() ? [{ label: c.action, value: <span dir="auto">{draft.action.trim()}</span> }] : []),
            ...(draft.source.trim() ? [{ label: c.source, value: <span dir="auto">{draft.source.trim()}</span> }] : []),
            { label: c.s_who, value: draft.audience === "all" ? c.all : c.side[side] },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.s_when} hint={c.s_when_hint} done={issue === null}>
        <div role="group" aria-label={c.quick}>
          <p className={COMPOSE_LABEL}>{c.quick}</p>
          <div className="flex flex-wrap gap-1.5">
            {AGO.map((min) => {
              const value = newLog(Date.now() - min * 60_000).at;
              const on = draft.at === value;
              return (
                <button
                  key={min}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ at: value })}
                  className={`h-9 rounded-full border px-3 text-[13px] font-medium transition-colors max-lg:h-11 ${on ? "border-accent bg-accent/10 text-fg" : "border-line bg-surface-2 text-fg-2 hover:border-line-strong hover:text-fg"}`}
                >
                  {min === 0 ? c.now : tpl(c.ago, { n: f.n(min) })}
                </button>
              );
            })}
          </div>
        </div>
        <TextField label={c.at} type="datetime-local" value={draft.at} onChange={(at) => set({ at })} error={issue === "missing" ? c.at_missing : issue === "future" ? c.at_future : null} className="sm:max-w-xs" />
      </ComposerStep>
      <ComposerStep index={2} title={c.s_what} hint={c.s_what_hint} done={said}>
        <AreaField label={c.event} rows={3} maxLength={LOG_LIMITS.text} placeholder={c.event_ph} value={draft.event} onChange={(event) => set({ event })} />
        <AreaField label={c.action} rows={3} maxLength={LOG_LIMITS.text} placeholder={c.action_ph} value={draft.action} onChange={(action) => set({ action })} />
        <TextField label={c.source} maxLength={LOG_LIMITS.source} placeholder={c.source_ph} value={draft.source} onChange={(source) => set({ source })} />
      </ComposerStep>
      <ComposerStep index={3} last title={c.s_who} done>
        <ChoiceTiles<LogAudience>
          label={c.s_who}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-2"
          value={draft.audience}
          onChange={(audience) => set({ audience })}
          tiles={[
            { value: "side", title: c.side[side], sub: c.side_hint[side], icon: SIDE_ICONS[side] },
            { value: "all", title: c.all, sub: c.all_hint[side], icon: UI_ICONS.users },
          ]}
        />
      </ComposerStep>
    </ComposerModal>
  );
}
