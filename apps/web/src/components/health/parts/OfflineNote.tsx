import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

/**
 * Le modèle local ne répond pas : on le DIT, sans alarme. Ce n'est pas une
 * panne de l'écran — les chiffres restent exacts, seule la rédaction change.
 * D'où une note neutre, et non un bandeau d'erreur.
 */
export function OfflineNote({ title, text, detail }: { title: string; text?: string; detail?: string | null }) {
  return (
    <div role="note" className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-fg-2">
        <Icon path={UI_ICONS.power} size={15} />
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-fg">{title}</p>
        {text && <p className="mt-0.5 text-xs leading-relaxed text-fg-2">{text}</p>}
        {detail && <p className="mt-1 break-words font-mono text-[11px] text-fg-3">{detail}</p>}
      </div>
    </div>
  );
}
