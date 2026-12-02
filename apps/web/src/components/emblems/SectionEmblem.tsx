import { Icon } from "@/components/ui/Icon";
import { AREA_ICONS, type SectionKey } from "@/lib/nav";

/**
 * Emblème d'une section.
 *
 * Contrat : un carré de `size` pixels, coloré par `--sec` (donc par le
 * `data-section` du conteneur ou, à défaut, par celui que pose l'emblème).
 * `live` demande la version animée, réservée à l'accueil ; ailleurs l'emblème
 * reste une image fixe.
 */
export function SectionEmblem({
  section,
  size = 96,
  live = false,
  className = "",
}: {
  section: SectionKey;
  size?: number;
  live?: boolean;
  className?: string;
}) {
  return (
    <span
      data-section={section}
      data-live={live || undefined}
      aria-hidden
      className={`relative flex shrink-0 items-center justify-center rounded-[28%] border border-sec/25 bg-sec/10 text-sec ${className}`}
      style={{ width: size, height: size }}
    >
      <Icon path={AREA_ICONS[section]} size={Math.round(size * 0.46)} strokeWidth={1.5} />
    </span>
  );
}
