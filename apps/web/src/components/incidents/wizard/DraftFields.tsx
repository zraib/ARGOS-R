"use client";

import { AreaField, TextField } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useDict, useModules } from "@/lib/store";
import type { WizardForm } from "@/lib/incidents/wizard";
import type { Draft } from "./useDraft";

/** Le titre et la description : proposés, corrigés, ou reformulés par l'assistant. */
export function DraftFields({ form, draft }: { form: Pick<WizardForm, "type" | "title" | "desc">; draft: Draft }) {
  const t = useDict();
  const wz = useModules().operations.wizard;
  const help = (field: "title" | "desc") => {
    const busy = draft.busy === field;
    return (
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span>{draft.own[field] ? wz.draft_own : wz.draft_follows}</span>
        <button type="button" className="inline-flex items-center gap-1 font-semibold text-sec underline-offset-2 hover:underline disabled:opacity-50 max-lg:min-h-[44px]" onClick={() => void draft.reword(field)} disabled={!form.type || draft.busy !== null} aria-busy={busy}>
          <Icon path={busy ? UI_ICONS.loading : UI_ICONS.refresh} size={12} className={busy ? "animate-spin motion-reduce:animate-none" : ""} />
          {busy ? wz.draft_busy : wz.draft_reword}
        </button>
        {draft.own[field] && (
          <button type="button" className="font-semibold text-sec underline-offset-2 hover:underline max-lg:min-h-[44px]" onClick={() => draft.restore(field)} disabled={draft.busy !== null}>
            {wz.draft_restore}
          </button>
        )}
      </span>
    );
  };
  return (
    <>
      <TextField label={t.f_title} value={form.title} maxLength={200} onChange={(v) => draft.edit("title", v)} hint={help("title")} />
      <AreaField label={t.f_desc} value={form.desc} rows={4} onChange={(v) => draft.edit("desc", v)} hint={help("desc")} />
    </>
  );
}
