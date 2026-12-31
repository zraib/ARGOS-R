"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { useNow } from "@/components/incidents/useNow";
import { STATE_TONE } from "@/components/poste/tones";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import { FIGURES, type PointView } from "@/lib/points";
import type { Role } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";

/**
 * Un point d'opération : à qui il s'adresse, ce qu'il dit, les chiffres de son
 * heure. Le dernier de sa série dit quand vient le suivant, ou qu'il est en retard.
 */
export function PointCard({ point, latest = false, withIncident = false, highlight = false }: { point: PointView; latest?: boolean; withIncident?: boolean; highlight?: boolean }) {
  const m = useModules();
  const p = m.points;
  const f = useFormat();
  const incident = useArgos((s) => (withIncident ? s.incidents.find((i) => i.id === point.incidentId) : undefined));
  const late = useNow(60_000) > Date.parse(point.nextAt ?? "");
  const figures = FIGURES.filter((k) => point.figures[k] !== undefined);
  const line = (label: string, text: string | undefined): ReactNode =>
    text && (
      <div className="min-w-0">
        <dt className="text-xs text-fg-3">{label}</dt>
        <dd dir="auto" className="mt-0.5 whitespace-pre-line break-words text-[13px] leading-relaxed text-fg [text-align:match-parent]">{text}</dd>
      </div>
    );
  return (
    <article id={point.id} aria-label={`${point.id} · ${p.audience[point.audience]}`} className={`carte flex min-w-0 scroll-mt-24 flex-col gap-3 p-4 ${highlight ? "ring-2 ring-accent" : ""}`}>
      <header className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-48">
          <h3 className="text-sm font-semibold text-fg">{p.audience[point.audience]}</h3>
          <p className="mt-0.5 text-xs leading-snug text-fg-3">
            <span dir="ltr" className="font-mono">{point.id}</span> · {f.when(point.at)} · {tpl(p.by, { name: point.byName, role: m.roles[point.byRole as Role] ?? point.byRole })}
          </p>
        </div>
        <Pill tone={STATE_TONE[point.state]} label={p.state[point.state]} />
      </header>
      {withIncident && (
        <Link href={incidentHref(point.incidentId)} aria-label={tpl(p.open_incident, { id: point.incidentId })} className="cible-tactile group inline-flex min-w-0 items-center gap-1.5 self-start text-xs font-medium text-fg-2 hover:text-fg">
          <span dir="ltr" className="font-mono text-fg-3">{point.incidentId}</span>
          {incident && <span dir="auto" className="truncate">{incident.titre}</span>}
          <Icon path={UI_ICONS.chevronRight} size={13} className="shrink-0 rtl:rotate-180" />
        </Link>
      )}
      <p dir="auto" className="whitespace-pre-line break-words text-sm leading-relaxed text-fg [text-align:match-parent]">{point.situation}</p>
      {(point.actions || point.asks) && (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {line(p.actions, point.actions)}
          {line(p.asks[point.audience], point.asks)}
        </dl>
      )}
      <footer className="mt-auto flex flex-wrap items-baseline gap-x-5 gap-y-1.5 border-t border-line pt-3">
        <dl aria-label={p.figures} className="flex min-w-0 flex-1 flex-wrap gap-x-5 gap-y-1.5">
          {figures.map((k) => (
            <div key={k} className="flex items-baseline gap-1.5">
              <dt className="text-xs text-fg-3">{p.figure[k]}</dt>
              <dd className="font-mono text-[13px] font-semibold tabular-nums text-fg">{f.n(point.figures[k])}</dd>
            </div>
          ))}
        </dl>
        {latest && point.nextAt && (
          <p className={`whitespace-nowrap text-xs font-medium ${late ? "text-amber-800 dark:text-amber-400" : "text-fg-2"}`}>
            {tpl(late ? p.next_late : p.next_at, { time: f.when(point.nextAt) })}
          </p>
        )}
      </footer>
    </article>
  );
}
