"use client";

// ============================================================================
// IRIS — panneau « où sont les sites » d'un tableau de bord
//
// Le croquis, la légende de ses états (seulement ceux qui y figurent, comptés)
// et le tableau des mêmes sites. Partagé par l'accueil et cinq registres.
// ============================================================================

import type { ReactNode } from "react";
import { useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import { SiteMap, type MapIncident } from "@/components/charts/SiteMap";
import { SIGNAL_FILL, type Signal } from "@/components/console/signal";
import { DashPanel } from "@/components/dashboards/DashPanel";
import type { DashSite } from "@/components/dashboards/sites";

const ORDER: readonly Signal[] = ["crit", "high", "warn", "info", "ok", "idle"];

export function SitesPanel({
  title,
  sites,
  sizeLabel,
  incidents,
  onOpen,
  lead,
  height,
  className,
}: {
  title: string;
  sites: readonly DashSite[];
  sizeLabel: string;
  incidents?: readonly MapIncident[];
  onOpen?: (id: string) => void;
  /** Au-dessus du croquis : le choix du registre, sur l'accueil. */
  lead?: ReactNode;
  height?: number;
  className?: string;
}) {
  const d = useModules().tableaux;
  const { n } = useFormat();
  const states = ORDER.map((signal) => ({ signal, list: sites.filter((s) => s.signal === signal) })).filter((g) => g.list.length > 0);
  // Une colonne par fait rencontré : un établissement sans réanimation laisse la sienne vide.
  const facts = [...new Set(sites.flatMap((s) => s.facts?.map((f) => f.label) ?? []))];
  return (
    <DashPanel
      title={title}
      className={className}
      empty={sites.length === 0 && d.ov.map.empty}
      table={{
        headers: [title, d.col_state, ...facts],
        rows: states.flatMap((g) => g.list).map((s) => ({
          key: s.id,
          cells: [s.label, s.state, ...facts.map((label) => s.facts?.find((f) => f.label === label)?.value ?? "—")],
          onOpen: onOpen && (() => onOpen(s.id)),
        })),
      }}
    >
      <div className="flex flex-col gap-3">
        {lead}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
          {states.map((g) => (
            <li key={g.signal} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${SIGNAL_FILL[g.signal]}`} />
              {g.list[0].state}
              <span className="font-semibold tabular-nums text-fg">{n(g.list.length)}</span>
            </li>
          ))}
        </ul>
        <SiteMap label={title} sites={sites} sizeLabel={sizeLabel} incidents={incidents} onOpen={onOpen} height={height} />
      </div>
    </DashPanel>
  );
}
