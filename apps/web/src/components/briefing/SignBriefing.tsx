"use client";

// ============================================================================
// IRIS — relire, reprendre et signer le briefing (ADR 0091)
//
// On ne part jamais d'une page blanche : les données du moment sont déjà
// écrites, et le dernier briefing signé se reprend. Les deux textes vivent côte
// à côte : passer de l'un à l'autre ne perd pas ce qu'on y a corrigé.
// ============================================================================

import { useEffect, useRef, useState } from "react";
import { PartsEditor, usePartFacts } from "@/components/briefing/PartsEditor";
import { LIVE, type BriefingDesk } from "@/components/briefing/useBriefingDesk";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { runAssistantTask } from "@/lib/ai/client";
import { AI_ENABLED } from "@/lib/ai/config";
import { api } from "@/lib/api";
import { draftPrompt, readDraft, type PartTexts } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";

type Start = "live" | "last";

export function SignBriefing({ desk, onClose }: { desk: BriefingDesk; onClose: () => void }) {
  const { incident, live, side } = desk;
  const b = useModules().briefing;
  const c = b.compose;
  const f = useFormat();
  const act = useArgos((s) => s.briefAct);
  const showToast = useArgos((s) => s.showToast);
  /** Le dernier signé de CE côté : on ne reprend pas le texte que l'autre a donné. */
  const last = desk.signed.find((x) => !x.withdrawn && x.side === side);
  // Le texte de départ est figé à l'ouverture : il ne doit pas bouger sous la main de celui qui le reprend.
  const [bases] = useState<Record<Start, PartTexts>>(() => ({ live: live.own, last: last?.parts ?? live.own }));
  const [texts, setTexts] = useState(bases);
  const [start, setStart] = useState<Start>("live");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parts = texts[start];
  const change = (patch: Partial<PartTexts>) => setTexts((t) => ({ ...t, [start]: { ...t[start], ...patch } }));
  const facts = usePartFacts(parts, f.n);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await act(() => api.signBriefing(incident.id, parts));
    setBusy(false);
    if (!res.ok) return setError(res.detail ?? c.failed);
    showToast(tpl(c.done, { n: f.n(res.data.n) }));
    desk.pick(res.data.id);
    onClose();
  };

  return (
    <ComposerModal
      title={c.title}
      eyebrow={tpl(c.eyebrow, { id: incident.id })}
      size="2xl"
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit}
      submitIcon={UI_ICONS.edit}
      busy={busy}
      error={error}
      checks={[{ key: "situation", label: c.check, ok: parts.situation.trim() !== "" }]}
      previewHint={c.frozen}
      preview={<ComposerSummary code={incident.id} title={incident.titre} facts={facts} />}
    >
      <ComposerStep index={1} title={c.start} hint={`${c.intro} ${c.hint}`} done>
        {last && (
          <ChoiceTiles<Start>
            label={c.start}
            hideLabel
            columns="grid-cols-1 sm:grid-cols-2"
            value={start}
            onChange={setStart}
            tiles={[
              { value: LIVE, title: c.from_live, sub: c.from_live_hint, icon: UI_ICONS.refresh },
              { value: "last", title: tpl(c.from_last, { n: f.n(last.n) }), sub: c.from_last_hint, icon: UI_ICONS.file },
            ]}
          />
        )}
        <Assistant key={start} parts={parts} onDraft={change} />
      </ComposerStep>
      <PartsEditor parts={parts} base={bases[start]} first={2} onChange={change} />
    </ComposerModal>
  );
}

/** L'assistant rédige à partir des lignes, sans y ajouter : ce qu'il change se défait d'un geste. */
function Assistant({ parts, onDraft }: { parts: PartTexts; onDraft: (patch: PartTexts) => void }) {
  const b = useModules().briefing;
  const c = b.compose;
  const may = useCan("assistant:view") && AI_ENABLED;
  const online = useArgos((s) => s.assistantStatus?.online ?? false);
  const load = useArgos((s) => s.loadAssistantStatus);
  const [state, setState] = useState<"idle" | "busy" | "failed" | { refused: string }>("idle");
  const [before, setBefore] = useState<PartTexts | null>(null);
  const flight = useRef<AbortController | null>(null);
  useEffect(() => {
    if (may) void load();
    return () => flight.current?.abort();
  }, [may, load]);
  if (!may || !online) return null;

  const draft = async () => {
    const ctrl = new AbortController();
    flight.current = ctrl;
    setState("busy");
    const sent = parts;
    const res = await runAssistantTask("briefing-draft", draftPrompt(sent), ctrl.signal);
    if (ctrl.signal.aborted) return;
    const read = res.ok ? readDraft(res.text, sent) : null;
    if (!read) return setState("failed");
    setBefore(sent);
    onDraft(read.parts);
    setState({ refused: read.refused.map((k) => b.parts[k]).join(b.line.sep) });
  };
  const stop = () => {
    flight.current?.abort();
    setState("idle");
  };
  const done = typeof state === "object";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5">
      <p role="status" className="min-w-0 flex-1 basis-60 text-[13px] leading-snug text-fg-2">
        {state === "busy" ? c.ai_busy : state === "failed" ? c.ai_failed : done ? <>{c.ai_done}{state.refused && ` ${tpl(c.ai_kept, { list: state.refused })}`}</> : c.ai_hint}
      </p>
      {done && before ? (
        <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={() => { onDraft(before); setBefore(null); setState("idle"); }}>
          <Icon path={UI_ICONS.refresh} size={13} />
          {c.ai_undo}
        </button>
      ) : (
        <button type="button" className="btn-secondaire cible-tactile text-xs" aria-busy={state === "busy"} onClick={() => (state === "busy" ? stop() : void draft())}>
          <Icon path={state === "busy" ? UI_ICONS.close : UI_ICONS.sparkles} size={13} />
          {state === "busy" ? c.ai_stop : c.ai}
        </button>
      )}
    </div>
  );
}
