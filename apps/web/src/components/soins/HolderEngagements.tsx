"use client";

// ============================================================================
// IRIS — les engagements en cours d'un établissement ou d'un site mortuaire
// (ADR 0032)
//
// Qui, de cette entité, est parti sur un incident, depuis combien de temps,
// pour quelle mission ; la relève à prévoir et les incidents clos d'abord.
// Un compte qui libère (`assignments:update`) choisit des lignes et les rend à
// l'entité. La lecture vient du registre des engagements (`assignments:view`) ;
// sans ce droit, chaque fiche de personnel montre déjà son propre engagement.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill } from "@/components/ui/Pill";
import { Icon } from "@/components/ui/Icon";
import { Table, TR, TD, TD_MUTED } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { hasPermission } from "@/lib/permissions";
import { hoursLabel, releaseTargetOf, type EngagementView, type ReleaseTarget } from "@/lib/registres";
import { holderEngagements } from "@/lib/soins";
import type { HolderKind } from "@/lib/roster";
import { SelectBox, useEngagementRights } from "@/components/registres/RegistresParts";
import { ReleaseModal } from "@/components/registres/ReleaseModal";
import { Chargement } from "@/components/opsnet/OpsnetParts";

const KIND_TONE = { person: "blue", vehicle: "purple", stock: "amber" } as const;

/** Le registre est-il lisible depuis ce compte ? (Onglet affiché ou non.) */
export function useCanReadEngagements(): boolean {
  const permissions = useArgos((s) => s.permissions);
  return hasPermission(permissions, "assignments:view");
}

export function HolderEngagements({ kind, id, name }: { kind: HolderKind; id: string; name: string }) {
  const m = useModules();
  const s = m.soins;
  const d = m.registres;
  const { dayTime } = useFormat();
  const permissions = useArgos((st) => st.permissions);
  const board = useArgos((st) => st.engagementsBoard);
  const status = useArgos((st) => st.boardStatus);
  const loadEngagements = useArgos((st) => st.loadEngagements);
  const { canRelease } = useEngagementRights();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [targets, setTargets] = useState<ReleaseTarget[] | null>(null);

  useEffect(() => {
    void loadEngagements();
  }, [permissions, loadEngagements]);

  if (status === "denied") return <EmptyState carte label={s.eng_denied} />;
  if (status === "error" && !board) return <EmptyState carte label={s.eng_error} />;
  if (!board) return <Chargement />;

  const rows = holderEngagements(board.open, kind, id);
  const mayRelease = canRelease && board.canRelease;
  const chosen = rows.filter((e) => sel.has(e.id));
  const toggle = (eid: string, on: boolean) =>
    setSel((cur) => {
      const next = new Set(cur);
      if (on) next.add(eid);
      else next.delete(eid);
      return next;
    });
  const all = rows.length > 0 && rows.every((e) => sel.has(e.id));
  const duree = (e: EngagementView) => hoursLabel(e.hours, d.hours);

  const etat = (e: EngagementView) => (
    <span className="flex flex-wrap gap-1">
      {!e.incidentOpen && <Pill tone="red" label={d.incident_closed} size="sm" />}
      {e.incidentOpen && e.relief && <Pill tone="amber" label={d.relief} size="sm" />}
    </span>
  );

  const headers = [s.col_resource, s.col_incident, s.col_mission, s.col_since, ""];

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-fg">{s.eng_title}</h3>
          <p className="text-xs text-fg-2">
            {tpl(kind === "morgue" ? s.eng_hint_site : s.eng_hint, { name })}
          </p>
        </div>
        {mayRelease && chosen.length > 0 && (
          <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => setTargets(chosen.map(releaseTargetOf))}>
            <Icon path={UI_ICONS.check} size={14} />
            {`${s.release_selection} (${chosen.length})`}
          </button>
        )}
      </div>

      {rows.length === 0 && <EmptyState carte label={s.eng_empty} />}

      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table
            caption={tpl(s.eng_caption, { name })}
            headers={
              mayRelease
                ? [<SelectBox key="all" checked={all} onChange={(on) => setSel(on ? new Set(rows.map((e) => e.id)) : new Set())} label={d.select_all} />, ...headers]
                : headers
            }
          >
            {rows.map((e) => (
              <tr key={e.id} className={TR}>
                {mayRelease && (
                  <td className="w-10 px-4 py-2.5">
                    <SelectBox checked={sel.has(e.id)} onChange={(on) => toggle(e.id, on)} label={tpl(d.select_row, { label: e.label })} />
                  </td>
                )}
                <td dir="auto" className={`${TD} [text-align:match-parent]`}>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Pill tone={KIND_TONE[e.kind]} label={d.kind[e.kind]} size="sm" />
                    <bdi className="font-semibold text-fg">{e.label}</bdi>
                  </span>
                  {e.detail && <span dir="auto" className="block text-[11px] text-fg-2 [text-align:match-parent]"><bdi>{e.detail}</bdi></span>}
                </td>
                <td dir="auto" className={`${TD} max-w-[16rem] [text-align:match-parent]`}>
                  <bdi className="line-clamp-2 text-sm text-fg">{e.incidentLabel}</bdi>
                  {etat(e)}
                </td>
                <td dir="auto" className={`${TD_MUTED} max-w-[14rem] [text-align:match-parent]`}>
                  {e.mission ? <bdi className="line-clamp-2">{e.mission}</bdi> : "—"}
                </td>
                <td className={TD_MUTED}>
                  <span className="block font-medium tabular-nums text-fg">{duree(e)}</span>
                  <span className="block">{dayTime(e.assignedAt)}</span>
                  <span dir="auto" className="block"><bdi>{tpl(s.by, { name: e.assignedByName || e.assignedBy })}</bdi></span>
                </td>
                <td className={`${TD} text-end`}>
                  {mayRelease && (
                    <button type="button" className="btn-discret text-xs" aria-label={tpl(s.release_label, { label: e.label })} onClick={() => setTargets([releaseTargetOf(e)])}>
                      {s.release}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2 md:hidden">
          {rows.map((e) => (
            <li key={e.id} className="carte flex flex-col gap-2 p-3">
              <div className="flex items-start gap-2">
                {mayRelease && (
                  <span className="-ms-2 -mt-2 shrink-0">
                    <SelectBox checked={sel.has(e.id)} onChange={(on) => toggle(e.id, on)} label={tpl(d.select_row, { label: e.label })} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Pill tone={KIND_TONE[e.kind]} label={d.kind[e.kind]} size="sm" />
                    <bdi className="text-sm font-semibold text-fg">{e.label}</bdi>
                  </span>
                  <p dir="auto" className="mt-1 text-xs text-fg-2 [text-align:match-parent]"><bdi>{e.incidentLabel}</bdi></p>
                  {e.mission && <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]"><bdi>{e.mission}</bdi></p>}
                  <p className="mt-1 text-xs tabular-nums text-fg-2">{`${duree(e)} · ${dayTime(e.assignedAt)}`}</p>
                  <div className="mt-1">{etat(e)}</div>
                </div>
              </div>
              {mayRelease && (
                <button type="button" className="btn-secondaire min-h-[44px] text-sm" aria-label={tpl(s.release_label, { label: e.label })} onClick={() => setTargets([releaseTargetOf(e)])}>
                  {s.release}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {targets && <ReleaseModal targets={targets} onClose={() => setTargets(null)} onDone={() => setSel(new Set())} />}
    </section>
  );
}
