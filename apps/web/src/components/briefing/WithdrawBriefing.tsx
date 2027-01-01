"use client";

import { useState } from "react";
import type { BriefingDesk } from "@/components/briefing/useBriefingDesk";
import { AreaField, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { api } from "@/lib/api";
import { BRIEFING_LIMITS, linesOf, type BriefingView } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";

/** Retirer un briefing signé par erreur : il reste dans la liste, et ne fait plus foi. */
export function WithdrawBriefing({ desk, briefing, onClose }: { desk: BriefingDesk; briefing: BriefingView; onClose: () => void }) {
  const b = useModules().briefing;
  const w = b.withdraw;
  const f = useFormat();
  const act = useArgos((s) => s.briefAct);
  const showToast = useArgos((s) => s.showToast);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const why = reason.trim();
  const n = f.n(briefing.n);
  const hint = briefing.given ? w.hint_given : w.hint;
  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await act(() => api.withdrawBriefing(briefing.incidentId, briefing.id, why));
    setBusy(false);
    if (!res.ok) return setError(res.detail ?? b.compose.failed);
    showToast(tpl(w.done, { n }));
    desk.pick(briefing.id);
    onClose();
  };
  return (
    <ComposerModal
      title={tpl(w.title, { n })}
      eyebrow={tpl(b.compose.eyebrow, { id: briefing.incidentId })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={w.submit}
      submitIcon={UI_ICONS.close}
      danger
      busy={busy}
      error={error}
      size="lg"
      checks={[{ key: "why", label: w.check, ok: why !== "" }]}
      preview={<ComposerSummary code={f.when(briefing.at)} title={linesOf(briefing.parts.situation)[0] ?? tpl(b.view.number, { n })} />}
    >
      <ComposerStep index={1} last title={w.step} hint={hint} done={why !== ""}>
        <AreaField label={w.reason} rows={3} maxLength={BRIEFING_LIMITS.reason} placeholder={w.reason_ph} value={reason} onChange={setReason} />
      </ComposerStep>
    </ComposerModal>
  );
}
