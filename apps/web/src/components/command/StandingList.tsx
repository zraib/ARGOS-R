"use client";

// ============================================================================
// IRIS — ce qu'une opération tient encore (ADR 0061)
//
// Trois sorts, trois blocs : ce qui empêche de clore, ce qui finit avec la
// clôture, ce qui reste après elle. Une phrase par nature, puis les noms. Dans
// une fenêtre les noms se lisent ; sur la fiche, chacun ouvre l'écran où la
// chose se règle.
// ============================================================================

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { itemVisible, navItem } from "@/lib/nav";
import { STANDING_FATES, standingHref, standingLines, type StandingFate, type StandingItem, type StandingLine, type StandingScope } from "@/lib/standing";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useNavContext } from "@/lib/useNavContext";
import { useAccountSide } from "@/lib/useAccountSide";
import { useReading, type Reading } from "@/lib/useReading";

const ICONS: Record<StandingItem["kind"], string> = {
  wounded: UI_ICONS.heart,
  body: NAV_ICONS.morgue,
  evacuating: UI_ICONS.ambulance,
  homeless: NAV_ICONS.damage,
  arriving: UI_ICONS.tent,
  unit: UI_ICONS.shield,
  people: UI_ICONS.users,
  vehicles: UI_ICONS.truck,
  equipment: UI_ICONS.package,
  request: UI_ICONS.send,
  work_order: NAV_ICONS.dis,
  work_to_check: NAV_ICONS.dis,
  convoy: UI_ICONS.truck,
  triage_point: NAV_ICONS.triage,
  plan: NAV_ICONS.plans,
  tracker: UI_ICONS.tracker,
  planned_tracing: NAV_ICONS.map,
  tracing: NAV_ICONS.map,
  shelter: UI_ICONS.tent,
  field_hospital: UI_ICONS.hospitals,
  morgue: NAV_ICONS.morgue,
};
const EDGE: Record<StandingFate, string> = {
  blocks: "border-danger-500/40 bg-danger-500/5",
  ends: "border-line bg-surface-2/40",
  stays: "border-line bg-surface-2/40",
};
/** Au-delà, les noms se déplient ; on ne cache jamais un nom tout seul. */
const NAMED = 4;

/** Relue quand une unité, une demande, un convoi, un tracé ou un blessé change. */
export function useStanding(incidentId: string, scope: StandingScope = "operation"): Reading<StandingItem[]> {
  return useReading<StandingItem[]>(incidentId, (id) => api.getStanding(id, scope), useArgos((s) => s.heldTurn));
}

export function StandingList({ items, incident, scope = "operation", links = false }: { items: readonly StandingItem[]; incident: Incident; scope?: StandingScope; links?: boolean }) {
  const c = useModules().cloture;
  const far = scope === "far";
  const civil = useAccountSide() === "civil";
  const titleOf = (fate: StandingFate) => (far ? c.fates_far : incident.st === "closed" ? { blocks: c.still, ends: c.still, stays: c.still } : c.fates)[fate];
  const blocks = STANDING_FATES.map((fate) => ({ fate, lines: standingLines(items, fate) })).filter((b) => b.lines.length > 0);
  // Un civil clôt aussi des opérations où servent des militaires : la liste lui dit ce qu'elle tait (ADR 0099).
  const aside = civil && !far && incident.st !== "closed" && <p className="text-xs leading-snug text-fg-2">{c.civil_view}</p>;
  if (blocks.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-fg-2">{far ? c.nothing_far : civil ? c.nothing_civil : c.nothing}</p>
        {aside}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {blocks.map(({ fate, lines }) => (
        <section key={fate} className={`rounded-xl border p-3 ${EDGE[fate]}`}>
          <h4 className={`mb-1.5 text-xs font-semibold ${fate === "blocks" ? "text-red-700 dark:text-danger-400" : "text-fg-3"}`}>{titleOf(fate)}</h4>
          <ul className="flex flex-col divide-y divide-line">
            {lines.map((line) => (
              <Line key={line.phrase} line={line} incidentId={incident.id} links={links} />
            ))}
          </ul>
        </section>
      ))}
      {aside}
    </div>
  );
}

