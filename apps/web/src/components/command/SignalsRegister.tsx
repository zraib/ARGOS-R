"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { sevBadge, typeIcon, typeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import { SIGNAL_TONE, toDecide } from "@/lib/signals";
import { useArgos, useDict, useModules } from "@/lib/store";

/** Les signalements du compte et de son territoire : ceux à trancher d'abord, puis ce qu'il en est advenu. */
export function SignalsRegister() {
  const t = useDict();
  const m = useModules();
  const c = m.dispositif.signals;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const types = useArgos((s) => s.incidentTypes);
  const board = useArgos((s) => s.signalsBoard);
  const load = useArgos((s) => s.loadSignals);
  const open = useArgos((s) => s.openCommand);
  const incidents = useArgos((s) => s.incidents);
  const matricule = useArgos((s) => s.sessionUser?.matricule ?? "");
  useEffect(() => {
    void load();
  }, [load]);
  if (!board) return <EmptyState carte label={m.operations.mosaic.loading} />;
  if (board.signals.length === 0) {
    return (
      <EmptyState carte label={board.canDecide ? c.empty : c.empty_mine}>
        <span className="mx-auto mt-1 block max-w-md text-fg-3">{c.lead}</span>
      </EmptyState>
    );
  }
  const mine = new Set(toDecide(board, matricule).map((s) => s.id));
  const own = (by: string) => by.toLowerCase() === matricule.toLowerCase();
  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {board.signals.map((s) => {
        const sev = sevBadge(s.sev, t);
        const reached = s.incidentId && incidents.some((i) => i.id === s.incidentId);
        return (
          <li key={s.id} className={`carte flex min-w-0 flex-col gap-3 p-4 ${s.state === "pending" ? "" : "opacity-90"}`}>
            <div className="flex items-start gap-3">
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-3 text-fg-2">
                <Icon path={typeIcon(s.type, types)} size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-fg-3">
                  <span className="font-mono">{s.id}</span>
                  <span>{typeLabel(s.type, types, lang)}</span>
                  <span>{f.when(s.at)}</span>
                </p>
                <h3 dir="auto" className="mt-0.5 break-words text-sm font-semibold leading-snug text-fg [text-align:match-parent]">{s.title}</h3>
                <p className="mt-0.5 text-xs text-fg-2">{[s.place, s.region].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <Pill tone={SIGNAL_TONE[s.state]} label={c.state[s.state]} />
                <Badge type={sev.type} label={sev.label} />
              </div>
            </div>
            {s.desc && <p dir="auto" className="text-sm leading-relaxed text-fg-2 [text-align:match-parent]">{s.desc}</p>}
            <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3">
              <p className="min-w-0 flex-1 basis-48 text-xs leading-snug text-fg-3">
                {tpl(c.by, { name: s.byName })} · {c.source[s.source]}
                {s.decision && (
                  <span className="block text-fg-2">
                    {tpl(c.decided, { state: c.state[s.state], name: s.decision.byName })}
                    {s.decision.note && <span dir="auto"> : « {s.decision.note} »</span>}
                  </span>
                )}
                {s.state === "pending" && board.canDecide && own(s.by) && <span className="block text-fg-2">{c.own}</span>}
              </p>
              {mine.has(s.id) && (
                <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm" onClick={() => open({ kind: "decide", signalId: s.id })}>
                  {c.decide}
                </button>
              )}
              {reached && s.incidentId && (
                <Link href={incidentHref(s.incidentId)} className="btn-secondaire cible-tactile whitespace-nowrap text-sm">
                  <Icon path={UI_ICONS.chevronRight} size={14} className="rtl:rotate-180" />
                  {tpl(c.open_incident, { id: s.incidentId })}
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
