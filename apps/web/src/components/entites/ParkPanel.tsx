"use client";

// ============================================================================
// IRIS — volet « Équipement » de la fiche d'une unité (ADR 0025, 0032)
//
// Le parc réel de l'unité (`/equipment-parks/:id/items`), en lecture : ce
// qu'elle tient, l'état de chaque article, ce qui passe sous le seuil. Les
// gestes de stock (entrée, sortie, transfert, correction) restent dans
// « Moyens et équipement », qui tient le journal : un seul endroit pour les
// écrire, donc un seul journal à relire.
// ============================================================================

import { useEffect, useState } from "react";
import { useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Table, TR, TD, TD_MUTED, TD_STRONG } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { Champ, Chargement, useNombre } from "@/components/opsnet/OpsnetParts";
import { parkReading } from "@/lib/entites";
import type { components } from "@/lib/api-client/openapi";
import { ScreenLink } from "@/components/ui/ScreenLink";

type EquipItem = components["schemas"]["EquipItem"];
/** Parc lu sur l'API : `null` pendant la lecture, `"denied"` si la lecture est refusée. */
export type Park = EquipItem[] | "denied" | null;

const COND_TONES: Record<EquipItem["cond"], Tone> = { ok: "green", repair: "amber", oos: "red" };

/** Lit le parc d'une unité ; relu quand l'unité change. */
export function usePark(unitId: string, enabled = true): Park {
  const [park, setPark] = useState<{ id: string; park: Park }>({ id: unitId, park: null });
  useEffect(() => {
    if (!enabled) return;
    let vivant = true;
    void api
      .getParkItems(unitId)
      .then((res) => {
        if (vivant) setPark({ id: unitId, park: Array.isArray(res.data) ? res.data : "denied" });
      })
      .catch(() => {
        if (vivant) setPark({ id: unitId, park: "denied" });
      });
    return () => {
      vivant = false;
    };
  }, [unitId, enabled]);
  return park.id === unitId ? park.park : null;
}

export function ParkPanel({ park }: { park: Park }) {
  const t = useDict();
  const m = useModules();
  const e = m.entites;
  const n = useNombre();

  if (park === null) return <Chargement />;
  if (park === "denied") return <EmptyState carte label={e.park_denied} />;

  const lecture = parkReading(park);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-sm text-fg-2">
          {tpl(e.park_summary, { n: n(lecture.total), low: n(lecture.low), repair: n(lecture.repair), oos: n(lecture.oos) })}
        </p>
        <ScreenLink href="/capacite/moyens?vue=catalog" className="btn-discret text-sm max-lg:min-h-[44px] sm:ms-auto">
          <Icon path={UI_ICONS.package} size={14} />
          {e.park_open}
        </ScreenLink>
      </div>
      <p className="text-xs leading-snug text-fg-3">{e.park_hint}</p>

      {park.length === 0 && <EmptyState carte label={m.resp.e_empty} />}

      {/* Tableau : à partir de `md`, quatre colonnes redeviennent lisibles. */}
      {park.length > 0 && (
        <div className="hidden md:block">
          <Table caption={e.park_caption} headers={[t.h_desig, t.h_cat, t.h_qty, t.h_state]}>
            {park.map((it) => {
              const low = it.stock < it.threshold;
              return (
                <tr key={it.id} className={TR}>
                  <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{it.desig}</td>
                  <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{it.cat}</td>
                  <td className={`${TD} font-mono text-xs tabular-nums ${low ? "font-semibold text-red-700 dark:text-danger-400" : "text-fg-2"}`}>
                    {n(it.stock)}
                    <span className="ms-1 font-sans text-[11px] font-normal text-fg-3">/ {n(it.threshold)}</span>
                  </td>
                  <td className={TD}>
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <Pill tone={COND_TONES[it.cond]} label={m.resp.equip_cond[it.cond]} />
                      {low && <Pill tone="red" label={m.resp.e_low} />}
                    </span>
                  </td>
                </tr>
              );
            })}
          </Table>
        </div>
      )}

      {/* Sous `md` : une carte par article — mêmes colonnes, aucune donnée perdue. */}
      {park.length > 0 && (
        <ul className="flex flex-col gap-2 md:hidden">
          {park.map((it) => {
            const low = it.stock < it.threshold;
            return (
              <li key={it.id} className="carte flex flex-col gap-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span dir="auto" className="min-w-0 break-words text-sm font-semibold text-fg">{it.desig}</span>
                  <span className="shrink-0">
                    <Pill tone={COND_TONES[it.cond]} label={m.resp.equip_cond[it.cond]} />
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  <Champ label={t.h_cat}>
                    <span dir="auto">{it.cat}</span>
                  </Champ>
                  <Champ label={t.h_qty}>
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <span className={`font-mono tabular-nums ${low ? "font-semibold text-red-700 dark:text-danger-400" : ""}`}>{n(it.stock)}</span>
                      {low && <Pill tone="red" label={m.resp.e_low} size="sm" />}
                    </span>
                  </Champ>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
