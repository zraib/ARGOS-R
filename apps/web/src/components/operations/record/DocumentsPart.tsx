"use client";

// ============================================================================
// IRIS — les documents d'une opération (ADR 0090)
//
// Ce qui en est dit au public, ce que les entités en rapportent, les
// formulaires ICS qui la décrivent : lus, ouverts et commencés d'ici, pour
// cette opération. Le registre de chacun reste à un geste.
// ============================================================================

import { useEffect, useState } from "react";
import Link from "next/link";
import { FormModal } from "@/app/operations/ics/_parts/FormModal";
import { NewFormModal } from "@/app/operations/ics/_parts/NewFormModal";
import { STATUS } from "@/app/operations/ics/_parts/tones";
import { STATE_TONE } from "@/components/poste/tones";
import { SignedBriefings } from "@/components/briefing/SignedBriefings";
import { IncidentReleases } from "@/components/releases/IncidentReleases";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { filled } from "@/lib/ics";
import { HREF, reportHref } from "@/lib/nav";
import { latestReports } from "@/lib/points";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useOpens } from "@/lib/useNavContext";
import { useReading } from "@/lib/useReading";

const NONE: never[] = [];
const ROW = "flex w-full items-start justify-between gap-3 px-4 py-3 text-start transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2";

export function DocumentsPart({ incident }: { incident: Incident }) {
  const opens = useOpens();
  return (
    <div className="flex flex-col gap-4">
      {opens(HREF.briefing) && <SignedBriefings incident={incident} />}
      <IncidentReleases incidentId={incident.id} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {opens(HREF.reports) && <Reports incidentId={incident.id} />}
        {opens(HREF.ics) && <Forms incidentId={incident.id} />}
      </div>
    </div>
  );
}

/** Le dernier compte rendu de chaque entité qui sert l'opération, les plus graves d'abord. */
function Reports({ incidentId }: { incidentId: string }) {
  const m = useModules();
  const j = m.journal;
  const f = useFormat();
  const { data } = useReading("sitreps", () => api.getSitreps(), useArgos((s) => s.reportsTurn));
  const rows = latestReports(data?.sitreps ?? NONE, incidentId);
  return (
    <Panel
      flush
      title={j.reports_title}
      actions={<ScreenLink href={`${HREF.reports}?incident=${encodeURIComponent(incidentId)}`} className="btn-discret cible-tactile text-xs">{j.links.reports}</ScreenLink>}
    >
      {rows.length === 0 ? (
        <div className="p-4"><EmptyState label={j.reports_none} /></div>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={reportHref(r.id, "cr")} className={ROW}>
                <span className="min-w-0">
                  <span dir="auto" className="block break-words text-sm font-semibold text-fg [text-align:match-parent]">{r.nom}</span>
                  {r.needs && <span dir="auto" className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-fg-2 [text-align:match-parent]">{r.needs}</span>}
                  <span className="mt-0.5 block text-xs text-fg-3"><span dir="ltr" className="font-mono">{r.id}</span> · {f.when(r.publishedAt)}</span>
                </span>
                <Pill tone={STATE_TONE[r.state]} label={m.poste.sr_states[r.state].t} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Forms({ incidentId }: { incidentId: string }) {
  const m = useModules();
  const c = m.conduite.ics;
  const f = useFormat();
  const board = useArgos((s) => s.icsBoard);
  const load = useArgos((s) => s.loadIcs);
  const permissions = useArgos((s) => s.permissions);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<{ id: string; edit: boolean } | null>(null);
  useEffect(() => {
    void load();
  }, [load, permissions]);
  const rows = (board?.forms ?? []).filter((x) => x.incidentId === incidentId);
  return (
    <Panel
      flush
      title={m.journal.links.ics}
      actions={
        board?.canCreate ? (
          <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm" onClick={() => setCreating(true)}>
            <Icon path={UI_ICONS.plus} size={14} strokeWidth={2.4} />
            {c.new_form}
          </button>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <div className="p-4"><EmptyState label={m.journal.ics_none} /></div>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((x) => {
            const { done, total } = filled(x);
            return (
              <li key={x.id}>
                <button type="button" className={ROW} onClick={() => setOpen({ id: x.id, edit: false })}>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-fg">{m.ics[`f${x.kind}`]}</span>
                    <span className="mt-0.5 block text-xs text-fg-3">
                      {tpl(c.code, { kind: x.kind })} · {tpl(c.filled, { done: f.n(done), total: f.n(total) })} · {f.when(x.updatedAt)}
                    </span>
                  </span>
                  <Pill tone={STATUS[x.status].tone} label={m.ics[STATUS[x.status].key]} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <NewFormModal proposed={incidentId} open={creating} onClose={() => setCreating(false)} onCreated={(id) => setOpen({ id, edit: true })} />
      {open && <FormModal key={open.id} id={open.id} startEditing={open.edit} onClose={() => setOpen(null)} />}
    </Panel>
  );
}
