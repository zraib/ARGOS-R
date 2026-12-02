"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useDict } from "@/lib/store";

export type ProviderStatus = "checking" | "online" | "offline";

/** Identifiant du panneau de réglages, pour `aria-controls`. */
export const COPILOT_SETTINGS_ID = "copilot-reglages";

/** En-tête du tiroir : titre, état du fournisseur (écrit), réglages, effacer, fermer. */
export function CopilotHeader({
  status,
  busy,
  showSettings,
  canClear,
  onToggleSettings,
  onClear,
  onClose,
}: {
  status: ProviderStatus;
  busy: boolean;
  showSettings: boolean;
  canClear: boolean;
  onToggleSettings: () => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const t = useDict();
  // L'état du fournisseur se LIT : une pastille seule, sous un titre, ne dit
  // rien à qui ne distingue pas le vert de l'ambre.
  const etat =
    status === "online"
      ? { dot: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-400", label: t.cp_ready }
      : status === "offline"
        ? { dot: "bg-amber-500", text: "text-amber-700 dark:text-amber-400", label: t.cp_det_only }
        : { dot: "bg-fg-3", text: "text-fg-3", label: t.cp_checking };
  // Commandes d'en-tête : 44 px sous lg (à 32 px au doigt, on vise la voisine
  // une fois sur deux).
  const commande =
    "cible-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-fill/15 text-accent">
        <Icon path={UI_ICONS.copilot} size={22} strokeWidth={1.7} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-sm font-semibold leading-tight text-fg">{t.cp_title}</h2>
        <p role="status" className={`mt-0.5 flex min-w-0 items-center gap-1.5 text-xs ${etat.text}`}>
          <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${etat.dot}`} />
          <span className="truncate">{etat.label}</span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onToggleSettings}
          disabled={busy}
          title={showSettings ? t.cp_settings_hide : t.cp_settings_show}
          aria-label={t.cp_settings}
          aria-expanded={showSettings}
          aria-controls={COPILOT_SETTINGS_ID}
          className={`${commande} ${showSettings ? "bg-surface-3 text-accent" : "text-fg-3 hover:bg-surface-3 hover:text-fg"}`}
        >
          <Icon path={UI_ICONS.sliders} size={16} />
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={busy || !canClear}
          title={!canClear ? t.cp_clear_empty : t.cp_clear}
          aria-label={t.cp_clear}
          className={`${commande} text-fg-3 hover:bg-danger-500/10 hover:text-danger-600 dark:hover:text-danger-400`}
        >
          <Icon path={UI_ICONS.trash} size={15} />
        </button>
        <button
          type="button"
          aria-label={t.cp_close}
          title={t.cp_close_esc}
          onClick={onClose}
          className={`${commande} text-fg-3 hover:bg-surface-3 hover:text-fg`}
        >
          <Icon path={UI_ICONS.close} size={16} strokeWidth={2} />
        </button>
      </div>
    </header>
  );
}
