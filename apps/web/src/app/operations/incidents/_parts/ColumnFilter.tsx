"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";

const PANEL_W = 208;

/**
 * Filtre de colonne façon tableur : chevron → cases à cocher.
 *
 * Le panneau est posé en `fixed`, à la position du chevron : dans la carte du
 * tableau, qui défile horizontalement, un panneau `absolute` serait rogné dès
 * que le filtrage ne laisse que deux ou trois lignes. Il se referme si la
 * page défile ou change de taille — sa position ne suivrait plus le chevron.
 *
 * `onClose` ne fait que fermer : le registre monte chaque filtre deux fois
 * (grille du téléphone, en-tête du tableau) et les deux écoutent la fenêtre —
 * deux bascules s'annuleraient.
 */
export function ColumnFilter({
  label, options, selected, open, onToggleOpen, onClose, onToggle, onClear, clearLabel,
}: {
  label: string;
  options: { value: string; label: string }[];
  selected: string[];
  open: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onToggle: (v: string) => void;
  onClear: () => void;
  clearLabel: string;
}) {
  const rg = useModules().operations.register;
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  // La fermeture est lue par référence : le parent en recrée une à chaque rendu.
  const close = useRef(onClose);
  close.current = onClose;
  const activeF = selected.length > 0;

  useLayoutEffect(() => {
    if (!open || !trigger.current) {
      setPlace(null);
      return;
    }
    const r = trigger.current.getBoundingClientRect();
    // Le panneau s'aligne sur le chevron et reste dans l'écran, quel que soit
    // le sens d'écriture.
    const left = Math.max(12, Math.min(r.left, window.innerWidth - PANEL_W - 12));
    setPlace({ top: r.bottom + 6, left, width: PANEL_W, maxHeight: Math.max(160, window.innerHeight - r.bottom - 18) });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onScroll = (e: Event) => {
      // Faire défiler la liste des options ne doit pas la refermer.
      if (panel.current?.contains(e.target as Node)) return;
      close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close.current();
      trigger.current?.focus();
    };
    const onResize = () => close.current();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="inline-flex min-w-0 items-center gap-1">
      <span className="truncate">{label}</span>
      <button
        ref={trigger}
        type="button"
        onClick={onToggleOpen}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={activeF ? tpl(rg.filter_on, { col: label, n: selected.length }) : tpl(rg.filter_by, { col: label })}
        className={`cible-tactile flex shrink-0 items-center justify-center gap-0.5 rounded-md p-0.5 transition-colors lg:px-1.5 lg:py-[5.5px] ${activeF ? "text-accent" : "text-fg-3 hover:text-fg"}`}
      >
        <Icon path={UI_ICONS.caretDown} size={13} strokeWidth={2.5} />
        {activeF && (
          <span aria-hidden className="rounded-full bg-accent-fill px-1 text-[10px] font-bold leading-[14px] text-accent-on">
            {selected.length}
          </span>
        )}
      </button>
      {open && place && (
        <>
          <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden="true" />
          <div
            ref={panel}
            role="group"
            aria-label={tpl(rg.filter_by, { col: label })}
            style={place}
            className="fixed z-50 overflow-y-auto rounded-xl border border-line bg-surface p-1 font-sans shadow-overlay"
          >
            {options.map((o) => {
              const on = selected.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => onToggle(o.value)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2.5 text-start text-sm font-medium normal-case tracking-normal text-fg transition-colors hover:bg-surface-3 lg:py-1.5 lg:text-[13px]"
                >
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${on ? "bg-accent-fill text-accent-on" : "border border-line-strong"}`}>
                    {on && <Icon path={UI_ICONS.check} size={11} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 break-words leading-snug">{o.label}</span>
                </button>
              );
            })}
            {options.length === 0 && <p className="px-2 py-2 text-xs normal-case tracking-normal text-fg-3">{rg.filter_none}</p>}
            {activeF && (
              <button
                type="button"
                onClick={onClear}
                className="mt-1 w-full rounded-lg border-t border-line px-2 py-2.5 text-start text-xs font-semibold normal-case tracking-normal text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg lg:py-1.5"
              >
                {clearLabel}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
