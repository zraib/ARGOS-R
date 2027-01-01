"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { SERIE } from "@/components/charts/palette";
import { TimeScatter } from "@/components/charts/TimeScatter";
import { FilterChips } from "@/components/console";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { exerciseHref, incidentHref } from "@/lib/nav";
import { lessonsOf, victimsOf, type Review } from "@/lib/retex";
import { useReviewWords } from "./words";

/** Au-delà, l'axe s'arrête : une unité venue de très loin n'écrase pas les autres. */
const AXIS_HOURS = 8;
const KINDS = ["all", "operation", "exercise"] as const;

/** Opération par opération : le délai du premier moyen sur zone ; à côté, ce que chacun en a retenu. */
export function Operations({ review, now }: { review: Review; now: number }) {
  const a = useModules().anticipation.review;
  const o = a.ops;
  const w = useReviewWords();
  const f = useFormat();
  const router = useRouter();
  const exercises = useArgos((s) => s.exercisesBoard?.exercises);
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const lessons = useMemo(() => lessonsOf(review.reviews, exercises ?? []), [review.reviews, exercises]);
  const shown = lessons.filter((l) => kind === "all" || l.kind === kind);

  const reached = review.reviews.filter((r) => r.firstOnSite !== null);
  const worst = [...reached].sort((x, y) => y.firstOnSite! - x.firstOnSite!)[0];
  const top = Math.min(AXIS_HOURS, Math.max(1, Math.ceil((worst?.firstOnSite ?? 0) / 60)));
  const late = review.arrival?.slow ?? Infinity;
  const said = (minutes: number | null) => (minutes === null ? "–" : w.lasts(minutes));

  return (
    <>
      <DashPanel
        title={o.title}
        className={SPAN.large}
        empty={review.operations === 0 ? a.none : review.reviews.length === 0 && o.none}
        insight={worst ? tpl(o.insight, { title: worst.title, t: w.lasts(worst.firstOnSite!) }) : o.no_arrival}
        table={{
          headers: [o.operation, o.declared, o.first, o.lasted, o.victims],
          rows: review.reviews.map((r) => ({
            key: r.id,
            cells: [r.title, f.date(r.declaredAt), said(r.firstOnSite), r.closed ? said(r.lasted) : o.running, r.casualties ? f.n(victimsOf(r)) : "–"],
            onOpen: () => router.push(incidentHref(r.id)),
          })),
        }}
      >
        <div className="flex flex-col gap-2">
          <TimeScatter
            label={o.title}
            from={Date.parse(review.since)}
            to={now}
            floor={0}
            top={top}
            format={(h) => `${h === AXIS_HOURS ? "≥" : ""}${tpl(a.lasts.h, { n: f.n(h) })}`}
            height={300}
            onOpen={(id) => router.push(incidentHref(id))}
            points={reached.map((r) => ({
              id: r.id,
              t: Date.parse(r.declaredAt),
              v: r.firstOnSite! / 60,
              r: Math.min(14, 5 + Math.sqrt(victimsOf(r))),
              color: r.firstOnSite! > late ? SERIE.tendu : SERIE.section,
              label: r.title,
              facts: [
                { label: o.declared, value: f.date(r.declaredAt) },
                { label: o.first, value: w.lasts(r.firstOnSite!) },
                { label: o.lasted, value: r.closed ? said(r.lasted) : o.running },
                { label: o.victims, value: r.casualties ? f.n(victimsOf(r)) : "–" },
              ],
            }))}
          />
          <p className="text-[11px] leading-snug text-fg-3">{[o.note, review.reviews.length < review.operations && o.scope].filter(Boolean).join(" ")}</p>
        </div>
      </DashPanel>
      <div className={`${SPAN.small} lg:relative lg:min-h-[26rem]`}>
        <Panel title={a.lessons.title} flush className="lg:absolute lg:inset-0">
          {lessons.length === 0 ? (
            <p className="p-4 text-[13px] leading-snug text-fg-2">{a.lessons.none}</p>
          ) : (
            <div className="flex flex-col lg:h-full lg:min-h-0">
              <div className="border-b border-line px-4 py-2.5">
                <FilterChips label={a.lessons.title} value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: a.lessons.kinds[k], count: k === "all" ? lessons.length : lessons.filter((l) => l.kind === k).length }))} />
              </div>
              <ul className="max-h-[28rem] divide-y divide-line/70 overflow-y-auto lg:min-h-0 lg:max-h-none lg:flex-1">
                {shown.map((l) => {
                  const name = "max-w-full self-start text-start text-xs font-medium text-fg-2";
                  return (
                    <li key={l.key} className="flex flex-col gap-1 px-4 py-3">
                      <p dir="auto" className="whitespace-pre-line text-[13px] leading-snug text-fg [text-align:match-parent]">{l.text}</p>
                      <ScreenLink href={l.kind === "operation" ? incidentHref(l.id) : exerciseHref(l.id)} dir="auto" className={`cible-tactile ${name} hover:underline`} text={name}>{l.title}</ScreenLink>
                      <p className="text-xs text-fg-3">{l.byName && <><bdi>{l.byName}</bdi> · </>}{f.dateLong(l.at)}</p>
                    </li>
                  );
                })}
                {shown.length === 0 && <li className="px-4 py-3 text-[13px] text-fg-2">{a.lessons.none}</li>}
              </ul>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