function Line({ line, incidentId, links }: { line: StandingLine; incidentId: string; links: boolean }) {
  const c = useModules().cloture;
  const { n } = useFormat();
  const [open, setOpen] = useState(false);
  const { phrase, kind, items, people } = line;
  const shown = open || items.length <= NAMED + 1 ? items : items.slice(0, NAMED);
  const rest = items.length - shown.length;
  return (
    <li className="flex items-start gap-2.5 py-2 first:pt-0.5 last:pb-0.5">
      <Icon path={ICONS[kind]} size={15} className={`mt-0.5 shrink-0 ${line.fate === "blocks" ? "text-red-700 dark:text-danger-400" : "text-fg-3"}`} />
      <div className="min-w-0 flex-1 text-sm leading-snug">
        <p className="font-medium text-fg">
          {tpl(line.n === 1 ? c.one[phrase] : c.many[phrase], { n: n(line.n) })}
          {people !== undefined && <span className="font-normal text-fg-2"> · {tpl((people === 1 ? c.holds_one : c.holds)[kind as keyof typeof c.holds], { p: n(people) })}</span>}
        </p>
        {shown.length > 0 && (
          <p className="mt-0.5 text-[13px] text-fg-2">
            {shown.map((e, i) => (
              <span key={e.id}>
                {i > 0 && " · "}
                <Name item={e} incidentId={incidentId} link={links} />
              </span>
            ))}
            {rest > 0 &&
              (links ? (
                <button type="button" onClick={() => setOpen(true)} className="ms-2 font-semibold text-sec underline-offset-2 hover:underline">{tpl(c.all, { n: n(items.length) })}</button>
              ) : (
                <span> {tpl(c.more, { n: n(rest) })}</span>
              ))}
          </p>
        )}
        {line.beforeFarEnds && <p className="mt-0.5 text-[13px] font-medium text-amber-800 dark:text-amber-400">{c.before_far}</p>}
      </div>
    </li>
  );
}

function Name({ item, incidentId, link }: { item: StandingItem; incidentId: string; link: boolean }) {
  const c = useModules().cloture;
  const ctx = useNavContext();
  const target = link ? standingHref(item, incidentId) : null;
  const screen = target && navItem(target.nav);
  if (!target || !screen || !itemVisible(screen, ctx)) return <bdi>{item.label}</bdi>;
  return (
    <Link href={target.href} title={tpl(c.open, { name: item.label })} className="text-fg underline decoration-line-strong underline-offset-2 transition-colors hover:text-sec hover:decoration-sec">
      <bdi>{item.label}</bdi>
    </Link>
  );
}

/** Sur la fiche : dès qu'une clôture est proposée, et tant qu'une opération close a laissé quelque chose derrière elle. */
export function StandingPanel({ incident }: { incident: Incident }) {
  const closed = incident.st === "closed";
  return closed || incident.closure?.proposed ? <OpenStanding incident={incident} closed={closed} /> : null;
}

function OpenStanding({ incident, closed }: { incident: Incident; closed: boolean }) {
  const c = useModules().cloture;
  const { data, status, retry } = useStanding(incident.id);
  // Close, et tout est rendu : la fiche n'a rien à en dire.
  if (closed && data?.length === 0) return null;
  return (
    <Panel title={closed ? c.title_closed : c.title} subtitle={closed ? c.subtitle_closed : c.subtitle}>
      <StandingState data={data} status={status} retry={retry}>{(items) => <StandingList items={items} incident={incident} links />}</StandingState>
    </Panel>
  );
}

/** La lecture en cours, manquée, ou faite. */
export function StandingState({ data, status, retry, children }: Pick<Reading<StandingItem[]>, "data" | "status" | "retry"> & { children: (items: StandingItem[]) => React.ReactNode }) {
  const c = useModules().cloture;
  if (data) return <>{children(data)}</>;
  if (status === "loading") return <p role="status" className="text-sm text-fg-3">{c.loading}</p>;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-fg-2">
      {c.failed}
      <button type="button" onClick={retry} className="btn-secondaire text-[13px] max-lg:min-h-[44px]">{c.retry}</button>
    </div>
  );
}
