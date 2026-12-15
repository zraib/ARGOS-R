"use client";

// ============================================================================
// IRIS — une fiche d'évaluation : constat en vigueur, réévaluation, historique
//
// La fiche est relue dans le magasin à chaque rendu : une réévaluation faite
// sur un autre poste s'y voit aussitôt. Une fiche retirée ailleurs ferme la
// fenêtre.
// ============================================================================

import { useEffect, useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { trendOf, type DamageEvaluation } from "@/lib/damage";
import { FieldError, HINT } from "@/app/administration/_parts/AdminUI";
import { EvaluationFields, draftReady, type EvaluationDraft } from "./EvaluationFields";
import { failureText } from "./failure";
import { GRADE_KEY, GRADE_TONE, HAB } from "./tones";

export function AssessmentModal({ id, onClose }: { id: string; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.damage;
  const t = useDict();
  const uid = useId();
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

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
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

  return (
    <Modal open title={`${d.id} · ${d.building}`} onClose={busy ? () => {} : onClose} size="md">
      <div className="flex flex-col gap-5">
        <p dir="auto" className="text-sm text-fg-2 [text-align:match-parent]">{d.zone}</p>

        <section aria-labelledby={`${uid}-current`} className="flex flex-col gap-2">
          <h3 id={`${uid}-current`} className="surtitre">{c.current}</h3>
          <Evaluation e={d} />
          {trendLabel && (
            <p className={`text-xs font-medium ${trend === "worse" ? "text-red-700 dark:text-danger-400" : "text-fg-2"}`}>{trendLabel}</p>
          )}
        </section>

        {mode === "reassess" && (
          <form className="flex flex-col gap-3 border-t border-line pt-4" onSubmit={(e) => void enregistrer(e)} noValidate>
            <EvaluationFields id={uid} value={draft} onChange={setDraft} />
            <p className={`${HINT} mt-0`}>{c.reassess_hint}</p>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setMode("view")} disabled={busy}>
                {t.cancel}
              </button>
              <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={busy || !draftReady(draft)} aria-busy={busy}>
                <Icon path={UI_ICONS.check} size={14} />
                {c.submit_reassess}
              </button>
            </div>
          </form>
        )}

        {anciennes.length > 0 && (
          <section aria-labelledby={`${uid}-history`} className="flex flex-col gap-2">
            <h3 id={`${uid}-history`} className="surtitre">{c.history}</h3>
            <ol className="flex flex-col">
              {anciennes.map((e) => (
                <li key={`${e.at}-${e.assessor}`} className="border-b border-line/60 py-2.5 first:pt-0 last:border-b-0 last:pb-0">
                  <Evaluation e={e} />
                </li>
              ))}
            </ol>
          </section>
        )}

        {mode === "remove" && (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-danger-500/40 p-3">
            <p className="text-sm leading-relaxed text-fg">{tpl(c.remove_confirm, { id: d.id })}</p>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setMode("view")} disabled={busy}>
                {t.cancel}
              </button>
              <button type="button" className="btn-danger text-sm max-lg:min-h-[44px]" onClick={() => void retirer()} disabled={busy} aria-busy={busy}>
                <Icon path={UI_ICONS.trash} size={14} />
                {c.remove_yes}
              </button>
            </div>
          </div>
        )}

        {mode === "view" && (board.canReassess || board.canDelete) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            {board.canDelete && (
              <button type="button" className="btn-discret text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px]" onClick={() => { setErreur(null); setMode("remove"); }}>
                <Icon path={UI_ICONS.trash} size={14} />
                {c.remove}
              </button>
            )}
            {board.canReassess && (
              <button type="button" className="btn-primaire ms-auto text-sm max-lg:min-h-[44px]" onClick={reevaluer}>
                <Icon path={UI_ICONS.edit} size={14} />
                {c.reassess}
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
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
