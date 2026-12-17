"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { COMPOSE_INPUT } from "@/components/console/Composer";
import {
  LEAD_ROLE,
  leadInitials,
  leadText,
  ledBy,
  rankCandidates,
  type LeadCandidate,
  type LeadChoice,
  type LeadKind,
  type LedEntity,
} from "@/lib/leads";

// ============================================================================
// IRIS — désigner le commandant, le directeur ou le responsable (ADR 0035)
//
// Une recherche au fil de la frappe sur les comptes de la plateforme (nom,
// grade, matricule), y compris ceux qui ne se sont jamais connectés. Le
// profil qui tient d'ordinaire la capacité passe en tête ; ce qu'un compte
// tient déjà est dit avant qu'on le choisisse. Rien n'oblige à désigner :
// la personne qui n'a pas encore de compte s'attache plus tard, depuis la
// création de son compte (« Responsable de »).
// ============================================================================

// La liste des comptes, lue une fois et gardée une minute : six fenêtres
// d'ajout ne doivent pas faire six lectures. La création d'un compte l'oublie.
let cache: { at: number; list: LeadCandidate[] } | null = null;
let inflight: Promise<LeadCandidate[] | null> | null = null;

export function invalidateLeadCandidates() {
  cache = null;
}

function loadCandidates(): Promise<LeadCandidate[] | null> {
  if (cache && Date.now() - cache.at < 60_000) return Promise.resolve(cache.list);
  inflight ??= api
    .getLeadCandidates()
    .then((res) => (res.data ? ((cache = { at: Date.now(), list: res.data as LeadCandidate[] }), cache.list) : null))
    .catch(() => null)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

type Load = { status: "loading" | "ready" | "error"; list: LeadCandidate[] };

function useLeadCandidates(): Load {
  const [state, setState] = useState<Load>(() => (cache ? { status: "ready", list: cache.list } : { status: "loading", list: [] }));
  useEffect(() => {
    let live = true;
    void loadCandidates().then((list) => {
      if (live) setState(list ? { status: "ready", list } : { status: "error", list: [] });
    });
    return () => {
      live = false;
    };
  }, []);
  return state;
}

/** Ce que chaque compte tient déjà, d'après les fiches chargées. */
function useLedBy(except?: { kind: LeadKind; id: string }) {
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const shelters = useArgos((s) => s.shelters);
  const morgues = useArgos((s) => s.morgues);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  return (matricule: string): LedEntity[] =>
    ledBy(
      matricule,
      {
        unit: units,
        hospital: hospitals,
        shelter: shelters,
        morgue: morgues,
        field_hospital: fieldHosps,
      },
      except,
    );
}

export function LeadPicker({
  kind,
  value,
  onChange,
  except,
  showHint = true,
}: {
  kind: LeadKind;
  value: LeadChoice | null;
  onChange: (next: LeadChoice | null) => void;
  /** La fiche modifiée : elle ne compte pas dans « tient déjà ». */
  except?: { kind: LeadKind; id: string };
  /** La note sur l'attache ultérieure (masquée là où elle ne s'applique pas). */
  showHint?: boolean;
}) {
  const m = useModules();
  const l = m.console.lead;
  const roleName = (r: string) => (m.roles as Record<string, string>)[r] ?? r;
  const { status, list } = useLeadCandidates();
  const heldBy = useLedBy(except);
  const uid = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  // Le champ disparaît au choix : la main passe à « Changer », pas au vide.
  const [justPicked, setJustPicked] = useState(false);
  useEffect(() => {
    if (value && justPicked) {
      changeRef.current?.focus();
      setJustPicked(false);
    }
  }, [value, justPicked]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = useMemo(() => rankCandidates(list, q, kind, 8), [list, q, kind]);
  useEffect(() => setActive(0), [q]);
  // La liste s'ouvre dans le fil de la fenêtre (pas par-dessus) : une fenêtre
  // qui défile la couperait sinon. On l'amène à l'écran.
  const expandedNow = open && status === "ready";
  useEffect(() => {
    if (expandedNow) listRef.current?.scrollIntoView({ block: "nearest" });
  }, [expandedNow, results.length]);

  const pick = (c: LeadCandidate) => {
    onChange({ matricule: c.matricule, nom: c.nom, ...(c.grade ? { grade: c.grade } : {}) });
    setJustPicked(true);
    setQ("");
    setOpen(false);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      if (open && results[active]) {
        e.preventDefault();
        pick(results[active]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.stopPropagation();
        setOpen(false);
      }
    }
  };

  const listId = `${uid}-list`;
  const optId = (i: number) => `${uid}-opt-${i}`;
  const fit = LEAD_ROLE[kind];
  const leadsLine = (held: LedEntity[]) => (held.length ? tpl(l.leads, { list: held.map((h) => h.nom).join(", ") }) : "");

  // --- choisi : la carte du responsable, avec « changer » et « retirer » ---
  if (value) {
    const cand = list.find((c) => c.matricule.toLowerCase() === value.matricule.toLowerCase());
    const held = heldBy(value.matricule);
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3 rounded-xl border border-sec/40 bg-sec/5 p-3">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sec/15 font-mono text-sm font-semibold text-sec">
            {leadInitials(value.nom)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="surtitre">{l.title[kind]}</p>
            <p className="truncate text-sm font-semibold text-fg">{leadText(value)}</p>
            <p className="truncate text-[11px] text-fg-3">
              <span className="font-mono">{value.matricule}</span>
              {cand?.roles.length ? <> · {cand.roles.map(roleName).join(", ")}</> : null}
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
            <button
              ref={changeRef}
              type="button"
              className="btn-discret cible-tactile text-xs"
              onClick={() => {
                onChange(null);
                setOpen(true);
                requestAnimationFrame(() => inputRef.current?.focus());
              }}
            >
              {l.change}
            </button>
            <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => onChange(null)} aria-label={`${l.clear} : ${leadText(value)}`}>
              {l.clear}
            </button>
          </div>
        </div>
        {held.length > 0 && (
          <p className="flex items-start gap-1.5 text-xs leading-snug text-amber-700 dark:text-amber-400">
            <Icon path={UI_ICONS.alert} size={13} className="mt-0.5 shrink-0" />
            {leadsLine(held)}
          </p>
        )}
        <p className="text-[11px] leading-snug text-fg-3">{l.no_rights}</p>
      </div>
    );
  }

  // --- à choisir : la recherche au fil de la frappe ---
  const expanded = open && status === "ready";
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <label htmlFor={`${uid}-q`} className="sr-only">
          {l.title[kind]}
        </label>
        <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
        <input
          ref={inputRef}
          id={`${uid}-q`}
          type="text"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={expanded && results[active] ? optId(active) : undefined}
          autoComplete="off"
          dir="auto"
          className={`${COMPOSE_INPUT} ps-9`}
          placeholder={status === "loading" ? l.loading : l.search}
          disabled={status === "error"}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
        />
      </div>
      {expanded && (
        <ul
          id={listId}
          role="listbox"
          aria-label={l.title[kind]}
          ref={listRef}
          className="max-h-80 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
        >
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-fg-3">{tpl(l.empty, { q: q.trim() })}</li>
          ) : (
            results.map((c, i) => {
              const held = heldBy(c.matricule);
              const on = i === active;
              return (
                <li
                  key={c.matricule}
                  id={optId(i)}
                  role="option"
                  aria-selected={on}
                  // Choisir avant que le champ ne perde la main : sinon la liste se ferme sous le clic.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(c)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 ${on ? "bg-sec/10" : ""}`}
                >
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-2 font-mono text-[11px] font-semibold text-fg-2">
                    {leadInitials(c.nom)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="truncate text-sm font-medium text-fg">{leadText(c)}</span>
                      <span className="font-mono text-[11px] text-fg-3">{c.matricule}</span>
                    </span>
                    <span className="block truncate text-[11px] text-fg-3">
                      {c.roles.map(roleName).join(", ")}
                      {held.length > 0 && <span className="text-amber-700 dark:text-amber-400"> · {leadsLine(held)}</span>}
                    </span>
                  </span>
                  {(c.roles as readonly string[]).includes(fit) && (
                    <span className="shrink-0 rounded-md border border-sec/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sec">{l.fit}</span>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
      <p aria-live="polite" className="sr-only">
        {expanded ? tpl(l.results, { n: results.length }) : ""}
      </p>
      {status === "error" ? (
        <p role="alert" className="text-xs text-red-700 dark:text-danger-400">
          {l.error}
        </p>
      ) : (
        showHint && <p className="text-[11px] leading-snug text-fg-3">{l.later}</p>
      )}
    </div>
  );
}
