"use client";

// ============================================================================
// IRIS — volet « Engagements » d'une fiche d'entité (ADR 0032)
//
// Ce qui, de cette unité ou de cet abri, est parti sur un incident : qui,
// où, pour quelle mission, depuis quand, et s'il faut prévoir la relève. Un
// compte qui lit le registre (`assignments:view`) voit tout, matériel compris ;
// un autre voit ce que portent les fiches de la liste et du parc (personnes
// et véhicules), et la note le dit. Un compte qui libère (`assignments:update`)
// choisit des lignes et les libère : chaque ressource rentre à son entité.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hasPermission, mayRead } from "@/lib/permissions";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Table, TR, TD, TD_MUTED } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { hoursLabel } from "@/lib/registres";
import type { HolderKind } from "@/lib/roster";
import {
  RELIEF_HOURS,
  engagementsFromCards,
  engagementsOfHolder,
  incidentsOf,
  mergeEngagements,
  releaseTargetOfRow,
  type HolderEngagement,
} from "@/lib/entites";
import { SelectBox } from "@/components/registres/RegistresParts";
import { ReleaseModal } from "@/components/registres/ReleaseModal";
import { Chargement } from "@/components/opsnet/OpsnetParts";

const KIND_TONE = { person: "blue", vehicle: "purple", stock: "amber" } as const;

/** Les engagements ouverts d'une entité : du registre si le compte le lit, sinon des fiches ouvertes. */
export function useHolderEngagements(kind: HolderKind, id: string): { rows: HolderEngagement[]; partial: boolean; loading: boolean; reliefHours: number } {
  const permissions = useArgos((s) => s.permissions);
  const board = useArgos((s) => s.engagementsBoard);
  const boardStatus = useArgos((s) => s.boardStatus);
  const loadEngagements = useArgos((s) => s.loadEngagements);
  const members = useArgos((s) => s.holderMembers);
  const vehicles = useArgos((s) => s.holderVehicles);
  const readsBoard = permissions !== null && mayRead(permissions, "assignments:view");

  useEffect(() => {
    if (readsBoard) void loadEngagements();
  }, [readsBoard, loadEngagements]);

  const mine = <T extends { holderKind: HolderKind; holderId: string }>(v: T | null) => (v && v.holderKind === kind && v.holderId === id ? v : null);
  const m = mine(members);
  const v = mine(vehicles);
  if (readsBoard && board) {
    const cards = engagementsFromCards(m?.members ?? [], v?.vehicles ?? [], Date.now(), board.reliefHours);
    return { rows: mergeEngagements(engagementsOfHolder(board, kind, id), cards), partial: false, loading: false, reliefHours: board.reliefHours };
  }
  const loading = (readsBoard && (boardStatus === "idle" || boardStatus === "loading")) || permissions === null;
  return { rows: engagementsFromCards(m?.members ?? [], v?.vehicles ?? []), partial: true, loading, reliefHours: RELIEF_HOURS };
}

