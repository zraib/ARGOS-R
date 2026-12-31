"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Compteur affiché après le libellé. */
  count?: number;
}

/** Fondu des bords : dit qu'il reste des onglets hors champ, de ce côté-là. */
function fade(start: boolean, end: boolean, rtl: boolean): string | undefined {
  if (!start && !end) return undefined;
  const [left, right] = rtl ? [end, start] : [start, end];
  return `linear-gradient(to right, ${left ? "transparent, #000 28px" : "#000, #000"}, ${right ? "#000 calc(100% - 28px), transparent" : "#000"})`;
}

/**
 * Onglets en ligne : le sélecteur de vue d'un écran (« Liste / Archives »,
 * « Opérations / IA »…). Un seul choix actif, flèches gauche/droite au clavier.
 *
 * Trop large pour son conteneur (téléphone), la rangée défile ; un fondu sur le
 * bord signale ce qui dépasse, et l'onglet actif est ramené dans le champ.
 *
 * `label` nomme le groupe pour les lecteurs d'écran.
 *
 * Sans `controls`, la rangée est un choix exclusif (`radiogroup`) : elle ne
 * prétend pas commander un panneau qu'elle ne désigne pas. Avec `controls`
 * (l'identifiant de la région commutée), ce sont de vrais onglets : chaque
 * onglet porte `aria-controls` et l'identifiant `<controls>-<valeur>`, que la
 * région reprend dans `role="tabpanel" aria-labelledby`.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  controls,
  className = "",
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  controls?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [mask, setMask] = useState<string | undefined>(undefined);
  const compteurs = options.map((o) => o.count ?? "").join("|");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      // En RTL `scrollLeft` est négatif : on raisonne en distance au bord de départ.
      const x = Math.abs(el.scrollLeft);
      setMask(max > 2 ? fade(x > 2, x < max - 2, getComputedStyle(el).direction === "rtl") : undefined);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [options.length]);

  useEffect(() => {
    const el = ref.current;
    const tab = el?.querySelector<HTMLElement>('[data-actif="true"]');
    if (!el || !tab) return;
    // Défilement du conteneur seul : `scrollIntoView` ferait aussi bouger la page.
    const [a, b] = [tab.offsetLeft, tab.offsetLeft + tab.offsetWidth];
    if (a < el.scrollLeft) el.scrollLeft = a - 28;
    else if (b > el.scrollLeft + el.clientWidth) el.scrollLeft = b - el.clientWidth + 28;
    // Un compteur qui arrive élargit la rangée : l'onglet actif se ramène de nouveau.
  }, [value, compteurs]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step = (e.key === "ArrowRight") !== rtl ? 1 : -1;
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? options.length - 1 : (options.findIndex((o) => o.value === value) + step + options.length) % options.length;
    onChange(options[next].value);
    e.currentTarget.querySelectorAll<HTMLElement>("button")[next]?.focus();
  };

  return (
    <div className={`inline-flex max-w-full rounded-xl border border-line bg-surface-2 p-0.5 ${className}`}>
      <div
        ref={ref}
        role={controls ? "tablist" : "radiogroup"}
        aria-label={label}
        onKeyDown={onKeyDown}
        className="relative flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      >
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              {...(controls
                ? { role: "tab", id: `${controls}-${o.value}`, "aria-selected": active, "aria-controls": controls }
                : { role: "radio", "aria-checked": active })}
              data-actif={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(o.value)}
              // L'anneau de focus se trace À L'INTÉRIEUR de l'onglet : le
              // conteneur défile et rognerait un anneau tracé autour.
              className={`flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-[13px] font-medium transition-colors focus-visible:-outline-offset-2 max-lg:min-h-[44px] ${
                active ? "bg-surface text-fg shadow-card dark:bg-surface-3" : "text-fg-2 hover:text-fg"
              }`}
            >
              {o.label}
              {o.count !== undefined && (
                <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${active ? "bg-sec/15 text-fg" : "bg-surface-3 text-fg-2"}`}>{o.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
