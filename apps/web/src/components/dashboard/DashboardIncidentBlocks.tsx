"use client";

// =========================================================================
// Blocs incidents de la situation nationale
// -------------------------------------------------------------------------
//  - IncidentTypeBars : répartition par catégorie (barres horizontales,
//    cliquable → sélectionne la catégorie)
//  - IncidentRows    : liste cliquable d'incidents triés, ouvre la fiche
//  - IncidentsPanel  : bloc unique — anneau par catégorie, cartes de
//    catégorie (filtre), compteurs par statut, puis la liste filtrée
//
// La teinte d'un type d'incident n'est qu'une PASTILLE de repère à côté de son
// nom (la même que sur l'anneau). Les aplats, les barres et le texte restent
// neutres : sur un écran de commandement, une carte entièrement colorée se
// lirait comme une alerte.
// =========================================================================

import { useMemo, useState } from "react";
import type { Incident, IncidentTypeDef, Lang } from "@/lib/types";
import type { Dict } from "@/lib/i18n/translations";
import type { ChartDatum } from "@/components/charts/ChartCard";
import { DonutChart } from "@/components/charts/DonutChart";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { sevBadge, stBadge, typeLabel } from "@/lib/helpers";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useModules } from "@/lib/store";
import { compareIncidentDate, formatIncidentHour, incidentColor } from "@/lib/derive";

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const SUBHEAD = "text-[11px] font-semibold uppercase tracking-wider text-fg-3";
/** Ligne ou carte cliquable : même relief que les listes des autres tuiles. */
const ROW_BTN = "flex w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 py-2 text-start transition-colors hover:border-line-strong hover:bg-surface-3";
/** Pastille de gravité : toujours doublée d'un libellé écrit. */
const SEV_DOT: Record<Incident["sev"], string> = { high: "bg-danger-500", medium: "bg-amber-500", low: "bg-line-strong" };
/** Pastille de statut, aux teintes des pastilles `Badge` correspondantes. */
const ST_DOT: Record<Incident["st"], string> = { open: "bg-amber-500", prog: "bg-emerald-500", closed: "bg-line-strong" };

function EmptyNote({ label }: { label: string }) {
  return (
    <div role="status" className="flex h-full min-h-[72px] items-center justify-center text-center text-xs text-fg-3">
      {label}
    </div>
  );
}

