"use client";

import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ICON_BTN } from "@/app/administration/_parts/AdminUI";

/**
 * Mot de passe provisoire : masqué par défaut, révélable et copiable. Sobre —
 * un code d'accès ne doit pas être ce que l'écran montre le plus fort.
 */
export function CodeCell({
  hasCode, code, name, onReveal, onCopy,
}: {
  hasCode: boolean;
  code?: string;
  /** Nom du compte, pour nommer les deux commandes. */
  name: string;
  onReveal: () => void;
  onCopy: () => void;
}) {
  const m = useModules();
  const a = m.admin;
  if (!hasCode) {
    return (
      <span className="text-fg-3">
        <span aria-hidden>{m.users.no_code}</span>
        <span className="sr-only">{a.us_no_code}</span>
      </span>
    );
  }
  const revelation = code ? m.users.hide : m.users.reveal;
  return (
    <div className="flex items-center gap-0.5">
      {/* Sens de lecture forcé : un code latin ne se retourne pas en arabe. */}
      <span dir="ltr" className={`me-1 whitespace-nowrap font-mono text-xs tabular-nums ${code ? "select-all text-fg" : "text-fg-3"}`}>
        {code ?? <span aria-hidden>••••-••••</span>}
        {!code && <span className="sr-only">{a.us_code_hidden}</span>}
      </span>
      <button type="button" title={revelation} aria-label={`${revelation} — ${name}`} aria-pressed={!!code} className={ICON_BTN} onClick={onReveal}>
        <Icon path={code ? UI_ICONS.eyeOff : UI_ICONS.eye} size={15} />
      </button>
      <button type="button" title={m.users.copy_code} aria-label={`${m.users.copy_code} — ${name}`} className={ICON_BTN} onClick={onCopy}>
        <Icon path={UI_ICONS.copy} size={14} />
      </button>
    </div>
  );
}
