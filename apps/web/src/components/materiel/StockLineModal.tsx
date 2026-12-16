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
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { Champ, useNombre } from "@/components/opsnet/OpsnetParts";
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

  return (
    <Modal open title={entry.desig} onClose={onClose} size="md">
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Champ label={d.l_ref} mono>{entry.id}</Champ>
          <Champ label={d.l_cat}><bdi>{entry.cat}</bdi></Champ>
          <Champ label={d.l_park} className="col-span-2"><bdi>{entry.unitName}</bdi></Champ>
          <Champ label={d.l_stock} mono>
            <span className="inline-flex flex-wrap items-center gap-1.5">
              {n(entry.stock)}
              {low && <Pill tone="red" label={m.equip.low_stock} size="sm" />}
            </span>
          </Champ>
          <Champ label={d.l_threshold} mono>{n(entry.threshold)}</Champ>
          <Champ label={d.l_engaged} mono>{n(entry.engaged)}</Champ>
          <div className="min-w-0">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-fg-3">{d.l_cond}</dt>
            <dd className="mt-1"><CondPill cond={entry.cond} /></dd>
          </div>
        </dl>

        <p className={`rounded-lg border px-3 py-2 text-sm ${low ? "border-danger-500/40 bg-danger-500/5 text-fg" : "border-line text-fg-2"}`}>
          {low ? tpl(d.l_low, { n: n(entry.threshold - entry.stock) }) : d.l_ok}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {onMovements && (
            <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => onMovements(entry.id)}>
              <Icon path={UI_ICONS.activity} size={14} />
              {d.l_movements}
            </button>
          )}
          {canAssign &&
            (stockEngageable(entry) > 0 ? (
              <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px] sm:ms-auto" onClick={() => setAssigning(true)}>
                <Icon path={UI_ICONS.target} size={14} />
                {d.l_assign}
              </button>
            ) : (
              <p className="text-xs text-fg-2 sm:ms-auto">{entry.cond === "ok" ? d.l_empty : d.l_not_ok}</p>
            ))}
        </div>
      </div>
      {assigning && <AssignModal picks={[pickOfStock(entry, 1)]} onClose={() => setAssigning(false)} onDone={onClose} />}
    </Modal>
  );
}
