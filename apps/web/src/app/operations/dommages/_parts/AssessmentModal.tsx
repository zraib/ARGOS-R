"use client";

// ============================================================================
// IRIS — une fiche d'évaluation : constat en vigueur, réévaluation, historique
//
// La fiche est relue dans le magasin à chaque rendu : une réévaluation faite
// sur un autre poste s'y voit aussitôt. Une fiche retirée ailleurs ferme la
// fenêtre.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { trendOf, type DamageEvaluation } from "@/lib/damage";
import { ComposerModal, ComposerStep, ComposerSummary, RecordAction, RecordModal, RecordSection } from "@/components/console";
import { EvaluationFields, EvaluationNote, draftReady, useEvaluationFacts, type EvaluationDraft } from "./EvaluationFields";
import { failureText } from "./failure";
import { GRADE_KEY, GRADE_TONE, HAB } from "./tones";

export function AssessmentModal({ id, onClose }: { id: string; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.damage;
  const fmt = useFormat();
  const facts = useEvaluationFacts();
  const board = useArgos((s) => s.damageBoard);
  const reassessDamage = useArgos((s) => s.reassessDamage);
  const deleteDamage = useArgos((s) => s.deleteDamage);
  const showToast = useArgos((s) => s.showToast);
  const d = board?.assessments.find((x) => x.id === id) ?? null;
  const [mode, setMode] = useState<"view" | "reassess" | "remove">("view");
  const [draft, setDraft] = useState<EvaluationDraft>({ grade: "", habitability: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // Retirée sur un autre poste : plus rien à montrer.
  useEffect(() => {
    if (board && !d && !busy) onClose();
  }, [board, d, busy, onClose]);

  if (!d || !board) return null;
  const trend = trendOf(d);
  const anciennes = [...d.history].reverse();

  const reevaluer = () => {
    setDraft({ grade: d.grade, habitability: d.habitability, note: "" });
    setErreur(null);
    setMode("reassess");
  };

  const enregistrer = async () => {
    if (busy || !draftReady(draft)) return;
    setBusy(true);
    setErreur(null);
    const r = await reassessDamage(d.id, {
      grade: draft.grade,
      habitability: draft.habitability,
      ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
    });
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    showToast(c.reassessed);
    setMode("view");
  };

  const retirer = async () => {
    if (busy) return;
    setBusy(true);
    setErreur(null);
    const r = await deleteDamage(d.id);
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    showToast(c.removed);
    onClose();
  };

  const trendLabel = trend === "worse" ? c.trend_worse : trend === "better" ? c.trend_better : trend === "same" ? c.trend_same : null;

  const back = () => {
    setErreur(null);
    setMode("view");
  };
  const place = { label: c.zone_label, value: <span dir="auto">{d.zone}</span> };

  if (mode === "reassess")
    return (
      <ComposerModal
        title={`${c.reassess} — ${d.building}`}
        eyebrow={m.fenetres.eb.damage}
        onClose={back}
        onSubmit={() => void enregistrer()}
        submitLabel={c.submit_reassess}
        busy={busy}
        error={erreur}
        checks={[{ key: "grade", label: m.fenetres.ck.evaluated, ok: draftReady(draft) }]}
        preview={<ComposerSummary code={d.id} title={d.building} facts={[place, ...facts(draft, d)]} />}
      >
        <ComposerStep index={1} title={m.fenetres.step.evaluation} hint={c.reassess_hint} done={draftReady(draft)}>
          <EvaluationFields value={draft} onChange={setDraft} />
        </ComposerStep>
        <ComposerStep index={2} last title={m.fenetres.step.observation} optional={m.console.compose.optional} done={!!draft.note.trim()}>
          <EvaluationNote value={draft} onChange={setDraft} />
        </ComposerStep>
      </ComposerModal>
    );

  if (mode === "remove")
    return (
      <ComposerModal
        danger
        size="lg"
        title={`${c.remove} — ${d.id}`}
        eyebrow={m.fenetres.eb.damage}
        onClose={back}
        onSubmit={() => void retirer()}
        submitLabel={c.remove_yes}
        submitIcon={UI_ICONS.trash}
        busy={busy}
        error={erreur}
        preview={<ComposerSummary code={d.id} title={d.building} facts={[place, ...facts(d)]} />}
      >
        <ComposerStep index={1} last title={c.remove} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{tpl(c.remove_confirm, { id: d.id })}</p>
        </ComposerStep>
      </ComposerModal>
    );

  return (
    <RecordModal
      title={`${d.id} · ${d.building}`}
      eyebrow={m.fenetres.eb.damage}
      onClose={onClose}
      summary={<ComposerSummary code={d.id} title={d.building} facts={[place, ...facts(d), { label: c.col_when, value: fmt.dayTime(d.at) }]} />}
      actions={
        <>
          {board.canReassess && <RecordAction tone="main" icon={UI_ICONS.edit} label={c.reassess} onClick={reevaluer} />}
          {board.canDelete && <RecordAction tone="danger" icon={UI_ICONS.trash} label={c.remove} onClick={() => setMode("remove")} />}
        </>
      }
    >
      <RecordSection title={c.current} side={trendLabel && <span className={trend === "worse" ? "font-medium text-red-700 dark:text-danger-400" : ""}>{trendLabel}</span>}>
        <Evaluation e={d} />
      </RecordSection>
      {anciennes.length > 0 && (
        <RecordSection title={c.history}>
          <ol className="flex flex-col">
            {anciennes.map((e) => (
              <li key={`${e.at}-${e.assessor}`} className="border-b border-line/60 py-2.5 first:pt-0 last:border-b-0 last:pb-0">
                <Evaluation e={e} />
              </li>
            ))}
          </ol>
        </RecordSection>
      )}
    </RecordModal>
  );
}

/** Une évaluation : grade, habitabilité, observation, qui et quand. */
function Evaluation({ e }: { e: DamageEvaluation }) {
  const m = useModules();
  const c = m.conduite.damage;
  const fmt = useFormat();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Pill tone={GRADE_TONE[e.grade]} label={m.damage[GRADE_KEY[e.grade]]} />
        <Pill tone={HAB[e.habitability].tone} label={m.damage[HAB[e.habitability].key]} />
      </div>
      {e.note && <p dir="auto" className="whitespace-pre-line break-words text-sm leading-snug text-fg [text-align:match-parent]">{e.note}</p>}
      <p className="text-xs text-fg-2">
        <span dir="auto">{tpl(c.by_at, { name: e.assessorName || e.assessor, when: fmt.dayTime(e.at) })}</span>
      </p>
    </div>
  );
}
