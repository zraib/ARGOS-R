"use client";

// ============================================================================
// IRIS — écran Personnel : graphes de l'effectif et compétences rares
//
// Barres en ligne, sans dépendance, au même parti que les graphes d'OPSnet et
// d'Hospinet. Trois questions d'un responsable de crise :
//   - qui puis-je encore engager, par corps de métier ? (libres / engagés /
//     autres, par catégorie) ;
//   - où est parti mon monde ? (personnes engagées par incident) ;
//   - quelle nature d'entité tient l'effectif, et combien en reste libre ?
// La longueur d'une barre suit le total de sa ligne (comparaison entre
// lignes) ; ses parts disent libres, engagés, autres. La couleur ne porte
// jamais seule : la légende est chiffrée, chaque ligne écrit son total et une
// table cachée donne toutes les valeurs au lecteur d'écran. Les compétences
// rares disent ce qu'il faut ménager avant d'engager.
// ============================================================================

import { useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useNombre } from "@/components/opsnet/OpsnetParts";
import { Bascule, MiniTable } from "@/components/charts/ChartParts";
import type { PersonCategory } from "@/lib/roster";

/** Libres : vert (prêt) ; engagés : bleu (comme une unité déployée) ; autres : neutre. */
const FILL = { free: "bg-emerald-500", engaged: "bg-blue-500", other: "bg-fg-3/60" } as const;
type Part = keyof typeof FILL;
const PARTS: readonly Part[] = ["free", "engaged", "other"];

export interface StackRow {
  key: string;
  label: string;
  free: number;
  engaged: number;
  other: number;
  total: number;
}

function Rien({ children }: { children: string }) {
  return <p className="text-[13px] leading-snug text-fg-3">{children}</p>;
}

