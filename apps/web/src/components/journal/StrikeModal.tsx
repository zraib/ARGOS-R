"use client";

import { useState } from "react";
import { AreaField, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { LOG_LIMITS, type LogEntryView } from "@/lib/logbook";
import { useArgos, useModules } from "@/lib/store";

/** Rayer une ligne de la main courante : elle reste, barrée, avec son motif. */
export function StrikeModal({ entry, onClose }: { entry: LogEntryView; onClose: () => void }) {
  const j = useModules().journal;
  const s = j.strike;
  const f = useFormat();
  const act = useArgos((x) => x.logAct);
  const showToast = useArgos((x) => x.showToast);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const why = reason.trim();
  const n = f.n(entry.n);
  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await act(() => api.strikeLog(entry.incidentId, entry.id, why));
    setBusy(false);
    if (!res.ok) return setError(res.detail ?? j.compose.failed);
    showToast(tpl(s.done, { n }));
    onClose();
  };
  return (
    <ComposerModal
      title={tpl(s.title, { n })}
      eyebrow={tpl(j.compose.eyebrow, { id: entry.incidentId })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={s.submit}
      submitIcon={UI_ICONS.close}
      danger
      busy={busy}
      error={error}
      size="lg"
      checks={[{ key: "why", label: s.check, ok: why !== "" }]}
      previewHint={s.hint}
      preview={<ComposerSummary code={f.when(entry.at)} title={<s>{entry.event ?? entry.action}</s>} facts={entry.event && entry.action ? [{ label: j.log.col.action, value: <span dir="auto">{entry.action}</span> }] : undefined} />}
    >
      <ComposerStep index={1} last title={s.step} hint={s.hint} done={why !== ""}>
        <AreaField label={s.reason} rows={3} maxLength={LOG_LIMITS.reason} placeholder={s.reason_ph} value={reason} onChange={setReason} />
      </ComposerStep>
    </ComposerModal>
  );
}
