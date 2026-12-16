"use client";

// ============================================================================
// IRIS — saisie de la recherche des moyens, avec suggestions (ADR 0032)
//
// Une boîte combinée au sens de l'ARIA (`role="combobox"` + liste de
// suggestions) : la frappe filtre la liste en direct, et propose dès deux
// lettres les catégories de véhicule, immatriculations, modèles, articles,
// catégories d'article et entités qui commencent ainsi, avec le nombre de
// fiches que chacune trouve. Flèches
// haut/bas pour parcourir, Entrée pour choisir, Échap pour fermer (puis
// vider). La suggestion choisie peut resserrer la nature cherchée (une
// immatriculation ne cherche plus que des véhicules).
// ============================================================================

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { VEHICLE_KINDS } from "@/lib/roster";
import type { StockEntry, VehicleCard } from "@/lib/registres";
import { suggestMaterial, type MeansSuggestion } from "@/lib/materiel";

export function MeansCombobox({
  value,
  onChange,
  onPick,
  vehicles,
  stock,
  className = "",
}: {
  value: string;
  onChange: (q: string) => void;
  /** Une suggestion choisie (souris, Entrée). */
  onPick: (s: MeansSuggestion) => void;
  vehicles: readonly VehicleCard[];
  stock: readonly StockEntry[];
  className?: string;
}) {
  const m = useModules();
  const d = m.materiel;
  const kindLabels = m.capacite.roster.vehicle_kind;
  const uid = useId();
  const listId = `${uid}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const suggestions = useMemo(
    () => suggestMaterial(vehicles, stock, value, VEHICLE_KINDS, (k) => kindLabels[k]),
    [vehicles, stock, value, kindLabels],
  );
  const shown = open && suggestions.length > 0;
  const optionId = (i: number) => `${uid}-opt-${i}`;

  const pick = (s: MeansSuggestion) => {
    onPick(s);
    setOpen(false);
    setActive(-1);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((i) => (suggestions.length === 0 ? -1 : (i + 1) % suggestions.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((i) => (suggestions.length === 0 ? -1 : i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      if (shown && active >= 0 && suggestions[active]) {
        e.preventDefault();
        pick(suggestions[active]);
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

  return (
    <div className={`relative ${className}`}>
      <label htmlFor={`${uid}-input`} className="sr-only">{d.search_label}</label>
      <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
      <input
        ref={inputRef}
        id={`${uid}-input`}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={shown && active >= 0 ? optionId(active) : undefined}
        className="input-champ w-full ps-9 pe-10 text-base md:text-sm"
        placeholder={d.search_ph}
        value={value}
        autoComplete="off"
        spellCheck={false}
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
          className="absolute end-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-fg-3 hover:text-fg focus-visible:outline focus-visible:outline-2"
          aria-label={d.clear_search}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        >
          <Icon path={UI_ICONS.close} size={14} />
        </button>
      )}
      <ul
        id={listId}
        role="listbox"
        aria-label={d.suggestions}
        hidden={!shown}
        className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
      >
        {suggestions.map((s, i) => (
          <li
            key={`${s.kind}:${s.value}`}
            id={optionId(i)}
            role="option"
            aria-selected={i === active}
            className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 md:min-h-[36px] ${i === active ? "bg-surface-3" : "hover:bg-surface-2"}`}
            // La souris choisit avant que le champ ne perde le focus (qui fermerait la liste).
            onMouseDown={(e) => {
              e.preventDefault();
              pick(s);
            }}
            onMouseEnter={() => setActive(i)}
          >
            <span dir="auto" className="min-w-0 flex-1 truncate text-sm text-fg [text-align:match-parent]">
              <bdi>{s.value}</bdi>
            </span>
            <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-fg-3">{s.kind === "vkind" ? d.f_kind : d.sugg_kind[s.kind]}</span>
            <span className="w-16 shrink-0 text-end text-xs tabular-nums text-fg-2">
              {s.count === 1 ? d.sugg_one : tpl(d.sugg_count, { n: String(s.count) })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
