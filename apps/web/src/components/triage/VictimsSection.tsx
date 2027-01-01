"use client";

// ============================================================================
// IRIS — les fiches de tri : filtres, tableau (écran large), cartes (téléphone)
//
// L'ordre est celui du serveur : les victimes encore au point d'abord, les
// plus urgentes et les plus anciennement triées en tête. Les fiches s'affichent
// par pages de cent : un grand accident en compte des milliers.
// ============================================================================

import { useMemo, useState } from "react";
import { useModules } from "@/lib/store";
import { useHiddenName } from "@/lib/useHiddenName";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MUTED, TD_MONO } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import {
  COLOR_ORDER,
  NO_FILTER,
  STAGE_ORDER,
  countByColor,
  countByStage,
  filterVictims,
  filtering,
  type TriageBoardView,
  type TriageColor,
  type TriageStage,
  type TriageVictim,
  type VictimFilter,
} from "@/lib/triage";
import { FIELD } from "@/app/administration/_parts/AdminUI";
import { Category, Swatch } from "./Category";
import { STAGE_TONE } from "./tones";

const PAGE = 100;

export function VictimsSection({ board, onOpen }: { board: TriageBoardView; onOpen: (id: string) => void }) {
  const m = useModules();
  const c = m.conduite.triage;
  const f = useFormat();
  const [filtre, setFiltre] = useState<VictimFilter>(NO_FILTER);
  const [shown, setShown] = useState(PAGE);
  const all = board.victims;
  const rows = useMemo(() => filterVictims(all, filtre), [all, filtre]);
  const parCouleur = countByColor(all);
  const parEtape = countByStage(all);
  const page = rows.slice(0, shown);
  const set = (patch: Partial<VictimFilter>) => {
    setFiltre((x) => ({ ...x, ...patch }));
    setShown(PAGE);
  };

  return (
    <section aria-labelledby="triage-victimes" className="flex flex-col gap-2.5">
      <h2 id="triage-victimes" className="surtitre">{c.victims_title}</h2>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<"all" | TriageColor>
          label={c.filter}
          value={filtre.color}
          onChange={(color) => set({ color })}
          options={[
            { value: "all", label: m.conduite.all_f, count: all.length },
            ...COLOR_ORDER.map((col) => ({
              value: col,
              label: (
                <>
                  <Swatch color={col} className="h-2.5 w-2.5" />
                  {c.names[col]}
                </>
              ),
              count: parCouleur[col],
            })),
          ]}
        />
        <Segmented<"all" | TriageStage>
          label={c.filter_stage}
          value={filtre.stage}
          onChange={(stage) => set({ stage })}
          options={[
            { value: "all", label: m.conduite.all_f, count: all.length },
            ...STAGE_ORDER.map((s) => ({ value: s, label: c.stages[s], count: parEtape[s] })),
          ]}
        />
      </div>

      {/* `text-base` sous `md` : en dessous de 16 px, iOS zoome à la mise au point du champ. */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={c.filter_point}
          className={`${FIELD} w-full min-h-[40px] max-lg:min-h-[44px] sm:w-56`}
          value={filtre.pointId}
          onChange={(e) => set({ pointId: e.target.value })}
        >
          <option value="all">{c.all_points}</option>
          {board.points.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <div className="relative min-w-0 flex-1 max-sm:basis-full sm:max-w-xs">
          <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
          <input
            type="search"
            className="input-champ min-h-[40px] py-2 ps-9 text-base max-lg:min-h-[44px] md:text-sm"
            placeholder={c.search_ph}
            aria-label={c.search_label}
            value={filtre.query}
            onChange={(e) => set({ query: e.target.value })}
          />
        </div>
        <span className="ms-auto shrink-0 text-xs tabular-nums text-fg-3" aria-live="polite">
          {tpl(c.count, { n: f.n(rows.length), total: f.n(all.length) })}
        </span>
      </div>

      {rows.length === 0 && (
        <EmptyState carte label={all.length === 0 ? m.triage.empty : c.victims_none}>
          {filtering(filtre) && all.length > 0 && (
            <div className="mt-3">
              <button type="button" className="btn-discret min-h-[36px] text-[13px] max-lg:min-h-[44px]" onClick={() => set(NO_FILTER)}>
                {c.reset}
              </button>
            </div>
          )}
        </EmptyState>
      )}

      {/* Tableau : à partir de `md`, la densité redevient lisible. */}
      {page.length > 0 && (
        <div className="hidden md:block">
          <Table caption={c.victims_title} headers={[m.triage.col_tag, m.triage.col_category, c.col_point, c.col_stage, c.col_triaged, m.triage.col_destination]}>
            {page.map((v) => (
              <tr key={v.id} className={TR}>
                <td className={`${TD_MONO} whitespace-nowrap`}>
                  <button type="button" className="font-semibold text-fg hover:underline" onClick={() => onOpen(v.id)}>
                    {v.tag}
                  </button>
                </td>
                <td className={TD}><Category color={v.color} /></td>
                <td className={TD_MUTED}><bdi>{v.pointName}</bdi></td>
                <td className={TD}><Pill tone={STAGE_TONE[v.stage]} label={c.stages[v.stage]} size="sm" /></td>
                <td className={`${TD_MONO} whitespace-nowrap`}>{f.dayTime(v.triagedAt)}</td>
                <td className={TD_MUTED}><WhereTo victim={v} /></td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {/* Sous `md` : une carte par fiche, qui ouvre la fiche. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {page.map((v) => (
          <li key={v.id}>
            <button type="button" className="carte flex w-full flex-col gap-2 p-3 text-start" onClick={() => onOpen(v.id)}>
              <span className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="min-w-0 truncate font-mono text-sm font-semibold text-fg">{v.tag}</span>
                <Pill tone={STAGE_TONE[v.stage]} label={c.stages[v.stage]} size="sm" />
              </span>
              <Category color={v.color} />
              <span className="grid w-full grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                <Champ label={c.col_point} value={v.pointName} />
                <Champ label={c.col_triaged} value={f.dayTime(v.triagedAt)} mono />
                {(v.destination || v.bed || v.refusals) && (
                  <span className="col-span-2 block min-w-0">
                    <span className="block text-[11px] text-fg-3">{m.triage.col_destination}</span>
                    <WhereTo victim={v} />
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {rows.length > shown && (
        <div className="flex justify-center">
          <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setShown((n) => n + PAGE)}>
            {tpl(c.more, { n: f.n(Math.min(PAGE, rows.length - shown)) })}
          </button>
        </div>
      )}
    </section>
  );
}

/** Où elle va : l'établissement qui la reçoit, celui à qui le lit est demandé, ou les refus reçus. */
function WhereTo({ victim: v }: { victim: TriageVictim }) {
  const e = useModules().evacuation;
  const said = useHiddenName();
  const f = useFormat();
  if (v.bed && v.stage !== "evacuating") {
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Pill tone={v.bed.state === "asked" ? "amber" : "blue"} label={e.bed_state[v.bed.state]} size="sm" />
        <bdi className="text-fg-2">{said(v.bed.nom)}</bdi>
      </span>
    );
  }
  if (v.destination) return <bdi>{said(v.destination)}</bdi>;
  if (v.refusals?.length) return <span className="text-red-700 dark:text-danger-400">{tpl(e.refusals_n, { n: f.n(v.refusals.length) })}</span>;
  return <>—</>;
}

/** Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du tableau). */
function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <span className="block min-w-0">
      <span className="block text-[11px] text-fg-3">{label}</span>
      <span className={`block break-words text-fg ${mono ? "font-mono tabular-nums" : ""}`}><bdi>{value}</bdi></span>
    </span>
  );
}
