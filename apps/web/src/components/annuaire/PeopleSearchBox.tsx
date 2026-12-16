"use client";

// ============================================================================
// IRIS — écran Personnel : la saisie de recherche et ses suggestions
//
// Une boîte combinée accessible (motif ARIA « combobox » à liste) : la saisie
// filtre la liste en direct ; dès deux lettres, des suggestions — spécialités,
// compétences, fonctions, personnes, entités — se proposent, regroupées par
// famille et comptées. Flèches haut et bas pour les parcourir, Entrée pour en
// prendre une, Échap pour fermer la liste (puis pour vider la saisie).
// ============================================================================

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useNombre } from "@/components/opsnet/OpsnetParts";
import { suggestPeople, type PersonCard, type Suggestion } from "@/lib/registres";
import { groupSuggestions } from "@/lib/annuaire";

export function PeopleSearchBox({
  people,
  value,
  onChange,
  onPick,
}: {
  people: readonly PersonCard[];
  value: string;
  onChange: (q: string) => void;
  /** Une suggestion choisie (la page décide : saisie remplacée ou filtre posé). */
  onPick: (s: Suggestion) => void;
}) {
  const a = useModules().annuaire;
  const nombre = useNombre();
  const uid = useId();
  const listId = `${uid}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const suggestions = useMemo(() => suggestPeople(people, value), [people, value]);
  const groups = useMemo(() => groupSuggestions(suggestions), [suggestions]);
  // L'ordre de parcours au clavier suit l'ordre affiché (par famille).
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const shown = open && flat.length > 0;
  const optionId = (i: number) => `${uid}-opt-${i}`;

  const pick = (s: Suggestion) => {
    onPick(s);
    setOpen(false);
    setActive(-1);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((i) => (flat.length === 0 ? -1 : (i + 1) % flat.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((i) => (flat.length === 0 ? -1 : i <= 0 ? flat.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      if (shown && active >= 0 && flat[active]) {
        e.preventDefault();
        pick(flat[active]);
      } else {
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      if (shown) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (value) {
        e.preventDefault();
        onChange("");
      }
    }
  };

  let index = -1;
  return (
    <div className="relative">
      <label htmlFor={`${uid}-q`} className="sr-only">{a.search_label}</label>
      <div className="relative">
      <Icon path={UI_ICONS.search} size={18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-fg-3" />
      <input
        ref={inputRef}
        id={`${uid}-q`}
        type="text"
        role="combobox"
        dir="auto"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={shown && active >= 0 ? optionId(active) : undefined}
        aria-describedby={`${uid}-hint`}
        autoComplete="off"
        spellCheck={false}
        placeholder={a.search_ph}
        value={value}
        className="input-champ h-12 w-full ps-11 pe-11 text-base [text-align:match-parent]"
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKey}
      />
      {value && (
        <button
          type="button"
          className="absolute end-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-fg-3 hover:text-fg focus-visible:outline focus-visible:outline-2"
          aria-label={a.clear_search}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        >
          <Icon path={UI_ICONS.close} size={16} />
        </button>
      )}
      </div>
      <p id={`${uid}-hint`} className="mt-1.5 text-xs leading-snug text-fg-3">{a.search_hint}</p>
      <p className="sr-only" role="status" aria-live="polite">{shown ? tpl(a.suggest_open, { n: nombre(flat.length) }) : ""}</p>

      <div
        id={listId}
        role="listbox"
        aria-label={a.suggestions}
        hidden={!shown}
        className="absolute inset-x-0 top-12 z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-lg"
      >
        {groups.map((g) => (
          <div key={g.kind} role="group" aria-labelledby={`${uid}-g-${g.kind}`} className="py-0.5">
            <div id={`${uid}-g-${g.kind}`} role="presentation" className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
              {a.suggest_kind[g.kind]}
            </div>
            {g.items.map((s) => {
              index += 1;
              const i = index;
              const actif = i === active;
              return (
                <div
                  key={`${s.kind}-${s.value}`}
                  id={optionId(i)}
                  role="option"
                  aria-selected={actif}
                  className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm md:min-h-0 ${actif ? "bg-surface-3 text-fg" : "text-fg hover:bg-surface-2"}`}
                  // `mousedown` avant le `blur` de la saisie : sinon la liste se ferme avant le clic.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(s);
                  }}
                  onMouseEnter={() => setActive(i)}
                >
                  <span dir="auto" className="min-w-0 flex-1 truncate [text-align:match-parent]"><bdi>{s.value}</bdi></span>
                  <span className="shrink-0 text-xs tabular-nums text-fg-3">
                    {s.count === 1 ? a.suggest_count_one : tpl(a.suggest_count, { n: nombre(s.count) })}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
