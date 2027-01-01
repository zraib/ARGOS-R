"use client";

// ============================================================================
// IRIS — donner un briefing à l'autre côté (ADR 0091)
//
// Les militaires n'envoient pas leur texte aux civils : ils leur en donnent un,
// sous le même numéro, sans les moyens qui ne leur sont pas partagés. Le serveur
// relit et nomme ce qui resterait.
// ============================================================================

import { useState } from "react";
import { PartsEditor, usePartFacts } from "@/components/briefing/PartsEditor";
import type { BriefingDesk } from "@/components/briefing/useBriefingDesk";
import { ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { api } from "@/lib/api";
import { civilDraft, namesIn, PARTS, type BriefingView, type PartTexts } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";

export function GiveBriefing({ desk, briefing, onClose }: { desk: BriefingDesk; briefing: BriefingView; onClose: () => void }) {
  const { incident, live, side } = desk;
  const b = useModules().briefing;
  const g = b.give;
  const f = useFormat();
  const act = useArgos((s) => s.briefAct);
  const showToast = useArgos((s) => s.showToast);
  const military = side === "military";
  const [base] = useState<PartTexts>(() => briefing.given?.parts ?? (military ? civilDraft(briefing.parts, live.civil, live.own, live.hidden) : briefing.parts));
  const [parts, setParts] = useState(base);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = f.n(briefing.n);
  const clean = PARTS.every((k) => namesIn(parts[k], military ? live.hidden : []).length === 0);
  const facts = usePartFacts(parts, f.n);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await act(() => api.giveBriefing(incident.id, briefing.id, parts));
    setBusy(false);
    if (!res.ok) return setError(res.detail ?? b.compose.failed);
    showToast(tpl(military ? g.done_military : g.done_civil, { n }));
    desk.pick(briefing.id);
    onClose();
  };

  return (
    <ComposerModal
      title={tpl(military ? g.title_military : g.title_civil, { n })}
      eyebrow={tpl(b.compose.eyebrow, { id: incident.id })}
      size="2xl"
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={g.submit}
      submitIcon={UI_ICONS.send}
      busy={busy}
      error={error}
      blocked={!!briefing.given && PARTS.every((k) => parts[k] === base[k])}
      checks={[{ key: "situation", label: b.compose.check, ok: parts.situation.trim() !== "" }, ...(military ? [{ key: "names", label: g.check_names, ok: clean }] : [])]}
      preview={<ComposerSummary code={incident.id} title={incident.titre} facts={facts} />}
    >
      <ComposerStep index={1} title={g.who} hint={military ? g.intro_military : g.intro_civil} done>{null}</ComposerStep>
      <PartsEditor parts={parts} base={base} first={2} forbidden={military ? live.hidden : undefined} onChange={(patch) => setParts((p) => ({ ...p, ...patch }))} />
    </ComposerModal>
  );
}
