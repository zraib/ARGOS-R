"use client";

// ============================================================================
// IRIS — rendre compte de son entité
//
// Volontairement court : un état en un mot, et deux phrases facultatives. Les
// chiffres de l'entité partent avec, tels qu'IRIS les connaît à cet instant :
// on ne les ressaisit pas. Publié, le compte rendu est numéroté et figé.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { UI_ICONS } from "@/lib/icons";
import { Pill } from "@/components/ui/Pill";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { useAccountSide } from "@/lib/useAccountSide";
import type { PosteKind } from "@/lib/poste";
import type { Sitrep } from "@/lib/sitreps";
import { STATE_SIGNAL, STATE_TONE } from "@/components/poste/tones";

const STATES: readonly Sitrep["state"][] = ["nominal", "strained", "overwhelmed"];
const TEXT_MAX = 300;

export function SitrepModal({ kind, entityId, name, onClose, onSent }: { kind: PosteKind; entityId: string; name: string; onClose: () => void; onSent: () => void }) {
  const m = useModules();
  const p = m.poste;
  const goesTo = m.points.goes_to;
  const side = useAccountSide();
  const uid = useId();
  const publish = useArgos((s) => s.publishSitrep);
  const showToast = useArgos((s) => s.showToast);
  const [state, setState] = useState<Sitrep["state"] | "">("");
  const [needs, setNeeds] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!state || kind === "equipment") return;
    setBusy(true);
    setError(null);
    const ok = await publish({
      entityKind: kind,
      entityId,
      state,
      ...(needs.trim() ? { needs: needs.trim() } : {}),
      ...(next.trim() ? { nextPoint: next.trim() } : {}),
    }).catch(() => false);
    setBusy(false);
    if (!ok) {
      setError(p.sr_failed);
      return;
    }
    showToast(p.sr_sent);
    onSent();
    onClose();
  };

  return (
    <ComposerModal
      title={p.sr_title}
      eyebrow={p.sr_eyebrow.replace("{name}", name)}
      onClose={onClose}
      onSubmit={() => void send()}
      submitLabel={p.sr_send}
      submitIcon={UI_ICONS.send}
      busy={busy}
      error={error}
      checks={[{ key: "state", label: p.sr_check_state, ok: state !== "" }]}
      previewHint={`${goesTo[side]} ${p.sr_frozen}`}
      preview={
        <ComposerSummary
          title={name}
          marks={state ? <Pill tone={STATE_TONE[state]} label={p.sr_states[state].t} size="sm" /> : undefined}
          facts={[
            { label: p.sr_needs, value: <span dir="auto">{needs.trim() || "—"}</span> },
            { label: p.sr_next, value: <span dir="auto">{next.trim() || "—"}</span> },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={p.sr_step_state} hint={p.sr_step_state_hint} done={state !== ""}>
        <ChoiceTiles<Sitrep["state"]>
          label={p.sr_step_state}
          hideLabel
          compact
          columns="grid-cols-1 sm:grid-cols-3"
          value={state}
          onChange={setState}
          tiles={STATES.map((v) => ({ value: v, title: p.sr_states[v].t, sub: p.sr_states[v].s, signal: STATE_SIGNAL[v] }))}
        />
      </ComposerStep>
      <ComposerStep index={2} last title={p.sr_step_words} hint={p.sr_step_words_hint} optional={m.console.compose.optional} done={needs.trim() !== "" || next.trim() !== ""}>
        <div>
          <label htmlFor={`${uid}-needs`} className={COMPOSE_LABEL}>{p.sr_needs}</label>
          <textarea id={`${uid}-needs`} dir="auto" rows={2} maxLength={TEXT_MAX} className={`${COMPOSE_INPUT} resize-y`} value={needs} onChange={(e) => setNeeds(e.target.value)} />
        </div>
        <div>
          <label htmlFor={`${uid}-next`} className={COMPOSE_LABEL}>{p.sr_next}</label>
          <textarea id={`${uid}-next`} dir="auto" rows={2} maxLength={TEXT_MAX} className={`${COMPOSE_INPUT} resize-y`} value={next} onChange={(e) => setNext(e.target.value)} />
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
