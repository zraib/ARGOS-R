"use client";

import type { KeyboardEvent } from "react";
import { useArgos, useModules } from "@/lib/store";
import type { Lang } from "@/lib/types";

/**
 * Les trois langues, chacune nommée DANS sa langue : on reconnaît la sienne
 * sans savoir lire celle qui est affichée.
 */
export const LANGUAGES: readonly { id: Lang; code: string; name: string }[] = [
  { id: "fr", code: "FR", name: "Français" },
  { id: "ar", code: "AR", name: "العربية" },
  { id: "en", code: "EN", name: "English" },
];

/**
 * Sélecteur segmenté FR / AR / EN : un groupe de boutons radio (flèches au
 * clavier). `login` : compact, sur la scène des écrans d'accès ; `sidebar` :
 * pleine largeur, avec le nom de la langue (préférences du profil).
 */
export function LanguageSwitch({ variant = "sidebar" }: { variant?: "sidebar" | "login" }) {
  const lang = useArgos((s) => s.lang);
  const setLang = useArgos((s) => s.setLang);
  const a = useModules().admin;
  const wide = variant === "sidebar";

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step = (e.key === "ArrowRight") !== rtl ? 1 : -1;
    const next = (LANGUAGES.findIndex((l) => l.id === lang) + step + LANGUAGES.length) % LANGUAGES.length;
    setLang(LANGUAGES[next].id);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={a.lang_label}
      onKeyDown={onKeyDown}
      className={`items-center gap-0.5 rounded-xl border border-line bg-surface-2 p-0.5 ${wide ? "flex w-full" : "inline-flex"}`}
    >
      {LANGUAGES.map((l) => {
        const active = lang === l.id;
        return (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={l.name}
            title={l.name}
            lang={l.id}
            tabIndex={active ? 0 : -1}
            onClick={() => setLang(l.id)}
            className={`flex min-h-[32px] items-center justify-center rounded-[10px] px-2.5 text-[12px] font-semibold transition-colors max-lg:min-h-[44px] max-lg:min-w-[44px] ${
              wide ? "flex-1 gap-2" : ""
            } ${active ? "bg-surface text-fg shadow-card dark:bg-surface-3" : "text-fg-2 hover:text-fg"}`}
          >
            {/* Sur le segment actif (fond relevé), le gris le plus discret ne se lit plus. */}
            <span aria-hidden className={wide ? `text-[11px] ${active ? "text-fg-2" : "text-fg-3"}` : undefined}>
              {l.code}
            </span>
            {wide && <span aria-hidden>{l.name}</span>}
          </button>
        );
      })}
    </div>
  );
}