// ---------------------------------------------------------------------------
// IncidentTypeBars — répartition par catégorie, jusqu'à 8 lignes, cliquable
// ---------------------------------------------------------------------------
export function IncidentTypeBars({
  incidents, types, lang, onSelectType,
}: {
  incidents: Incident[];
  types: IncidentTypeDef[];
  lang: Lang;
  onSelectType: (type: string) => void;
}) {
  const bl = useModules().operations.blocks;
  const rows = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of incidents) counts.set(i.type, (counts.get(i.type) ?? 0) + 1);
    return [...counts.entries()]
      .map(([k, n]) => ({ type: k, label: typeLabel(k, types, lang), n }))
      .sort((a, b) => b.n - a.n);
  }, [incidents, types, lang]);

  if (!rows.length) return <EmptyNote label={bl.none} />;
  const max = Math.max(...rows.map((r) => r.n), 1);
  const show = rows.slice(0, 8);
  return (
    <div className="flex h-full w-full min-w-0 flex-col gap-1.5 overflow-y-auto p-0.5 pe-1">
      {show.map((r) => (
        <button key={r.type} type="button" onClick={() => onSelectType(r.type)} className={cn(ROW_BTN, "flex-col gap-1.5")}>
          <span className="flex w-full min-w-0 items-center gap-2">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: incidentColor(r.type) }} />
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg">{r.label}</span>
            <span className="shrink-0 text-[13px] font-semibold tabular-nums text-fg">{r.n}</span>
          </span>
          <ProgressBar value={(r.n / max) * 100} fill="bg-fg-3" />
        </button>
      ))}
      {rows.length > show.length && (
        <p className="shrink-0 text-end text-xs text-fg-3">{tpl(bl.more_categories, { n: rows.length - show.length })}</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// IncidentRows — liste d'incidents triés (statut → sévérité → date)
// ---------------------------------------------------------------------------
export function IncidentRows({
  incidents, types, lang, t, onOpen,
}: {
  incidents: Incident[];
  types: IncidentTypeDef[];
  lang: Lang;
  t: Dict;
  onOpen: (i: Incident) => void;
}) {
  const bl = useModules().operations.blocks;
  const sorted = useMemo(
    () =>
      [...incidents]
        .sort((a, b) => {
          const sw = (s: Incident["st"]) => (s === "open" ? 0 : s === "prog" ? 1 : 2);
          const sew = (s: Incident["sev"]) => (s === "high" ? 0 : s === "medium" ? 1 : 2);
          return (sw(a.st) - sw(b.st)) || (sew(a.sev) - sew(b.sev)) || compareIncidentDate(a, b);
        }),
    [incidents],
  );
  if (!sorted.length) return <EmptyNote label={bl.none} />;
  return (
    <ul className="flex h-full w-full min-w-0 flex-col gap-1.5 overflow-y-auto p-0.5 pe-1">
      {sorted.map((i) => {
        const sev = sevBadge(i.sev, t);
        const st = stBadge(i.st, t);
        return (
          <li key={i.id} className="shrink-0">
            <button type="button" onClick={() => onOpen(i)} className={cn(ROW_BTN, "group items-center gap-2.5")}>
              <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", SEV_DOT[i.sev])} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-fg">{i.titre}</span>
                <span className="block truncate text-xs text-fg-2">
                  {sev.label} · {typeLabel(i.type, types, lang)} · {i.region} · <span className="font-mono tabular-nums">{formatIncidentHour(i)}</span>
                </span>
              </span>
              <Badge type={st.type} label={st.label} />
              <Icon path={UI_ICONS.chevronRight} size={12} className="shrink-0 text-fg-3 transition-colors group-hover:text-fg rtl:rotate-180" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// IncidentsPanel — répartition par catégorie (filtre) + liste des incidents
// ---------------------------------------------------------------------------
export function IncidentsPanel({
  incidents, types, lang, t, onOpen, filterType, onFilterChange,
}: {
  incidents: Incident[];
  types: IncidentTypeDef[];
  lang: Lang;
  t: Dict;
  onOpen: (i: Incident) => void;
  /** Filtre catégorie contrôlé (lifté au parent DashboardPage) ; null = aucun filtre */
  filterType?: string | null;
  /** Callback de changement du filtre catégorie */
  onFilterChange?: (type: string | null) => void;
}) {
  const bl = useModules().operations.blocks;
  const [localFilter, setLocalFilter] = useState<string | null>(null);
  const filter = filterType !== undefined ? filterType : localFilter;
  const setFilter = (v: string | null) => {
    if (onFilterChange) onFilterChange(v); else setLocalFilter(v);
  };

  const { rows, donut, total } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of incidents) counts.set(i.type, (counts.get(i.type) ?? 0) + 1);
    const raw = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const rowsArr = raw.map(([k, n]) => ({
      type: k,
      label: typeLabel(k, types, lang),
      n,
      hex: incidentColor(k),
    }));
    const donutArr: ChartDatum[] = rowsArr.map((r) => ({
      label: r.label,
      value: r.n,
      couleur: r.hex,
    }));
    return {
      rows: rowsArr,
      donut: donutArr,
      total: rowsArr.reduce((acc, d) => acc + d.n, 0),
    };
  }, [incidents, types, lang]);

  const filtered = useMemo(
    () => (filter ? incidents.filter((i) => i.type === filter) : incidents),
    [incidents, filter],
  );

  const stCount = useMemo(() => ({
    open: incidents.filter((i) => i.st === "open").length,
    prog: incidents.filter((i) => i.st === "prog").length,
    closed: incidents.filter((i) => i.st === "closed").length,
  }), [incidents]);
  const share = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const statuses: { k: Incident["st"]; n: number }[] = [
    { k: "open", n: stCount.open },
    { k: "prog", n: stCount.prog },
    { k: "closed", n: stCount.closed },
  ];

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      {/* ==== Répartition par catégorie : anneau, cartes de filtre, statuts ==== */}
      <section className="flex shrink-0 flex-col gap-3 rounded-xl border border-line bg-surface-2 p-3 md:flex-row md:items-start">
        <div className="mx-auto w-full max-w-[240px] shrink-0 md:mx-0 md:w-[30%] md:max-w-[180px]">
          {donut.length > 0 ? (
            <>
              {/* Enveloppe à hauteur libre : l'anneau s'étire à 100 % de son parent
                  et, posé directement ici, il chasserait la ligne qui le suit. */}
              <div>
                <DonutChart titre={t.dash_by_type} data={donut} bare />
              </div>
              {rows[0] && (
                <p className="mt-1 text-center text-xs leading-snug text-fg-2">
                  {tpl(bl.top_category, { name: rows[0].label, pct: share(rows[0].n) })}
                </p>
              )}
            </>
          ) : (
            <EmptyNote label={bl.none} />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className={SUBHEAD}>{t.dash_by_type}</h3>
            <button
              type="button"
              aria-pressed={filter === null}
              onClick={() => setFilter(null)}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors max-lg:min-h-[44px]",
                filter === null ? "border-accent bg-accent-fill/15 text-fg" : "border-line-strong text-fg-2 hover:border-accent/60 hover:text-fg",
              )}
            >
              {tpl(bl.all, { n: total })}
            </button>
          </div>

          {/* Cartes de catégorie : pastille, nom, nombre, part du total. */}
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {rows.slice(0, 6).map((r) => {
              const active = filter === r.type;
              const pct = share(r.n);
              return (
                <li key={r.type}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(active ? null : r.type)}
                    className={cn(ROW_BTN, "flex-col gap-1.5", active && "border-accent bg-accent-fill/15 hover:border-accent hover:bg-accent-fill/20")}
                  >
                    <span className="flex w-full min-w-0 items-center gap-2">
                      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: r.hex }} />
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg">{r.label}</span>
                      {active && <Icon path={UI_ICONS.check} size={12} strokeWidth={3} className="shrink-0 text-accent" />}
                      <span className="shrink-0 text-[13px] font-semibold tabular-nums text-fg">{r.n}</span>
                    </span>
                    <span className="flex w-full items-center gap-2">
                      <ProgressBar value={pct} fill="bg-fg-3" height="h-1" />
                      <span className="w-9 shrink-0 text-end text-[11px] tabular-nums text-fg-2">{tpl(bl.pct, { n: pct })}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {rows.length > 6 && <p className="text-xs text-fg-3">{tpl(bl.more_categories, { n: rows.length - 6 })}</p>}

          {/* Compteurs par statut */}
          <dl className="grid grid-cols-3 gap-1.5">
            {statuses.map((s) => (
              <div key={s.k} className="flex min-w-0 flex-col-reverse rounded-lg bg-surface px-2.5 py-1.5">
                <dt className="flex min-w-0 items-center gap-1.5 text-[11px] text-fg-2">
                  <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full", ST_DOT[s.k])} />
                  <span className="truncate">{stBadge(s.k, t).label}</span>
                </dt>
                <dd className="flex items-baseline gap-1.5">
                  <span className="text-lg font-semibold leading-tight tabular-nums text-fg">{s.n}</span>
                  <span className="text-[11px] tabular-nums text-fg-3">{tpl(bl.pct, { n: share(s.n) })}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ==== Liste des incidents (filtrée par la catégorie retenue) ==== */}
      <section className="flex min-h-[180px] flex-1 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className={SUBHEAD} aria-live="polite">
            {tpl(bl.list_title, { name: filter ? typeLabel(filter, types, lang) : t.dash_incidents, n: filtered.length })}
          </h3>
          {filter && (
            <button type="button" onClick={() => setFilter(null)} className="text-xs font-medium text-accent underline-offset-2 hover:underline">
              {bl.reset_filter}
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1">
          <IncidentRows incidents={filtered} types={types} lang={lang} t={t} onOpen={onOpen} />
        </div>
      </section>
    </div>
  );
}
