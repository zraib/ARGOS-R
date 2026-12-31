"use client";

// ============================================================================
// IRIS — retrier une victime : la catégorie du moment, ce qu'il lui faut
//
// Choisir la même catégorie la confirme et date le nouvel examen.
// ============================================================================

import { useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { CareSpecialty } from "@/lib/field-hospitals";
import { retriageColors, type TriageColor, type TriageVictim } from "@/lib/triage";
import { Category } from "./Category";
import { ColorPicker } from "./ColorPicker";
import { useTriageGesture } from "./useTriageGesture";
import { NoteField, SpecialtyField, useSpecialtyLabel } from "./VictimFields";

export function RetriageModal({ victim: v, onClose }: { victim: TriageVictim; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.triage;
  const e = m.evacuation;
  const f = useFormat();
  const specialtyLabel = useSpecialtyLabel();
  const retriage = useArgos((s) => s.retriageVictim);
  const { busy, error, play } = useTriageGesture();
  const [color, setColor] = useState<TriageColor>(v.color);
  const [specialty, setSpecialty] = useState<CareSpecialty | "">((v.specialty as CareSpecialty | undefined) ?? "");
  const [note, setNote] = useState(v.note);

  const submit = async () => {
    if (await play(() => retriage(v.id, { color, note: note.trim(), specialty }), c.retriaged)) onClose();
  };

  return (
    <ComposerModal
      title={tpl(e.retriage_title, { tag: v.tag })}
      eyebrow={e.retriage_eyebrow}
      submitLabel={c.submit_retriage}
      onClose={onClose}
      onSubmit={() => void submit()}
      busy={busy}
      error={error}
      checks={[{ key: "color", label: e.check_color, ok: true }]}
      preview={
        <ComposerSummary
          code={v.id}
          title={<span dir="ltr" className="font-mono">{v.tag}</span>}
          marks={<Category color={color} meaning={false} />}
          facts={[
            { label: c.point_label, value: <span dir="auto">{v.pointName}</span> },
            { label: c.col_triaged, value: f.dayTime(v.triagedAt) },
            { label: e.need, value: specialtyLabel(specialty) || e.specialty_none },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={e.s_color} hint={v.stage === "evacuating" ? c.retriage_no_black : c.retriage_hint} done>
        <ColorPicker label={c.color_label} colors={retriageColors(v)} value={color} onChange={setColor} />
      </ComposerStep>
      <ComposerStep index={2} last title={e.s_care} optional={m.console.compose.optional} done={specialty !== "" || note.trim() !== ""}>
        <SpecialtyField value={specialty} onChange={setSpecialty} />
        <NoteField value={note} onChange={setNote} />
      </ComposerStep>
    </ComposerModal>
  );
}
