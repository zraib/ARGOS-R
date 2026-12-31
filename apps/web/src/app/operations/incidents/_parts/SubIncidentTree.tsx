"use client";

import { useDict } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useCan } from "@/lib/usePermissions";
import type { Incident, SubIncident } from "@/lib/types";
import { SubIncidentCard } from "@/app/operations/incidents/_parts/SubIncidentCard";
import { MICRO } from "@/app/operations/incidents/_parts/shared";

/**
 * Arborescence des sous-incidents affichée sous la ligne de l'incident dans le
 * tableau (guide vertical + connecteurs horizontaux, feuille « ajouter »).
 */
export function SubIncidentTree({ incident, onAddSub, onEditSub, onRemoveSub }: { incident: Incident; onAddSub: () => void; onEditSub: (sub: SubIncident) => void; onRemoveSub: (sub: SubIncident) => void }) {
  const t = useDict();
  const canAdd = useCan("subincidents:create") && incident.st !== "closed" && !incident.archived;
  const subs = incident.subIncidents ?? [];

  // Indentation réduite sous md : à 375 px chaque pixel d'indentation est pris
  // sur la largeur utile des cartes filles.
  return (
    <div className="animate-fade-in ps-0 md:ps-6">
      <div className={`mb-2 flex items-center gap-1.5 ${MICRO}`}>
        <Icon path={UI_ICONS.branch} size={12} strokeWidth={2} />
        {t.si_title} <span className="tabular-nums">({subs.length})</span>
      </div>
      <ul className="ms-1.5 flex flex-col gap-2 border-s-2 border-line-strong ps-3 md:ps-4">
        {subs.map((s) => (
          <li key={s.id} className="relative min-w-0 max-w-3xl">
            <span aria-hidden="true" className="absolute -start-3 top-4 h-px w-2.5 bg-line-strong md:-start-4 md:w-3.5" />
            <SubIncidentCard incident={incident} sub={s} onEdit={onEditSub} onRemove={onRemoveSub} />
          </li>
        ))}
        {canAdd && (
          <li className="relative">
            <span aria-hidden="true" className="absolute -start-3 top-1/2 h-px w-2.5 bg-line-strong md:-start-4 md:w-3.5" />
            <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={onAddSub}>
              <Icon path={UI_ICONS.plus} size={13} /> {t.si_add}
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}
