"use client";

import { useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { sevBadge, subTypeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useCan } from "@/lib/usePermissions";
import type { Incident, SubIncident } from "@/lib/types";
import { llTxt } from "@/app/operations/incidents/_parts/shared";
import { tollOf } from "@/lib/casualties";
import { tollFigures } from "@/components/incidents/incidentView";
import { apiOutcome, failureMessage } from "@/components/incidents/apiResult";
import { EventTime } from "@/components/ui/EventTime";


/**
 * Carte d'un sous-incident (gravité, type, précision, heure, bilan, moyens,
 * correction, retrait). Partagée entre la fiche de l'incident, sa modale de
 * détails et l'arborescence de la liste.
 */
export function SubIncidentCard({ incident, sub, onEdit }: { incident: Incident; sub: SubIncident; onEdit: (sub: SubIncident) => void }) {
  const t = useDict();
  const m = useModules();
  const op = m.operations;
  const sd = op.detail;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const subCatalog = useArgos((s) => s.subCatalog);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);
  // Corriger et retirer sont deux droits : une équipe opérations corrige, elle ne retire pas.
  const open = incident.st !== "closed" && !incident.archived;
  const canEdit = useCan("subincidents:update") && open;
  const canRemove = useCan("subincidents:archive") && open;
  const [busy, setBusy] = useState(false);

  const sb = sevBadge(sub.sev, t);
  const su = units.filter((u) => sub.responders?.units.includes(u.id));
  const sh = hospitals.filter((h) => sub.responders?.hospitals.includes(h.id));
  const typeName = subTypeLabel(sub.type, subCatalog.types, lang);
  const c = sub.casualties;
  const n = f.n;
  const chip = "rounded-md bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-fg";

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const outcome = await apiOutcome(api.removeSubIncident(incident.id, sub.id));
      if (outcome !== "ok") {
        // Refus ou panne : le sous-incident reste rattaché, et on le dit.
        showToast(failureMessage(op.failure, outcome, sd.remove));
        return;
      }
      await loadDomain();
      showToast(t.si_removed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-surface px-3 py-2">
      {/* La ligne d'en-tête passe à la ligne : à 375 px gravité + type + note +
          heure ne tiennent pas côte à côte. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge type={sb.type} label={sb.label} />
        <span className="min-w-0 break-words text-sm font-medium text-fg">{typeName}</span>
        {sub.note && <span dir="auto" className="min-w-0 break-words text-xs text-fg-2">{sub.note}</span>}
        <EventTime at={sub.createdAt} time={sub.time} className="ms-auto font-mono text-[11px] text-fg-3" />
        {canEdit && (
          <button
            type="button"
            onClick={() => onEdit(sub)}
            className="cible-tactile inline-flex shrink-0 items-center justify-center rounded-md p-1 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
            title={t.act_edit}
            aria-label={tpl(sd.edit_named, { name: typeName })}
          >
            <Icon path={UI_ICONS.edit} size={13} />
          </button>
        )}
        {canRemove && (
          <button
            type="button"
            onClick={() => void remove()}
            disabled={busy}
            className="cible-tactile inline-flex shrink-0 items-center justify-center rounded-md p-1 text-fg-3 transition-colors hover:bg-danger-500/10 hover:text-red-700 dark:hover:text-danger-400 disabled:opacity-40"
            title={sd.remove}
            aria-label={tpl(sd.remove_named, { name: typeName })}
          >
            <Icon path={UI_ICONS.close} size={13} strokeWidth={2.5} />
          </button>
        )}
      </div>
      {(c || sub.ll) && (
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
          {c && tollFigures(sub.type, tollOf(sub.type, c), m.wizard).map((x) => (
            <div key={x.key} className="flex gap-1"><dt>{x.label}</dt><dd className="font-semibold tabular-nums text-fg">{n(x.value)}</dd></div>
          ))}
          {sub.ll && (
            <div className="flex gap-1">
              <dt className="sr-only">{t.f_coords}</dt>
              <dd className="font-mono text-[11px] text-fg-3"><bdi dir="ltr">{llTxt(sub.ll)}</bdi></dd>
            </div>
          )}
        </dl>
      )}
      {(su.length > 0 || sh.length > 0) && (
        <ul aria-label={t.det_responders} className="flex flex-wrap gap-1">
          {su.map((u) => <li key={u.id} dir="auto" className={chip}>{u.nom}</li>)}
          {sh.map((h) => <li key={h.id} dir="auto" className={chip}>{h.nom}</li>)}
        </ul>
      )}
    </div>
  );
}
