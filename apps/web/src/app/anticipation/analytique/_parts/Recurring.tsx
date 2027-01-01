"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { UI_ICONS } from "@/lib/icons";
import { planGapHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { HeatMatrix } from "@/components/charts/HeatMatrix";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useVigilance } from "@/components/anticipation/parts";
import { usePlans } from "@/components/plans/usePlans";
import { usePlanWords } from "@/components/plans/words";
import { HAZARDS_OF_TYPE } from "@/lib/plans";
import { OTHER, recurringGaps, recurringMatrix, type Review } from "@/lib/retex";
import { useReviewWords } from "./words";

/** Ce qui revient, région par région ; à côté, ce qui revient sans qu'un plan en vigueur le couvre. */
export function Recurring({ review }: { review: Review }) {
  const a = useModules().anticipation.review;
  const d = a.recurring;
  const w = useReviewWords();
  const p = usePlanWords();
  const v = useVigilance();
  const f = useFormat();
  const router = useRouter();
  const opens = useOpens();
  const { plans, read } = usePlans();
  const matrix = useMemo(() => recurringMatrix(review.recurring), [review.recurring]);
  const gaps = useMemo(() => recurringGaps(review.recurring, plans), [review.recurring, plans]);
  const max = Math.max(1, ...matrix.rows.flatMap((r) => r.cells.map((c) => c.operations)));
  const top = review.recurring[0];
  const typeName = (type: string) => (type === OTHER ? d.other : w.type(type));
  const toPlan = (type: string, region: string) => {
    const hazard = HAZARDS_OF_TYPE[type]?.[0];
    const href = hazard && planGapHref(hazard, region);
    return read && href && opens(href) ? () => router.push(href) : undefined;
  };

  return (
    <>
      <DashPanel
        title={d.title}
        className={read ? SPAN.wide : SPAN.full}
        empty={review.recurring.length === 0 && a.none}
        insight={top && (top.operations > 1 ? tpl(d.insight, { type: v.low(w.type(top.type)), region: top.region, n: f.n(top.operations) }) : d.scattered)}
      >
        <div className="flex flex-col gap-2">
          <HeatMatrix
            caption={d.title}
            corner={d.region}
            columns={[...matrix.types.map((t) => ({ key: t, label: typeName(t), title: typeName(t) })), { key: "total", label: d.total }]}
            rows={matrix.rows.map((r) => ({
              key: r.region,
              label: r.region,
              cells: [
                ...r.cells.map((c) =>
                  c.operations === 0
                    ? null
                    : {
                        text: f.n(c.operations),
                        level: c.operations / max,
                        title: tpl(d.cell, { region: r.region, type: v.low(typeName(c.type)), n: f.n(c.operations), date: f.dateLong(c.last) }),
                        onOpen: toPlan(c.type, r.region),
                      },
                ),
                { text: f.n(r.total) },
              ],
            }))}
          />
          <p className="text-[11px] leading-snug text-fg-3">{read ? d.note : d.note_plain}</p>
        </div>
      </DashPanel>
      {read && (
        <div className={`${SPAN.third} lg:relative lg:min-h-[18rem]`}>
          <Panel title={d.gaps.title} subtitle={gaps.length > 0 ? tpl(d.gaps.insight, { n: f.n(gaps.length) }) : undefined} flush className="lg:absolute lg:inset-0">
            {gaps.length === 0 ? (
              <p className="p-4 text-[13px] leading-snug text-fg-2">{d.gaps.none}</p>
            ) : (
              <ul className="max-h-[24rem] divide-y divide-line/70 overflow-y-auto lg:h-full lg:max-h-none">
                {gaps.map((g) => {
                  const body = (
                    <>
                      <span aria-hidden className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] leading-snug text-fg">{tpl(d.gaps.row, { hazard: p.hazard(g.hazard), region: g.region })}</span>
                        <span className="block text-xs leading-snug text-fg-3">{tpl(d.gaps.sub, { n: f.n(g.operations), date: f.dateLong(g.last) })}</span>
                      </span>
                    </>
                  );
                  const row = "flex min-h-[44px] w-full items-start gap-2.5 px-4 py-2.5 text-start";
                  return (
                    <li key={`${g.region}-${g.hazard}`}>
                      <ScreenLink href={planGapHref(g.hazard, g.region)} className={`${row} hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2`} text={row}>
                        {body}
                        <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.2} className="mt-1 shrink-0 text-fg-3 rtl:rotate-180" />
                      </ScreenLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
