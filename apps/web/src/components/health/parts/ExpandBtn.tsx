"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

/** Ouvre le détail d'un graphique (table et chiffres complets) dans une boîte de dialogue. */
export function ExpandBtn({ onClick, title }: { onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="cible-tactile flex h-8 w-8 items-center justify-center rounded-lg border border-line text-fg-3 transition-colors hover:border-line-strong hover:bg-surface-3 hover:text-fg"
    >
      <Icon path={UI_ICONS.expand} size={14} strokeWidth={2} />
    </button>
  );
}
