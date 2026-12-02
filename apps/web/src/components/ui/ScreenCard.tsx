import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

/**
 * Carte d'accès à un écran : icône à la couleur de la section, nom, une phrase
 * qui dit ce qu'on y trouve. Toute la carte est le lien.
 *
 * La couleur vient de `--sec` : la carte se colore selon le `data-section` de
 * son conteneur.
 */
export function ScreenCard({
  href,
  icon,
  label,
  desc,
  meta,
}: {
  href: string;
  icon: string;
  label: string;
  desc?: string;
  /** Chiffre ou pastille posés à droite (compteur, état). */
  meta?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="carte group flex min-h-[76px] items-start gap-3 p-3.5 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-px hover:border-sec/50 hover:shadow-raised motion-reduce:hover:translate-y-0"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sec/10 text-sec transition-colors group-hover:bg-sec/15">
        <Icon path={icon} size={19} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-fg">{label}</span>
        {desc && <span className="mt-0.5 block text-[13px] leading-snug text-fg-2">{desc}</span>}
      </span>
      {meta}
      <Icon
        path={UI_ICONS.chevronRight}
        size={14}
        strokeWidth={2.2}
        className="mt-1 shrink-0 text-fg-3 transition-colors group-hover:text-sec rtl:rotate-180"
        aria-hidden
      />
    </Link>
  );
}
