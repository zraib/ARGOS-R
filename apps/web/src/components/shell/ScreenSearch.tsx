"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { AREAS, areaLabel, areaVisible, itemVisible, navLabel, type AreaKey, type NavItem } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";

interface Row {
  item: NavItem;
  area: AreaKey;
  label: string;
  desc: string;
  areaName: string;
  /** Texte de recherche, sans accents ni majuscules. */
  hay: string;
}

/** Minuscules sans accents : « répartition » se trouve en tapant « repart ». */
function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * « Aller à un écran » : le bouton de la barre du haut et sa palette.
 *
 * Avec quatre sections et une quarantaine d'écrans, on ne cherche pas dans les
 * menus un écran dont on connaît le nom : on le tape. La palette ne propose que
 * ce que la session voit. Raccourci : la touche « / », hors champ de saisie.
 */
export function ScreenSearch() {
  const t = useDict();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const area of AREAS) {
      if (!areaVisible(area, ctx)) continue;
      const areaName = areaLabel(area.key, t);
      const items = [area.home, ...area.groups.flatMap((g) => g.items)].filter((it) => itemVisible(it, ctx));
      for (const item of items) {
        const label = navLabel(item.key, t);
        const desc = sh.desc[item.key];
        out.push({ item, area: area.key, label, desc, areaName, hay: fold(`${label} ${areaName} ${desc}`) });
      }
    }
    return out;
  }, [ctx, t, sh]);

  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return rows;
    const words = q.split(/\s+/);
    return rows
      .filter((r) => words.every((w) => r.hay.includes(w)))
      // Un écran dont le NOM commence par la saisie passe devant ceux qui ne la
      // contiennent que dans leur description.
      .sort((a, b) => Number(fold(b.label).startsWith(q)) - Number(fold(a.label).startsWith(q)));
  }, [rows, query]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      // Une boîte de dialogue ou l'assistant tient déjà le clavier : ouvrir la
      // palette par-dessus enverrait le focus dans un champ qu'on ne voit pas.
      if (document.querySelector('[aria-modal="true"]:not([inert])')) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setCursor(0);
    // Le champ n'existe qu'une fois la palette rendue.
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const close = () => {
    setOpen(false);
    openerRef.current?.focus();
  };

  const go = (row: Row | undefined) => {
    if (!row) return;
    setOpen(false);
    router.push(row.item.href);
    // La palette disparaît avec le champ qui tenait le focus : il est posé sur
    // le contenu de l'écran que l'on vient d'ouvrir, pas laissé sur <body>.
    window.setTimeout(() => document.getElementById("contenu")?.focus(), 0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => (results.length ? (c + 1) % results.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => (results.length ? (c - 1 + results.length) % results.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[cursor]);
    } else if (e.key === "Tab") {
      // La palette ne contient qu'un champ : Tab ne doit pas partir derrière le voile.
      e.preventDefault();
    }
  };

  return (
    <>
      <button
        ref={openerRef}
        onClick={() => setOpen(true)}
        aria-label={sh.top_search}
        aria-haspopup="dialog"
        className="cible-tactile flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg lg:h-9 lg:w-9 2xl:w-56 2xl:justify-start 2xl:border-line 2xl:bg-surface-2 2xl:px-3 dark:2xl:bg-surface"
      >
        <Icon path={UI_ICONS.search} size={17} />
        <span className="hidden flex-1 truncate text-start text-[13px] text-fg-3 2xl:block">{sh.top_search}</span>
        <kbd className="hidden rounded border border-line px-1.5 font-mono text-[11px] leading-5 text-fg-3 2xl:block">/</kbd>
      </button>

      {/* Rendue dans <body> : dans la barre du haut (z-30), son `z-[80]` ne
          vaudrait que 30 et les boutons flottants resteraient cliquables
          par-dessus son voile. */}
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[80] flex items-start justify-center px-3 pt-[12vh]" onKeyDown={onKeyDown}>
            <div aria-hidden className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={close} />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={sh.top_search}
              className="relative flex max-h-[70vh] w-full max-w-xl animate-fade-in-up flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-overlay"
            >
              <div className="flex items-center gap-3 border-b border-line px-4">
                <Icon path={UI_ICONS.search} size={18} className="shrink-0 text-fg-3" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={sh.top_search_placeholder}
                  aria-label={sh.top_search}
                  role="combobox"
                  aria-expanded="true"
                  aria-controls="iris-ecrans"
                  aria-activedescendant={results[cursor] ? `iris-ecran-${results[cursor].item.key}` : undefined}
                  aria-autocomplete="list"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-12 min-w-0 flex-1 border-0 bg-transparent text-sm text-fg outline-none placeholder:text-fg-3 focus-visible:outline-none"
                />
                <button onClick={close} className="flex min-h-[28px] items-center rounded-md border border-line px-1.5 font-mono text-[11px] text-fg-2 hover:text-fg max-lg:min-h-[44px] max-lg:px-2.5" aria-label={t.cp_close}>
                  {sh.top_search_esc}
                </button>
              </div>
              <ul ref={listRef} id="iris-ecrans" role="listbox" aria-label={sh.top_search} className="min-h-0 flex-1 overflow-y-auto p-2">
                {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-fg-3">{sh.top_search_empty}</li>}
                {results.map((r, i) => {
                  const active = i === cursor;
                  return (
                    <li
                      key={r.item.key}
                      id={`iris-ecran-${r.item.key}`}
                      data-index={i}
                      data-section={r.area}
                      role="option"
                      aria-selected={active}
                      onMouseMove={() => setCursor(i)}
                      onClick={() => go(r)}
                      className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${active ? "bg-surface-3" : ""}`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sec/10 text-sec">
                        <Icon path={r.item.icon} size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-fg">{r.label}</span>
                        <span className={`block truncate text-xs ${active ? "text-fg-2" : "text-fg-3"}`}>{r.desc}</span>
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-sec">{r.areaName}</span>
                    </li>
                  );
                })}
              </ul>
              <div className="hidden border-t border-line px-4 py-2 text-[11px] text-fg-3 sm:block">{sh.top_search_hint}</div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
