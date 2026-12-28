import type { ReactNode } from "react";

/**
 * Panneau titré : la carte standard d'un écran. Un titre, une action
 * éventuelle à droite, puis le contenu.
 *
 * `flush` retire le rembourrage du corps (table, carte, liste bord à bord).
 */
export function Panel({
  title,
  subtitle,
  actions,
  flush = false,
  className = "",
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`carte flex min-w-0 flex-col ${className}`}>
      <header className="flex min-h-[48px] flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2.5">
        {/* Sous la largeur d'un titre lisible, les actions passent à la ligne. */}
        <div className="min-w-0 flex-1 basis-44">
          <h2 className="truncate text-sm font-semibold text-fg">{title}</h2>
          {subtitle && <p className="text-xs leading-snug text-fg-3">{subtitle}</p>}
        </div>
        {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={flush ? "min-h-0 flex-1" : "min-h-0 flex-1 p-4"}>{children}</div>
    </section>
  );
}
