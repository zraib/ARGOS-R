"use client";

import { type KeyboardEvent, type RefObject } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useDict, useModules } from "@/lib/store";

/** Puces de questions rapides (quand le fil n'est pas vide) et zone de saisie. */
export function CopilotComposer({
  input,
  busy,
  hasMessages,
  suggestions,
  inputRef,
  onInput,
  onAsk,
}: {
  input: string;
  busy: boolean;
  hasMessages: boolean;
  suggestions: { label: string; query: string }[];
  inputRef: RefObject<HTMLInputElement | null>;
  onInput: (v: string) => void;
  onAsk: (query: string, display?: string) => void;
}) {
  const t = useDict();
  const a = useModules().admin;
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onAsk(input);
    }
  };
  return (
    <>
      {hasMessages && (
        <ul
          aria-label={a.cp_quick}
          className="flex shrink-0 gap-1.5 overflow-x-auto border-t border-line px-4 py-2 sm:flex-wrap sm:overflow-x-visible"
        >
          {suggestions.slice(0, 4).map((ex) => (
            <li key={ex.query} className="shrink-0">
              <button
                type="button"
                onClick={() => onAsk(ex.query, ex.label)}
                disabled={busy}
                className="flex min-h-[28px] items-center whitespace-nowrap rounded-full border border-line px-2.5 text-xs font-medium text-fg-2 transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-40 max-lg:min-h-[44px]"
              >
                {ex.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      <footer className="shrink-0 border-t border-line px-3 py-3 sm:px-4">
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 transition-colors focus-within:border-transparent focus-within:ring-2 focus-within:ring-accent-fill dark:border-line dark:bg-surface-2">
            <kbd dir="ltr" className="hidden shrink-0 rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-fg-3 dark:bg-surface-3 dark:text-fg-2 sm:block">⌘K</kbd>
            {/* L'anneau de focus est porté par le cadre (`focus-within`) : le
                champ, sans bord propre, n'en dessine pas un second. */}
            <input
              ref={inputRef}
              className="min-h-11 min-w-0 flex-1 bg-transparent py-2 text-base text-fg outline-none placeholder:text-fg-3 focus-visible:outline-none md:min-h-10 md:text-sm"
              placeholder={t.cp_input_ph}
              aria-label={t.cp_input_ph}
              value={input}
              onChange={(e) => onInput(e.target.value)}
              onKeyDown={onKey}
              disabled={busy}
            />
          </div>
          <button
            type="button"
            className="btn-primaire h-11 w-11 shrink-0 !px-0 md:h-10 md:w-10"
            onClick={() => onAsk(input)}
            disabled={busy || !input.trim()}
            aria-label={t.send}
            title={t.send}
          >
            <Icon path={UI_ICONS.send} size={16} strokeWidth={2} />
          </button>
        </div>
      </footer>
    </>
  );
}
