"use client";

import { useArgos, useDict } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { canManageSubIncidents } from "@/lib/roles";
import type { Incident } from "@/lib/types";
import { SubIncidentCard } from "@/app/operations/incidents/_parts/SubIncidentCard";
import { MICRO } from "@/app/operations/incidents/_parts/shared";

/** Section « sous-incidents » de la modale de détails : liste en lecture seule + bouton d'ajout (ouvre une modale SÉPARÉE). */
export function SubIncidentSection({ incident, onAdd }: { incident: Incident; onAdd: () => void }) {
  const t = useDict();
  const role = useArgos((s) => s.role);
  // Ajouter un sous-incident : administrateurs, OPCOM, TACOM et cellule bleue (`subincidents:create`).
  const canAdd = canManageSubIncidents(role);
  const subs = incident.subIncidents ?? [];

  return (
    <section className="border-t border-line pt-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className={MICRO}>
          {t.si_title} <span className="tabular-nums">({subs.length})</span>
        </h3>
        {canAdd && (
          <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={onAdd}>
            <Icon path={UI_ICONS.plus} size={13} /> {t.si_add}
          </button>
        )}
      </div>

      {subs.length === 0 && <p className="text-xs text-fg-3">{t.si_none}</p>}

      {subs.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {subs.map((s) => (
            <li key={s.id}>
              <SubIncidentCard incident={incident} sub={s} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
