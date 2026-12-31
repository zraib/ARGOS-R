"use client";

import { useId, useState } from "react";
import { ChipPicker, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { STAGE_TONE } from "@/components/releases/stages";
import { useCopyRelease } from "@/components/releases/useCopyRelease";
import { useReleaseGesture } from "@/components/releases/useReleaseGesture";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { api } from "@/lib/api";
import { UI_ICONS } from "@/lib/icons";
import { RELEASE_LIMITS, RELEASE_OUTLETS, type ReleaseOutlet, type ReleaseView } from "@/lib/releases";
import { useModules } from "@/lib/store";

type Props = { release: ReleaseView; onClose: () => void };

function Summary({ release: r }: { release: ReleaseView }) {
  const c = useModules().communiques;
  return <ComposerSummary code={r.id} title={r.title} marks={<Pill tone={STAGE_TONE[r.stage]} label={c.stages[r.stage]} size="sm" />} />;
}

function Note({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={COMPOSE_LABEL}>{label}</label>
      <textarea id={id} dir="auto" rows={4} maxLength={RELEASE_LIMITS.note} placeholder={placeholder} className={`${COMPOSE_INPUT} resize-y`} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** Le PC FAR ou le Wali renvoie le texte, avec ce qu'il faut changer. */
export function ReturnModal({ release, onClose }: Props) {
  const c = useModules().communiques;
  const g = c.give_back;
  const { busy, error, play } = useReleaseGesture();
  const [note, setNote] = useState("");
  const submit = async () => {
    if (await play(() => api.returnRelease(release.id, note.trim()), c.done_toast.returned)) onClose();
  };
  return (
    <ComposerModal
      title={g.title}
      eyebrow={g.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={g.submit}
      submitIcon={UI_ICONS.arrowLeft}
      busy={busy}
      error={error}
      size="lg"
      checks={[{ key: "note", label: g.note, ok: note.trim() !== "" }]}
      preview={<Summary release={release} />}
      previewHint={g.hint}
    >
      <ComposerStep index={1} last title={g.step} done={note.trim() !== ""}>
        <Note label={g.note} placeholder={g.ph} value={note} onChange={setNote} />
      </ComposerStep>
    </ComposerModal>
  );
}

/** La Cellule communication a envoyé le texte approuvé : elle dit par où. */
export function IssueModal({ release, onClose }: Props) {
  const c = useModules().communiques;
  const g = c.issue;
  const { busy, error, play } = useReleaseGesture();
  const { copy, copied } = useCopyRelease(release);
  const [outlets, setOutlets] = useState<ReleaseOutlet[]>([]);
  const submit = async () => {
    if (await play(() => api.issueRelease(release.id, { outlets }), c.done_toast.out)) onClose();
  };
  return (
    <ComposerModal
      title={g.title}
      eyebrow={g.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={g.submit}
      busy={busy}
      error={error}
      size="lg"
      checks={[{ key: "outlets", label: g.step_out, ok: outlets.length > 0 }]}
      preview={<Summary release={release} />}
      previewHint={g.hint}
    >
      <ComposerStep index={1} title={g.step_copy} hint={g.step_copy_hint} done={copied}>
        <button type="button" className="btn-secondaire cible-tactile text-sm" onClick={() => void copy()}>
          <Icon path={copied ? UI_ICONS.check : UI_ICONS.copy} size={14} />
          {copied ? c.done_toast.copied : c.acts.copy}
        </button>
      </ComposerStep>
      <ComposerStep index={2} last title={g.step_out} done={outlets.length > 0}>
        <ChipPicker legend={g.step_out} hideLegend options={RELEASE_OUTLETS.map((o) => ({ value: o, label: c.outlets[o] }))} value={outlets} onChange={setOutlets} />
      </ComposerStep>
    </ComposerModal>
  );
}

export function DropModal({ release, onClose }: Props) {
  const m = useModules();
  const c = m.communiques;
  const g = c.drop;
  const { busy, error, play } = useReleaseGesture();
  const [note, setNote] = useState("");
  const submit = async () => {
    if (await play(() => api.dropRelease(release.id, note.trim() || undefined), c.done_toast.dropped)) onClose();
  };
  return (
    <ComposerModal title={g.title} eyebrow={g.eyebrow} onClose={onClose} onSubmit={() => void submit()} submitLabel={g.submit} submitIcon={UI_ICONS.archive} danger busy={busy} error={error} size="lg" preview={<Summary release={release} />}>
      <ComposerStep index={1} last title={g.step} optional={m.console.compose.optional} done={note.trim() !== ""}>
        <Note label={g.note} placeholder={g.ph} value={note} onChange={setNote} />
      </ComposerStep>
    </ComposerModal>
  );
}