export function EngagementsPanel({ kind, id }: { kind: HolderKind; id: string }) {
  const mo = useModules();
  const e = mo.entites;
  const d = mo.registres;
  const { dayTime, n } = useFormat();
  const permissions = useArgos((s) => s.permissions);
  const { rows, partial, loading, reliefHours } = useHolderEngagements(kind, id);
  const canRelease = !partial && hasPermission(permissions, "assignments:update");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [liberer, setLiberer] = useState<HolderEngagement[] | null>(null);

  if (loading && rows.length === 0) return <Chargement />;

  const chosen = rows.filter((r) => sel.has(r.id));
  const incidents = incidentsOf(rows);
  const relief = rows.filter((r) => r.relief).length;
  const toggle = (rid: string, on: boolean) =>
    setSel((s) => {
      const next = new Set(s);
      if (on) next.add(rid);
      else next.delete(rid);
      return next;
    });
  // Seules les lignes du registre se libèrent d'ici.
  const libres = rows.filter((r) => !r.outside);
  const outside = rows.length - libres.length;
  const coche = canRelease && libres.length > 0;
  const allOn = libres.length > 0 && libres.every((r) => sel.has(r.id));
  const quantite = (r: HolderEngagement) => (r.kind === "stock" ? tpl(e.eng_qty, { n: n(r.qty) }) : null);
  const duree = (r: HolderEngagement) => hoursLabel(r.hours, d.hours);

  return (
    <div className="flex flex-col gap-3">
      {partial && rows.length > 0 && <p className="text-xs leading-snug text-fg-3">{e.eng_partial}</p>}
      {!partial && outside > 0 && <p className="text-xs leading-snug text-fg-3">{tpl(e.eng_outside, { n: n(outside) })}</p>}

      {rows.length === 0 ? (
        <EmptyState carte label={e.eng_empty} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-sm text-fg-2">
              {incidents.length === 1
                ? tpl(e.eng_summary_one, { n: n(rows.length) })
                : tpl(e.eng_summary, { n: n(rows.length), i: n(incidents.length) })}
              {relief > 0 && (
                <>
                  {" · "}
                  <span className="font-semibold text-amber-800 dark:text-amber-400">{tpl(e.eng_relief, { n: n(relief), h: n(reliefHours) })}</span>
                </>
              )}
            </p>
            {coche && chosen.length > 0 && (
              <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px] sm:ms-auto" onClick={() => setLiberer(chosen)}>
                <Icon path={UI_ICONS.check} size={14} />
                {chosen.length === 1 ? d.release.title : tpl(d.release.title_n, { n: String(chosen.length) })}
              </button>
            )}
          </div>

          <div className="hidden md:block">
            <Table
              caption={e.eng_caption}
              headers={[
                ...(coche ? [<SelectBox key="all" checked={allOn} onChange={(on) => setSel(on ? new Set(libres.map((r) => r.id)) : new Set())} label={d.select_all} />] : []),
                e.eng_col_resource,
                e.eng_col_incident,
                e.eng_col_mission,
                e.eng_col_since,
              ]}
            >
              {rows.map((r) => (
                <tr key={r.id} className={TR}>
                  {coche && (
                    <td className="w-10 px-4 py-2.5">
                      {!r.outside && <SelectBox checked={sel.has(r.id)} onChange={(on) => toggle(r.id, on)} label={tpl(d.select_row, { label: r.label })} />}
                    </td>
                  )}
                  <td className={TD}>
                    <div className="flex items-start gap-2">
                      <Pill tone={KIND_TONE[r.kind]} label={d.kind[r.kind]} size="sm" />
                      <div className="min-w-0">
                        <p dir="auto" className="font-semibold text-fg [text-align:match-parent]"><bdi>{r.label}</bdi></p>
                        <p dir="auto" className="text-[11px] text-fg-2 [text-align:match-parent]">
                          <bdi>{[r.detail, quantite(r)].filter(Boolean).join(" · ") || "—"}</bdi>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td dir="auto" className={`${TD} [text-align:match-parent]`}>
                    <bdi className="text-sm text-fg">{r.incidentLabel}</bdi>
                    {r.closed && <span className="ms-2 inline-block align-middle"><Pill tone="red" label={e.eng_closed} size="sm" /></span>}
                  </td>
                  <td dir="auto" className={`${TD_MUTED} max-w-[16rem] [text-align:match-parent]`}>{r.mission || "—"}</td>
                  <td className={TD_MUTED}>
                    <span className="block tabular-nums">{duree(r)}</span>
                    <span className="block text-[11px] text-fg-3">{dayTime(r.since)}</span>
                    {r.relief && <span className="mt-1 inline-block"><Pill tone="amber" label={d.relief} size="sm" /></span>}
                  </td>
                </tr>
              ))}
            </Table>
          </div>

          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((r) => (
              <li key={r.id} className="carte flex flex-col gap-2 p-3">
                <div className="flex items-start gap-2">
                  {coche && !r.outside && (
                    <span className="-ms-2 -mt-2 shrink-0">
                      <SelectBox checked={sel.has(r.id)} onChange={(on) => toggle(r.id, on)} label={tpl(d.select_row, { label: r.label })} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]"><bdi>{r.label}</bdi></p>
                    <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">
                      <bdi>{[r.detail, quantite(r)].filter(Boolean).join(" · ") || "—"}</bdi>
                    </p>
                  </div>
                  <Pill tone={KIND_TONE[r.kind]} label={d.kind[r.kind]} size="sm" />
                </div>
                <p dir="auto" className="text-xs text-fg [text-align:match-parent]">
                  <bdi>{r.incidentLabel}</bdi>
                  {r.mission && <> · <bdi className="text-fg-2">{r.mission}</bdi></>}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-fg-2">
                  <span className="tabular-nums">{duree(r)}</span>
                  {r.relief && <Pill tone="amber" label={d.relief} size="sm" />}
                  {r.closed && <Pill tone="red" label={e.eng_closed} size="sm" />}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {liberer && (
        <ReleaseModal
          targets={liberer.map(releaseTargetOfRow)}
          onClose={() => setLiberer(null)}
          onDone={() => setSel(new Set())}
        />
      )}
    </div>
  );
}
