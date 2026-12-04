import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

/**
 * Carte d'accès à un écran : icône à la couleur de la section, nom, chiffre
 * éventuel. Toute la carte est le lien.
 *
 * La couleur vient de `--sec` : la carte se colore selon le `data-section` de
 * son conteneur.
 */
export function ScreenCard({
  href,
  icon,
  label,
  meta,
}: {
  href: string;
  icon: string;
  label: string;
  /** Chiffre ou pastille posés à droite (compteur, état). */
  meta?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="carte group flex min-h-[56px] items-center gap-3 px-3.5 py-2.5 transition-colors duration-150 hover:border-sec/50"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sec/10 text-sec">
        <Icon path={icon} size={18} />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{label}</span>
      {meta}
      <Icon
        path={UI_ICONS.chevronRight}
        size={14}
        strokeWidth={2.2}
        className="shrink-0 text-fg-3 transition-colors group-hover:text-sec rtl:rotate-180"
        aria-hidden
      />
    </Link>
  );
}
