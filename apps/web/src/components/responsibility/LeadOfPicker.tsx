"use client";

// ============================================================================
// IRIS — « Responsable de » : l'entité qu'un compte commande ou dirige
//
// L'autre bout de la désignation (ADR 0035). Une unité, un établissement, un
// hôpital de campagne, un abri ou un site mortuaire créé sans responsable
// (la personne n'avait pas encore de compte) se rattache ici, en créant le
// compte : on choisit la nature, on cherche l'entité, et l'enregistrement du
// compte écrit la désignation sur la fiche. Ce que la fiche avait déjà comme
// responsable est dit avant d'être remplacé.
// ============================================================================

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD } from "@/app/administration/_parts/AdminUI";
import { LEAD_KINDS, fold, leadText, type EntityLead, type LeadKind } from "@/lib/leads";

export interface LeadTarget {
  kind: LeadKind;
  id: string;
}

export interface LeadEntity extends LeadTarget {
  nom: string;
  place: string;
  lead: EntityLead | null;
  /** L'établissement d'un hôpital de campagne (vide s'il est autonome). */
  hid?: string;
}

/** Les capacités qu'on peut faire diriger, de toutes natures, telles que l'écran les a chargées. */
export function useLeadEntities(): LeadEntity[] {
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const shelters = useArgos((s) => s.catalog.shelters);
  const morgues = useArgos((s) => s.morgues);
  return useMemo(
    () => [
      ...units.map((u) => ({ kind: "unit" as const, id: u.id, nom: u.nom, place: u.ville, lead: u.lead ?? null })),
      ...hospitals.map((h) => ({ kind: "hospital" as const, id: h.id, nom: h.nom, place: h.ville, lead: h.lead ?? null })),
      ...fieldHosps.map((f) => ({ kind: "field_hospital" as const, id: f.id, nom: f.nom, place: "", lead: f.lead ?? null, hid: f.hid })),
      ...shelters.map((s) => ({ kind: "shelter" as const, id: s.id, nom: s.nom, place: s.ville, lead: s.lead ?? null })),
      // Une morgue mobile repliée ne se dirige plus.
      ...morgues
        .filter((x) => !(x.kind === "mobile" && !x.deployment))
        .map((x) => ({ kind: "morgue" as const, id: x.id, nom: x.nom, place: x.ville, lead: x.lead ?? null })),
    ],
    [units, hospitals, fieldHosps, shelters, morgues],
  );
}

/** L'entité qu'un compte dirige déjà (la première trouvée), pour l'édition d'un compte. */
export function leadTargetOf(entities: readonly LeadEntity[], matricule: string | undefined): LeadTarget | null {
  if (!matricule) return null;
  const m = matricule.toLowerCase();
  const e = entities.find((x) => x.lead?.matricule.toLowerCase() === m);
  return e ? { kind: e.kind, id: e.id } : null;
}

export function LeadOfPicker({
  value,
  onChange,
  matricule,
  inputId,
}: {
  value: LeadTarget | null;
  onChange: (next: LeadTarget | null) => void;
  /** Le compte édité : une fiche qu'il tient déjà n'est pas « tenue par un autre ». */
  matricule?: string;
  inputId?: string;
}) {
  const m = useModules();
  const l = m.console.lead;
  const entities = useLeadEntities();
  const uid = useId();
  const [kind, setKind] = useState<LeadKind>(value?.kind ?? "unit");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return entities
      .filter((e) => e.kind === kind)
      .filter((e) => words.every((w) => fold(`${e.nom} ${e.place} ${e.id}`).includes(w)))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
      .slice(0, 8);
  }, [entities, kind, q]);

  // La liste s'ouvre dans le fil du formulaire : on l'amène à l'écran.
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView({ block: "nearest" });
  }, [open, results.length]);

  const chosen = value ? entities.find((e) => e.kind === value.kind && e.id === value.id) : undefined;
  const autre = (e: LeadEntity | undefined) => (e?.lead && e.lead.matricule.toLowerCase() !== (matricule ?? "").toLowerCase() ? e.lead : null);
  const pick = (e: LeadEntity) => {
    onChange({ kind: e.kind, id: e.id });
    setQ("");
    setOpen(false);
  };
  const onKey = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (ev.key === "Enter" && open && results[active]) {
      ev.preventDefault();
      pick(results[active]);
    } else if (ev.key === "Escape" && open) {
      ev.stopPropagation();
      setOpen(false);
    }
  };

  if (value) {
    const held = autre(chosen);
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-3">{l.of_kinds[value.kind]}</p>
            <p className="truncate text-sm font-semibold text-fg">{chosen?.nom ?? value.id}</p>
            <p className="truncate text-xs text-fg-3">
              <span className="font-mono">{value.id}</span>
              {chosen?.place ? ` · ${chosen.place}` : ""}
            </p>
          </div>
          <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => onChange(null)}>
            {l.clear}
          </button>
        </div>
        {held && (
          <p className="flex items-start gap-1.5 text-xs leading-snug text-amber-700 dark:text-amber-400">
            <Icon path={UI_ICONS.alert} size={13} className="mt-0.5 shrink-0" />
            {tpl(l.of_held, { name: leadText(held) })}
          </p>
        )}
      </div>
    );
  }

  const listId = `${uid}-list`;
  const optId = (i: number) => `${uid}-opt-${i}`;
  return (
    <div className="flex flex-col gap-2.5">
      <div role="radiogroup" aria-label={l.of_title} className="flex flex-wrap gap-1.5">
        {LEAD_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => {
              setKind(k);
              setActive(0);
            }}
            className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors max-lg:min-h-[44px] ${
              kind === k ? "border-sec bg-sec/10 text-sec" : "border-line text-fg-2 hover:border-line-strong hover:text-fg"
            }`}
          >
            {l.of_kinds[k]}
          </button>
        ))}
      </div>
      <div className="relative">
        <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-label={`${l.of_title} : ${l.of_kinds[kind]}`}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? optId(active) : undefined}
          autoComplete="off"
          dir="auto"
          className={`${FIELD} ps-9`}
          placeholder={l.of_search}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
        />
      </div>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={l.of_kinds[kind]}
          ref={listRef}
          className="max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
        >
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-fg-3">{l.of_empty}</li>
          ) : (
            results.map((e, i) => {
              const held = autre(e);
              return (
                <li
                  key={e.id}
                  id={optId(i)}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => pick(e)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex cursor-pointer items-baseline justify-between gap-3 rounded-lg px-2.5 py-2 ${i === active ? "bg-sec/10" : ""}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-fg">{e.nom}</span>
                    <span className="block truncate text-[11px] text-fg-3">
                      <span className="font-mono">{e.id}</span>
                      {e.place ? ` · ${e.place}` : ""}
                      {held ? ` · ${leadText(held)}` : ""}
                    </span>
                  </span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
