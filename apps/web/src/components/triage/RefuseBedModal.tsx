"use client";

// ============================================================================
// IRIS — un établissement ne peut pas recevoir la victime : il dit pourquoi
//
// Les motifs les plus courants se posent d'un doigt ; on complète si besoin.
// ============================================================================

import { useId, useState } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { TRIAGE_LIMITS, type TriageVictim } from "@/lib/triage";
import { Category } from "./Category";
import { useTriageGesture } from "./useTriageGesture";
import { useSpecialtyLabel } from "./VictimFields";

export function RefuseBedModal({ victim: v, onClose }: { victim: TriageVictim; onClose: () => void }) {
  const m = useModules();
  const e = m.evacuation;
  const uid = useId();
  const specialtyLabel = useSpecialtyLabel();
  const answer = useArgos((s) => s.answerBed);
  const { busy, error, play } = useTriageGesture();
  const [reason, setReason] = useState("");
  const said = reason.replace(/\s+/g, " ").trim();

  const submit = async () => {
    if (await play(() => answer(v.id, { accept: false, reason: said }), tpl(e.refused_done, { tag: v.tag }))) onClose();
  };

  return (
    <ComposerModal
      title={tpl(e.answer_title, { tag: v.tag })}
      eyebrow={e.answer_eyebrow}
      size="xl"
      danger
      submitIcon={UI_ICONS.send}
      submitLabel={e.answer_send}
      onClose={onClose}
      onSubmit={() => void submit()}
      busy={busy}
      error={error}
      checks={[{ key: "reason", label: e.check_reason, ok: said !== "" }]}
      previewHint={e.answer_hint}
      preview={
        <ComposerSummary
          code={v.id}
          title={<span dir="ltr" className="font-mono">{v.tag}</span>}
          marks={<Category color={v.color} />}
          facts={[
            { label: e.from, value: <span dir="auto">{v.pointName}</span> },
            { label: e.need, value: specialtyLabel(v.specialty) || e.specialty_none },
          ]}
        />
      }
    >
      <ComposerStep index={1} last title={e.answer_step} hint={e.answer_hint} done={said !== ""}>
        <div className="flex flex-wrap gap-2">
          {e.answer_reasons.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={said === r}
              onClick={() => setReason(r)}
              className={`min-h-[36px] rounded-lg border px-2.5 py-1.5 text-start text-xs font-semibold transition-colors max-lg:min-h-[44px] ${
                said === r ? "border-sec bg-sec/10 text-sec" : "border-line text-fg-2 hover:border-line-strong hover:text-fg"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor={`${uid}-reason`} className={COMPOSE_LABEL}>{e.answer_label}</label>
          <textarea id={`${uid}-reason`} dir="auto" rows={3} className={`${COMPOSE_INPUT} resize-y`} value={reason} maxLength={TRIAGE_LIMITS.reason} placeholder={e.answer_ph} onChange={(ev) => setReason(ev.target.value)} />
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
