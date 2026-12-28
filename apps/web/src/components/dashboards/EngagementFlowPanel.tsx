"use client";

// ============================================================================
// IRIS — panneau « qui est parti où », commun à quatre tableaux de bord
//
// Les personnes et les véhicules engagés, de leur entité à l'opération qu'ils
// servent. L'écran choisit les engagements à montrer ; les plus petites
// origines se réunissent sous « Autres », le tableau les détaille toutes.
// ============================================================================

import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import { FlowDiagram } from "@/components/charts/FlowDiagram";
import { DashPanel } from "@/components/dashboards/DashPanel";
import { foldFlow } from "@/lib/charts/flow";
import { engagementFlows } from "@/lib/dashboards/synthese";
import type { EngagementView } from "@/lib/registres";

const OTHERS = "@autres";

export function EngagementFlowPanel({
  title,
  empty,
  insight,
  open,
  max = 8,
  className,
  onHolder,
}: {
  title: string;
  empty: string;
  insight: (engaged: number, operations: number) => string;
  open: readonly EngagementView[];
  /** Origines montrées, « Autres » comprise. */
  max?: number;
  className?: string;
  /** Ouvrir la fiche d'une entité ; absent, les noms ne sont que lus. */
  onHolder?: (id: string) => void;
}) {
  const d = useModules().tableaux;
  const f = d.ov.flow;
  const { n } = useFormat();
  const flows = useMemo(() => engagementFlows(open), [open]);
  const links = useMemo(() => foldFlow(flows.links, max, OTHERS), [flows, max]);
  const engaged = flows.links.reduce((s, l) => s + l.value, 0);
  return (
    <DashPanel
      title={title}
      className={className}
      insight={insight(engaged, flows.incidents.size)}
      empty={links.length === 0 && empty}
      table={{
        headers: [f.from, f.to, d.col_total],
        rows: flows.links.map((l) => ({ key: `${l.from}→${l.to}`, cells: [flows.holders.get(l.from) ?? l.from, flows.incidents.get(l.to) ?? l.to, n(l.value)] })),
      }}
    >
      <FlowDiagram
        label={title}
        links={links}
        restKey={OTHERS}
        nameOf={(side, key) => (key === OTHERS ? d.others : ((side === "from" ? flows.holders : flows.incidents).get(key) ?? key))}
        onOpen={onHolder && ((side, key) => (side === "from" && key !== OTHERS ? () => onHolder(key.split("/")[1]) : undefined))}
        format={n}
        headers={{ from: f.from, to: f.to }}
      />
    </DashPanel>
  );
}
