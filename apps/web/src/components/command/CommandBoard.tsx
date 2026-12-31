"use client";

// ============================================================================
// IRIS — le dispositif militaire du pays, région par région (ADR 0068)
//
// Plusieurs régions touchées : le COIA active un PC FAR dans chacune et les
// coordonne lui-même. Il lui faut les voir ENSEMBLE — qui conduit quoi, avec
// combien d'unités, qui attend après lui, et de quand date le dernier point.
// Les opérations qui l'attendent passent devant ; le geste est sur la ligne.
// ============================================================================

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { STATE_TONE } from "@/components/command/DispositifPanel";
import { commandGestures } from "@/lib/command";
import { commandBoard, pressing, type CommandRow } from "@/lib/command-board";
import { sevBadge } from "@/lib/helpers";
import { Badge } from "@/components/ui/Badge";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { incidentHref } from "@/lib/nav";
import { hasPermission } from "@/lib/permissions";
import { useArgos, useDict, useModules } from "@/lib/store";

const EMPTY: never[] = [];

export function CommandBoard() {
  const d = useModules().dispositif;
  const b = d.board;
  const t = useDict();
  const f = useFormat();
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const engagements = useArgos((s) => s.engagements);
  const needs = useArgos((s) => s.dispatchBoard?.needs ?? EMPTY);
  const points = useArgos((s) => s.pointsBoard?.points ?? EMPTY);
  const loadDispatch = useArgos((s) => s.loadDispatch);
  const loadPoints = useArgos((s) => s.loadPoints);
  const openCommand = useArgos((s) => s.openCommand);
  const permissions = useArgos((s) => s.permissions);
  const role = useArgos((s) => s.role);
  const matricule = useArgos((s) => s.sessionUser?.matricule ?? "");
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (permissions === null) return;
    void loadDispatch();
    void loadPoints();
  }, [permissions, loadDispatch, loadPoints]);

  const regions = useMemo(() => commandBoard({ incidents, units, engagements, needs, points }), [incidents, units, engagements, needs, points]);
  const rows = regions.flatMap((r) => r.rows);
  const fars = regions.reduce((n, r) => n + r.fars, 0);
  const unled = rows.filter((r) => r.state !== "active" && r.state !== "end_proposed").length;
  const me = { role, matricule, can: (p: string) => hasPermission(permissions, p) };
  // D'abord ce qui presse ; le reste du pays s'ouvre d'un geste.
  const first = regions.map((r) => ({ ...r, rows: r.rows.filter(pressing) })).filter((r) => r.rows.length > 0);
  const shown = all || first.length === 0 ? regions : first;
  const folds = first.length > 0 && first.flatMap((r) => r.rows).length < rows.length;
  const mayActivate = (r: CommandRow) => commandGestures(r.incident, me).includes("activate");

  const waits = (r: CommandRow) =>
    r.waiting + r.blocked === 0 ? (
      <span className="text-fg-3">—</span>
    ) : (
      <span className="flex flex-wrap gap-1">
        {r.waiting > 0 && <Pill tone="amber" size="sm" label={tpl(b.waiting, { n: f.n(r.waiting) })} />}
        {r.blocked > 0 && <Pill tone="red" size="sm" label={tpl(b.blocked, { n: f.n(r.blocked) })} />}
      </span>
    );
  const zones = (r: CommandRow) => (r.zones.length === 0 ? <span className="text-fg-3">{b.tactical_none}</span> : <span dir="auto">{r.zones.map((z) => z || d.panel.whole).join(", ")}</span>);
  const cell = "min-w-0 text-xs text-fg-2 lg:py-0.5";
  const label = "text-[11px] text-fg-3 lg:sr-only";
  const grid = "lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.7fr)_minmax(0,1.2fr)_minmax(0,.8fr)_minmax(0,1.1fr)_minmax(0,.9fr)] lg:items-center lg:gap-x-4";

  return (
    <Panel
      flush
      title={b.title}
      subtitle={b.subtitle}
      actions={
        <>
          <Pill tone={fars > 0 ? "green" : "gray"} label={tpl(b.fars, { n: f.n(fars) })} />
          {unled > 0 && <Pill tone="gray" label={tpl(b.unled, { n: f.n(unled) })} />}
        </>
      }
    >
      {rows.length === 0 ? (
        <div className="p-4"><EmptyState label={b.empty} /></div>
      ) : (
        <>
          <div aria-hidden className={`hidden border-b border-line px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3 ${grid}`}>
            {[b.col_operation, b.col_far, b.col_tactical, b.col_units, b.col_waiting, b.col_point].map((h) => <span key={h}>{h}</span>)}
          </div>
          {shown.map((region) => (
            <section key={region.region} aria-label={region.region}>
              <h3 className="flex items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-1.5 text-xs font-semibold text-fg-2">
                <span dir="auto">{region.region}</span>
                <span className="font-normal tabular-nums text-fg-3">{tpl(b.region_fars, { n: f.n(region.fars) })}</span>
              </h3>
              <ul className="divide-y divide-line border-b border-line">
                {region.rows.map((r) => {
                  const sev = sevBadge(r.incident.sev, t);
                  return (
                    <li key={r.incident.id} className={`grid grid-cols-2 gap-x-3 gap-y-2 px-4 py-3 ${grid}`}>
                      <div className="col-span-2 min-w-0 lg:col-span-1">
                        <Link href={incidentHref(r.incident.id)} prefetch={false} dir="auto" className="block break-words text-sm font-medium leading-snug text-fg underline-offset-2 [text-align:match-parent] hover:underline">
                          {r.incident.titre}
                        </Link>
                        <span className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-fg-3">{r.incident.id}</span>
                          <Badge type={sev.type} label={sev.label} />
                        </span>
                      </div>
                      <div className={`${cell} col-span-2 lg:col-span-1`}>
                        <span className={label}>{b.col_far}</span>
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Pill tone={STATE_TONE[r.state]} size="sm" label={d.panel.state[r.state]} />
                          {r.chief && <span dir="auto" className="font-medium text-fg">{r.chief}</span>}
                          {!r.chief && (r.state === "active" || r.state === "end_proposed") && <span className="text-fg-3">{b.chief_vacant}</span>}
                          {mayActivate(r) && (r.state === "requested" || r.incident.sev === "high") && (
                            <button
                              type="button"
                              className="btn-secondaire cible-tactile whitespace-nowrap px-2.5 py-1 text-xs"
                              aria-label={tpl(b.activate_named, { title: r.incident.titre })}
                              onClick={() => openCommand({ kind: "activate", incidentId: r.incident.id })}
                            >
                              {d.acts.activate}
                            </button>
                          )}
                        </span>
                        {r.leadId && <span className="mt-0.5 block text-fg-3">{tpl(b.led_by, { id: r.leadId })}</span>}
                      </div>
                      <div className={cell}><span className={`${label} block`}>{b.col_tactical}</span>{zones(r)}</div>
                      <div className={`${cell} tabular-nums`}><span className={`${label} block`}>{b.col_units}</span>{f.n(r.units)}</div>
                      <div className={cell}><span className={`${label} block`}>{b.col_waiting}</span>{waits(r)}</div>
                      <div className={`${cell} tabular-nums`}><span className={`${label} block`}>{b.col_point}</span>{r.pointAt ? f.when(r.pointAt) : <span className="text-fg-3">{b.point_none}</span>}</div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {folds && (
            <button type="button" className="btn-discret m-2 px-2 text-xs max-lg:min-h-11" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? b.less : tpl(b.all, { n: f.n(rows.length) })}
            </button>
          )}
        </>
      )}
    </Panel>
  );
}
