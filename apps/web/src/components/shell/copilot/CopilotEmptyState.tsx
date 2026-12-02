"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useDict } from "@/lib/store";

/** Le fil vide : accueil et trois questions pour commencer. */
export function CopilotEmptyState({
  suggestions,
  busy,
  onAsk,
}: {
  suggestions: { label: string; query: string }[];
  busy: boolean;
  onAsk: (query: string, display?: string) => void;
}) {
  const t = useDict();
  return (
    <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-7 py-6">
      <div className="flex w-full max-w-sm flex-col items-center text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-fill/15 text-accent">
          <Icon path={UI_ICONS.copilot} size={28} strokeWidth={1.6} />
        </span>
        <p className="mt-4 text-base font-semibold leading-snug text-fg">{t.cp_welcome}</p>
        <p className="mt-0.5 text-sm text-fg-2">{t.cp_welcome_q}</p>
        <p className="mt-2 text-xs leading-relaxed text-fg-3">{t.cp_empty_hint}</p>
      </div>
      <ul className="flex w-full max-w-sm flex-col gap-2">
        {suggestions.map((ex) => (
          <li key={ex.label}>
            <button
              type="button"
              onClick={() => onAsk(ex.query, ex.label)}
              disabled={busy}
              className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-2 text-start text-[13px] font-medium text-fg-2 transition-colors hover:border-accent/50 hover:text-fg disabled:opacity-40"
            >
              <span className="min-w-0 leading-snug">{ex.label}</span>
              <Icon
                path={UI_ICONS.chevronRight}
                size={14}
                strokeWidth={2.2}
                className="shrink-0 text-fg-3 transition-colors group-hover:text-accent rtl:rotate-180"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
