"use client";

import { useEffect, useRef, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { LANGUAGES } from "@/components/shell/LanguageSwitch";

/**
 * Sélecteur de langue de la barre du haut : un globe, puis un menu (FR / AR /
 * EN). Fermé au clic extérieur et à Échap, qui rend le focus au bouton.
 */
export function LanguageMenu() {
  const lang = useArgos((s) => s.lang);
  const setLang = useArgos((s) => s.setLang);
  const a = useModules().admin;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = LANGUAGES.find((l) => l.id === lang);
  const label = `${a.lang_label} — ${current?.name ?? lang}`;

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        ref={buttonRef}
        onClick={() => setOpen((v) => !v)}
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className="cible-tactile flex items-center justify-center gap-1 rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg lg:h-9 lg:min-w-9 lg:px-1.5"
      >
        <Icon path={UI_ICONS.globe} size={18} />
        <span aria-hidden className="text-[10px] font-bold uppercase">
          {lang}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label={a.lang_label}
          className="absolute end-0 top-full z-50 mt-2 w-48 overflow-hidden rounded-xl border border-line bg-surface py-1.5 shadow-overlay"
        >
          {LANGUAGES.map((o) => {
            const active = lang === o.id;
            return (
              <button
                key={o.id}
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setLang(o.id);
                  setOpen(false);
                  buttonRef.current?.focus();
                }}
                className={`flex w-full items-center gap-2.5 px-4 py-2 text-[13px] font-medium transition-colors max-lg:min-h-[44px] ${
                  active ? "text-accent" : "text-fg-2 hover:bg-surface-3 hover:text-fg"
                }`}
              >
                <span aria-hidden className={`w-6 shrink-0 text-start text-[11px] font-semibold ${active ? "text-accent" : "text-fg-3"}`}>
                  {o.code}
                </span>
                <span className="flex-1 truncate text-start" lang={o.id}>
                  {o.name}
                </span>
                {active && <Icon path={UI_ICONS.check} size={13} strokeWidth={3} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
