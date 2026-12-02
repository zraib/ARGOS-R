"use client";

import { useId } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useDict, type ArgosState, useModules } from "@/lib/store";
import type { WizardForm } from "@/lib/incidents/wizard";
import type { Lang } from "@/lib/types";
import { AttachmentsField } from "./AttachmentsField";
import { NrbcSection } from "./NrbcSection";
import { fieldCls, hintCls, labelCls } from "./styles";
import type { DraftGeneration } from "./useDraftGeneration";
import type { WizardActions } from "./useWizardForm";

/**
 * Étape 4 (dernière) — Détails. IA auto-génère en arrivant depuis les
 * DONNÉES STRUCTURÉES SAISIES : type incident + localisation (étape 2) +
 * bilan humain (étape 3) + moyens déployés (étape 3) + NRBC si concerné.
 * L'utilisateur n'a PLUS BESOIN d'écrire de mots-clés : la proposition est
 * entièrement dérivée des champs. L'IA se déclenche à l'entrée dans l'étape.
 * Titre et description sont ensuite MODIFIABLES librement par l'utilisateur.
 */
export function StepDetails({
  form,
  actions,
  ai,
  lang,
  nrbcSubstances,
}: {
  form: WizardForm;
  actions: WizardActions;
  ai: DraftGeneration;
  lang: Lang;
  nrbcSubstances: ArgosState["nrbcSubstances"];
}) {
  const t = useDict();
  const m = useModules();
  const wz = m.operations.wizard;
  const uid = useId();
  const regenBtn = "btn-discret cible-tactile shrink-0 px-2 py-1 text-xs";
  return (
    <div className="flex flex-col gap-4">
      {/* Proposer n'est pas valider : l'action principale de la boîte reste
          l'enregistrement, en pied d'assistant. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className={`min-w-0 flex-1 basis-60 ${hintCls}`}>{wz.ai_idle}</p>
        <button
          type="button"
          onClick={() => void ai.runAiGenerate()}
          disabled={!form.type || ai.aiBusy}
          aria-busy={ai.aiBusy}
          className="btn-secondaire cible-tactile text-sm"
        >
          <Icon path={ai.aiBusy ? UI_ICONS.refresh : UI_ICONS.sparkles} size={15} className={ai.aiBusy ? "animate-spin motion-reduce:animate-none" : ""} />
          {ai.aiGenerated ? t.f_ai_regenerate : t.f_ai_generate}
        </button>
      </div>

      {ai.aiGenerated ? (
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface-2 p-3">
          <p className="flex items-start gap-1.5 text-xs text-fg-2">
            <Icon path={UI_ICONS.sparkles} size={13} className="mt-0.5 shrink-0 text-accent" />
            {t.f_generated_hint}
          </p>

          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <label htmlFor={`${uid}-title`} className={`${labelCls} mb-0`}>{t.f_generated_title}</label>
              <button type="button" onClick={() => void ai.regenTitle()} disabled={ai.aiBusyT || ai.aiBusy} aria-busy={ai.aiBusyT} className={regenBtn}>
                <Icon path={UI_ICONS.refresh} size={12} className={ai.aiBusyT ? "animate-spin motion-reduce:animate-none" : ""} />
                {ai.aiBusyT ? t.f_ai_busy_title : t.f_ai_regen_title}
              </button>
            </div>
            <input id={`${uid}-title`} className={`${fieldCls} min-w-0`} value={form.title} onChange={(e) => actions.patch({ title: e.target.value })} placeholder={m.wizard.title_ph} />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <label htmlFor={`${uid}-desc`} className={`${labelCls} mb-0`}>{t.f_generated_desc}</label>
              <button type="button" onClick={() => void ai.regenDesc()} disabled={ai.aiBusyD || ai.aiBusy} aria-busy={ai.aiBusyD} className={regenBtn}>
                <Icon path={UI_ICONS.refresh} size={12} className={ai.aiBusyD ? "animate-spin motion-reduce:animate-none" : ""} />
                {ai.aiBusyD ? t.f_ai_busy_desc : t.f_ai_regen_desc}
              </button>
            </div>
            <textarea id={`${uid}-desc`} className={fieldCls} rows={4} value={form.desc} onChange={(e) => actions.patch({ desc: e.target.value })} placeholder={m.wizard.desc_ph} />
          </div>
        </div>
      ) : (
        <p role="status" className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-xs text-fg-2">
          {ai.aiBusy && <Icon path={UI_ICONS.sparkles} size={13} className="shrink-0 animate-pulse text-accent motion-reduce:animate-none" />}
          {ai.aiBusy ? wz.ai_running : wz.ai_waiting}
        </p>
      )}

      {form.type === "nrbc" && <NrbcSection form={form} lang={lang} substances={nrbcSubstances} onChange={actions.patch} />}

      <AttachmentsField files={form.files} onAdd={(names) => actions.update((f) => ({ files: [...f.files, ...names] }))} />
    </div>
  );
}
