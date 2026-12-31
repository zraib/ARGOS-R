"use client";

// ============================================================================
// IRIS — deux gestes sans retour sur une fiche : laisser la victime libre
// après soins, retirer une saisie en double (Super Administrateur)
// ============================================================================

import { ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import type { TriageVictim } from "@/lib/triage";
import { Category } from "./Category";
import { useTriageGesture } from "./useTriageGesture";

export function EndModal({ victim: v, gesture, onClose, onDone }: { victim: TriageVictim; gesture: "release" | "remove"; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const c = m.conduite.triage;
  const e = m.evacuation;
  const move = useArgos((s) => s.moveTriageVictim);
  const remove = useArgos((s) => s.deleteTriageVictim);
  const { busy, error, play } = useTriageGesture();
  const words =
    gesture === "release"
      ? { title: e.release_title, eyebrow: e.release_eyebrow, step: e.release_step, hint: e.release_hint, go: e.go.release }
      : { title: e.remove_title, eyebrow: e.remove_eyebrow, step: e.remove_step, hint: e.remove_hint, go: c.remove };

  const submit = async () => {
    const done = gesture === "release" ? await play(() => move(v.id, "release"), tpl(e.moved.release, { tag: v.tag })) : await play(() => remove(v.id), c.removed);
    if (done) onDone();
  };

  return (
    <ComposerModal
      title={tpl(words.title, { tag: v.tag })}
      eyebrow={words.eyebrow}
      size="lg"
      danger={gesture === "remove"}
      submitIcon={gesture === "remove" ? UI_ICONS.trash : UI_ICONS.check}
      submitLabel={words.go}
      onClose={onClose}
      onSubmit={() => void submit()}
      busy={busy}
      error={error}
      checks={[]}
      preview={
        <ComposerSummary
          code={v.id}
          title={<span dir="ltr" className="font-mono">{v.tag}</span>}
          marks={<Category color={v.color} meaning={false} />}
          facts={[
            { label: c.point_label, value: <span dir="auto">{v.pointName}</span> },
            { label: e.bed_section, value: <span dir="auto">{v.bed?.nom ?? "—"}</span> },
          ]}
        />
      }
    >
      <ComposerStep index={1} last title={words.step} hint={words.hint} done>
        {null}
      </ComposerStep>
    </ComposerModal>
  );
}
