"use client";

// ============================================================================
// IRIS — les blessés qui arrivent, vus de l'établissement (ADR 0048)
//
// D'abord ce qui attend une réponse : le départ dépend d'elle. Puis ceux qui
// sont en route, ceux dont le lit est réservé et qui ne sont pas encore partis,
// et les derniers arrivés. Le directeur répond d'ici ; un PC lit la même liste
// sans les boutons.
// ============================================================================

import { useState, type ReactNode } from "react";
import { SideMark } from "@/components/console";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useArgos, useModules } from "@/lib/store";
import { BED_LATE_MIN, arrivalsOf, bedWaitMin, type Arrivals as ArrivalsView, type BedSiteKind, type TriageVictim } from "@/lib/triage";
import { useNow } from "@/components/incidents/useNow";
import { Category } from "./Category";
import { RefuseBedModal } from "./RefuseBedModal";
import { useTriageGesture } from "./useTriageGesture";
import { useSpecialtyLabel } from "./VictimFields";
import { VictimModal } from "./VictimModal";

/** Les blessés annoncés vers un établissement ; `null` tant que le triage n'est pas lu (ou n'est pas lisible). */
export function useArrivals(kind: BedSiteKind, id: string): ArrivalsView | null {
  const victims = useArgos((s) => s.triageBoard?.victims);
  return victims ? arrivalsOf(victims, kind, id) : null;
}

/** Ce que l'onglet compte : à qui répondre, et qui est en route. */
export const pendingArrivals = (a: ArrivalsView | null): number | undefined => (a ? a.asked.length + a.coming.length || undefined : undefined);

/** Les derniers arrivés suffisent : le reste est l'affaire du dossier de l'hôpital. */
const LAST = 8;

export function Arrivals({ kind, id, free, reserved }: { kind: BedSiteKind; id: string; free: number | null; reserved: number }) {
  const m = useModules();
  const e = m.evacuation;
  const f = useFormat();
  const list = useArrivals(kind, id);
  const [open, setOpen] = useState<string | null>(null);
  const [refusing, setRefusing] = useState<TriageVictim | null>(null);
  const now = useNow(30_000);
  if (!list) return <EmptyState carte label={m.conduite.triage.loading} />;
  const { asked, coming, expected, admitted } = list;
  const answers = asked.some((v) => v.gestures.includes("answer_bed"));
  const nothing = asked.length + coming.length + expected.length + admitted.length === 0;

  const row = (v: TriageVictim, when: string, late = false) => <Row key={v.id} victim={v} when={when} late={late} onOpen={() => setOpen(v.id)} onRefuse={() => setRefusing(v)} />;

  return (
    <>
      {free !== null && (
        <p className="text-[13px] tabular-nums text-fg-2">{tpl(e.arrivals.beds, { free: f.n(free), reserved: f.n(reserved) })}</p>
      )}
      {nothing && <EmptyState carte label={e.arrivals.empty} />}
      {asked.length > 0 && (
        <Group title={e.arrivals.asked} count={asked.length} hint={answers ? e.arrivals.asked_hint : undefined} urgent>
          {asked.map((v) => {
            const wait = bedWaitMin(v, now);
            const late = wait !== null && wait >= BED_LATE_MIN;
            return row(v, late ? tpl(e.bed_wait, { n: f.n(wait) }) : tpl(e.row_asked, { name: v.bed!.byName, when: f.time(v.bed!.at) }), late);
          })}
        </Group>
      )}
      {coming.length > 0 && (
        <Group title={e.arrivals.coming} count={coming.length} hint={coming.some((v) => v.gestures.includes("arrive")) ? e.arrivals.coming_hint : undefined}>
          {coming.map((v) => row(v, tpl(e.row_left, { when: f.time(v.updatedAt) })))}
        </Group>
      )}
      {expected.length > 0 && (
        <Group title={e.arrivals.expected} count={expected.length}>
          {expected.map((v) => row(v, tpl(e.row_reserved, { when: f.time(v.bed!.answeredAt ?? v.bed!.at) })))}
        </Group>
      )}
      {admitted.length > 0 && (
        <Group title={e.arrivals.admitted} count={admitted.length}>
          {admitted.slice(0, LAST).map((v) => row(v, tpl(e.row_in, { when: f.dayTime(v.updatedAt) })))}
        </Group>
      )}
      {open && <VictimModal id={open} onClose={() => setOpen(null)} />}
      {refusing && <RefuseBedModal victim={refusing} onClose={() => setRefusing(null)} />}
    </>
  );
}

function Group({ title, count, hint, urgent = false, children }: { title: string; count: number; hint?: string; urgent?: boolean; children: ReactNode }) {
  const f = useFormat();
  return (
    <section className="carte overflow-hidden" aria-label={title}>
      <header className={`flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-line px-4 py-2.5 ${urgent ? "bg-danger-500/[0.06]" : ""}`}>
        <h3 className="text-[13px] font-semibold text-fg">
          {title} <span className={`tabular-nums ${urgent ? "text-red-700 dark:text-danger-400" : "text-fg-3"}`}>{f.n(count)}</span>
        </h3>
        {hint && <p className="text-xs text-fg-3">{hint}</p>}
      </header>
      <ul className="divide-y divide-line">{children}</ul>
    </section>
  );
}

function Row({ victim: v, when, late, onOpen, onRefuse }: { victim: TriageVictim; when: string; late: boolean; onOpen: () => void; onRefuse: () => void }) {
  const m = useModules();
  const e = m.evacuation;
  const specialtyLabel = useSpecialtyLabel();
  const answer = useArgos((s) => s.answerBed);
  const move = useArgos((s) => s.moveTriageVictim);
  const { busy, error, play } = useTriageGesture();
  const words = { tag: v.tag };
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3">
      <div className="min-w-0 flex-1 basis-64">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <button type="button" className="font-mono text-sm font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline" onClick={onOpen} aria-label={tpl(e.open_file, words)}>
            {v.tag}
          </button>
          <Category color={v.color} meaning={false} />
          {v.military && <SideMark side="military" size="xs" />}
          {v.specialty && <span className="text-[13px] font-medium text-fg">{specialtyLabel(v.specialty)}</span>}
        </p>
        <p dir="auto" className="mt-0.5 text-xs leading-snug text-fg-3 [text-align:match-parent]">
          {tpl(e.row_from, { point: v.pointName })} · <span className={late ? "font-semibold text-amber-800 dark:text-amber-400" : ""}>{when}</span>
        </p>
        {v.note && <p dir="auto" className="mt-0.5 text-[13px] leading-snug text-fg-2 [text-align:match-parent]">{v.note}</p>}
        {error && <p role="alert" className="mt-1 text-xs font-medium text-red-700 dark:text-danger-400">{error}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
        {v.gestures.includes("answer_bed") && (
          <>
            <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px] max-sm:flex-1" disabled={busy} aria-busy={busy} onClick={() => void play(() => answer(v.id, { accept: true }), tpl(e.accepted_done, words))}>
              <Icon path={UI_ICONS.beds} size={14} />
              {e.reserve}
            </button>
            <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px] max-sm:flex-1" disabled={busy} onClick={onRefuse}>
              {e.refuse}
            </button>
          </>
        )}
        {v.gestures.includes("arrive") && (
          <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px] max-sm:w-full" disabled={busy} aria-busy={busy} onClick={() => void play(() => move(v.id, "arrive"), tpl(e.moved.arrive, words))}>
            <Icon path={UI_ICONS.check} size={14} />
            {e.go.arrive}
          </button>
        )}
      </div>
    </li>
  );
}