/** La légende chiffrée, commune aux barres empilées : la somme de chaque part. */
function Legende({ rows }: { rows: readonly StackRow[] }) {
  const a = useModules().annuaire;
  const nombre = useNombre();
  const sum = (p: Part) => rows.reduce((s, r) => s + r[p], 0);
  const label: Record<Part, string> = { free: a.leg_free, engaged: a.leg_engaged, other: a.leg_other };
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
      {PARTS.map((p) => (
        <li key={p} className="inline-flex items-center gap-1.5" title={p === "other" ? a.leg_other_hint : undefined}>
          <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${FILL[p]}`} aria-hidden />
          {label[p]}
          <span className="font-semibold tabular-nums text-fg">{nombre(sum(p))}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Barres empilées horizontales : une ligne par catégorie (ou nature
 * d'entité). `onSelect` rend le libellé cliquable (filtrer sur la ligne).
 */
export function StackedRows({
  title,
  subtitle,
  rows,
  onSelect,
  selectLabel,
}: {
  title: string;
  subtitle?: string;
  rows: readonly StackRow[];
  onSelect?: (key: string) => void;
  selectLabel?: (label: string) => string;
}) {
  const m = useModules();
  const a = m.annuaire;
  const nombre = useNombre();
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <Panel title={title} subtitle={subtitle} actions={rows.length > 0 && <Bascule table={table} onToggle={() => setTable((v) => !v)} />}>
      {rows.length === 0 ? (
        <Rien>{a.ch_none}</Rien>
      ) : table ? (
        <MiniTable
          caption={title}
          headers={[title, a.leg_free, a.leg_engaged, a.leg_other, m.materiel.col_total]}
          rows={rows.map((r) => [r.label, nombre(r.free), nombre(r.engaged), nombre(r.other), nombre(r.total)])}
        />
      ) : (
        <>
          <Legende rows={rows} />
          <ul className="flex flex-col gap-1.5">
            {rows.map((r) => {
              const detail = tpl(a.bar_title, { label: r.label, free: nombre(r.free), engaged: nombre(r.engaged), other: nombre(r.other) });
              return (
                <li key={r.key} className="grid grid-cols-[minmax(0,38%)_minmax(0,1fr)_2.5rem] items-center gap-2.5">
                  {onSelect ? (
                    <button
                      type="button"
                      dir="auto"
                      className="min-h-[32px] truncate rounded text-start text-xs text-fg-2 underline-offset-2 [text-align:match-parent] hover:text-fg hover:underline focus-visible:outline focus-visible:outline-2"
                      title={selectLabel?.(r.label) ?? r.label}
                      aria-label={selectLabel?.(r.label) ?? r.label}
                      onClick={() => onSelect(r.key)}
                    >
                      {r.label}
                    </button>
                  ) : (
                    <span dir="auto" className="truncate text-xs text-fg-2 [text-align:match-parent]" title={r.label}>{r.label}</span>
                  )}
                  <span className="flex h-2.5 min-w-0 gap-0.5 overflow-hidden rounded-full" title={detail} style={{ width: `${(100 * r.total) / max}%` }} aria-hidden>
                    {PARTS.filter((p) => r[p] > 0).map((p) => (
                      <span key={p} className={`h-full first:rounded-s-full last:rounded-e-full ${FILL[p]}`} style={{ flexGrow: r[p], flexBasis: 0 }} />
                    ))}
                  </span>
                  <span className="text-end text-xs font-semibold tabular-nums text-fg">
                    <span aria-hidden>{nombre(r.total)}</span>
                    {/* Les parts, pour un lecteur d'écran et pour qui ne distingue pas les teintes. */}
                    <span className="sr-only">{detail}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
}

/** Personnes engagées par incident : une barre bleue par incident, les relèves dues écrites à côté. */
export function EngagedByIncident({ rows, subtitle }: { rows: readonly { incidentId: string; label: string; people: number; relief: number }[]; subtitle?: string }) {
  const a = useModules().annuaire;
  const d = useModules().registres;
  const nombre = useNombre();
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...rows.map((r) => r.people));
  return (
    <Panel title={a.ch_incidents} subtitle={subtitle} actions={rows.length > 0 && <Bascule table={table} onToggle={() => setTable((v) => !v)} />}>
      {rows.length === 0 ? (
        <Rien>{a.ch_none_engaged}</Rien>
      ) : table ? (
        <MiniTable caption={a.ch_incidents} headers={[a.e_incident, a.col_people, a.col_relief]} rows={rows.map((r) => [r.label, nombre(r.people), nombre(r.relief)])} />
      ) : (
        <table className="w-full text-xs">
          <caption className="sr-only">{a.ch_incidents}</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">{a.e_incident}</th>
              <th scope="col">{a.col_people}</th>
              <th scope="col">{a.col_relief}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.incidentId || r.label} className="align-middle">
                <th scope="row" className="w-[44%] max-w-0 py-1 pe-2.5 text-start font-normal">
                  <span dir="auto" className="block truncate text-fg-2 [text-align:match-parent]" title={r.label}>{r.label}</span>
                </th>
                <td className="py-1">
                  <span className="block h-2.5 rounded-full bg-blue-500" style={{ width: `${(100 * r.people) / max}%` }} aria-hidden />
                </td>
                <td className="w-10 py-1 ps-2.5 text-end font-semibold tabular-nums text-fg">{nombre(r.people)}</td>
                <td className="w-16 py-1 ps-1.5 text-end">
                  {r.relief > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-400" title={d.relief}>
                      <Icon path={UI_ICONS.clock} size={12} />
                      <span className="tabular-nums">{nombre(r.relief)}</span>
                      <span className="sr-only">{d.relief}</span>
                    </span>
                  ) : (
                    <span className="sr-only">0</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

/** Les compétences rares : la compétence, ses titulaires libres sur le total ; un clic la cherche. */
export function ScarceSkillsPanel({ skills, onFind }: { skills: readonly { skill: string; free: number; total: number }[]; onFind: (skill: string) => void }) {
  const a = useModules().annuaire;
  const nombre = useNombre();
  return (
    <Panel title={a.scarce_title} subtitle={a.scarce_sub}>
      {skills.length === 0 ? (
        <Rien>{a.scarce_none}</Rien>
      ) : (
        <ul className="flex flex-col gap-1">
          {skills.map((s) => (
            <li key={s.skill}>
              <button
                type="button"
                className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-2 py-1.5 text-start hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 md:min-h-0"
                aria-label={tpl(a.scarce_find, { skill: s.skill })}
                onClick={() => onFind(s.skill)}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-bold tabular-nums ${s.free === 0 ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-amber-500/15 text-amber-800 dark:text-amber-400"}`}
                  aria-hidden
                >
                  {nombre(s.free)}
                </span>
                <span dir="auto" className="min-w-0 flex-1 truncate text-sm text-fg [text-align:match-parent]"><bdi>{s.skill}</bdi></span>
                <span className="shrink-0 text-xs text-fg-3">{tpl(a.scarce_line, { free: nombre(s.free), total: nombre(s.total) })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Les lignes « disponibilité par catégorie » avec leurs libellés. */
export function useCategoryRows() {
  const r = useModules().capacite.roster;
  return (rows: readonly { category: PersonCategory; free: number; engaged: number; other: number; total: number }[]): StackRow[] =>
    rows.map((x) => ({ key: x.category, label: r.category[x.category], free: x.free, engaged: x.engaged, other: x.other, total: x.total }));
}

/** Durée lisible d'un engagement (« 22 h », « 2 j 4 h ») dans la langue de l'écran. */
export function useDuree() {
  const d = useModules().registres;
  const { n } = useFormat();
  return (hours: number) => {
    if (hours < 24) return `${n(hours)} ${d.hours.h}`;
    const days = Math.floor(hours / 24);
    const h = hours % 24;
    return h ? `${n(days)} ${d.hours.d} ${n(h)} ${d.hours.h}` : `${n(days)} ${d.hours.d}`;
  };
}
