"use client";

// ============================================================================
// IRIS — une ligne de matériel d'un parc, vue de la recherche des moyens
// (ADR 0032)
//
// Ce qu'un chef de parc veut savoir avant de sortir du matériel : combien en
// stock, le seuil d'alerte (et ce qu'il manque pour y revenir), combien est
// déjà sorti sur des incidents, l'état. De là : engager une quantité sur un
// incident, ou ouvrir le journal des mouvements de l'article.
// ============================================================================

import { useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { ComposerSummary, FactList, RecordAction, RecordModal, RecordNote, RecordSection } from "@/components/console";
import { useNombre } from "@/components/opsnet/OpsnetParts";
import { AssignModal } from "@/components/registres/AssignModal";
import { useEngagementRights } from "@/components/registres/RegistresParts";
import { pickOfStock, type StockEntry } from "@/lib/registres";
import { isLow, stockEngageable } from "@/lib/materiel";
import { CondPill } from "@/components/materiel/MaterielParts";

export function StockLineModal({
  entry,
  canAssign: serverAssign,
  onClose,
  onMovements,
}: {
  entry: StockEntry;
  /** Le serveur dit que le compte peut engager (`canAssign` de la recherche). */
  canAssign: boolean;
  onClose: () => void;
  /** Ouvre le journal des mouvements, filtré sur l'article ; absent si le compte ne le lit pas. */
  onMovements?: (itemId: string) => void;
}) {
  const m = useModules();
  const d = m.materiel;
  const n = useNombre();
  const rights = useEngagementRights();
  const [assigning, setAssigning] = useState(false);
  const low = isLow(entry);
  const canAssign = serverAssign && rights.canAssign;
  const engageable = stockEngageable(entry) > 0;

  if (assigning) return <AssignModal picks={[pickOfStock(entry, 1)]} onClose={() => setAssigning(false)} onDone={onClose} />;
  return (
    <RecordModal
      title={entry.desig}
      eyebrow={m.fenetres.eb.stock}
      size="lg"
      onClose={onClose}
      summary={
        <ComposerSummary
          code={entry.id}
          title={<bdi>{entry.desig}</bdi>}
          marks={<CondPill cond={entry.cond} />}
          facts={[
            { label: d.l_cat, value: <bdi>{entry.cat}</bdi> },
            { label: d.l_park, value: <bdi>{entry.unitName}</bdi> },
          ]}
        />
      }
      actions={
        <>
          {canAssign && engageable && <RecordAction tone="main" icon={UI_ICONS.target} label={d.l_assign} onClick={() => setAssigning(true)} />}
          {canAssign && !engageable && <p className="text-xs leading-snug text-fg-2">{entry.cond === "ok" ? d.l_empty : d.l_not_ok}</p>}
          {onMovements && <RecordAction icon={UI_ICONS.activity} label={d.l_movements} onClick={() => onMovements(entry.id)} />}
        </>
      }
    >
      <RecordSection title={d.l_stock}>
        <FactList
          facts={[
            { label: d.l_stock, value: n(entry.stock), signal: low ? "crit" : undefined },
            { label: d.l_threshold, value: n(entry.threshold) },
            { label: d.l_engaged, value: n(entry.engaged) },
          ]}
        />
        <RecordNote warn={low}>{low ? tpl(d.l_low, { n: n(entry.threshold - entry.stock) }) : d.l_ok}</RecordNote>
      </RecordSection>
    </RecordModal>
  );
}
