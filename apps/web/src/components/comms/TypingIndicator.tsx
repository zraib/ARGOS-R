"use client";

import { useDict } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";

/** « Untel écrit… » — trois points qui respirent (voir `.anim-frappe`), et la phrase pour le lecteur d'écran. */
export function TypingIndicator({ nom, tone = "light" }: { nom: string; tone?: "light" | "dark" }) {
  const t = useDict();
  return (
    <div className={`flex items-center gap-2 text-xs ${tone === "dark" ? "text-white/70" : "text-fg-2"}`} role="status" aria-live="polite">
      <span className="anim-frappe inline-flex items-center gap-1 rounded-2xl border border-line bg-surface px-2.5 py-2 text-accent" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="min-w-0 truncate">{tpl(t.ch_typing, { nom })}</span>
    </div>
  );
}
