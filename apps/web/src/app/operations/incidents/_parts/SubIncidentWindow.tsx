"use client";

import { useState } from "react";
import { SubIncidentWizard } from "@/app/operations/incidents/_parts/SubIncidentWizard";
import { ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { apiOutcome, failureMessage } from "@/components/incidents/apiResult";
import { tollFigures } from "@/components/incidents/incidentView";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import { tollOf } from "@/lib/casualties";
import { sevBadge, subTypeLabel } from "@/lib/helpers";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident, SubIncident } from "@/lib/types";

/** La fenêtre d'un sous-incident : ajouter, corriger, ou retirer. Rendue au niveau de la page, une seule à la fois. */
export function SubIncidentWindow({ incident, sub, remove, onClose }: { incident: Incident; sub?: SubIncident; remove?: boolean; onClose: () => void }) {
  return remove && sub ? <RemoveSubIncident incident={incident} sub={sub} onClose={onClose} /> : <SubIncidentWizard incident={incident} sub={sub} onClose={onClose} />;
}

/** Retirer un sous-incident efface ce qu'on en savait, bilan compris : on le relit avant. */
function RemoveSubIncident({ incident, sub, onClose }: { incident: Incident; sub: SubIncident; onClose: () => void }) {
  const t = useDict();
  const m = useModules();
  const op = m.operations;
  const { n } = useFormat();
  const lang = useArgos((s) => s.lang);
  const types = useArgos((s) => s.subCatalog.types);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const outcome = await apiOutcome(api.removeSubIncident(incident.id, sub.id));
    setBusy(false);
    if (outcome !== "ok") return setError(failureMessage(op.failure, outcome, op.detail.remove));
    await loadDomain();
    showToast(t.si_removed);
    onClose();
  };

  return (
    <ComposerModal
      size="lg"
      danger
      title={op.detail.remove}
      eyebrow={`${incident.id} · ${incident.titre}`}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={op.detail.remove}
      submitIcon={UI_ICONS.trash}
      busy={busy}
      error={error}
      preview={
        <ComposerSummary
          code={sub.id}
          title={subTypeLabel(sub.type, types, lang)}
          marks={<Badge {...sevBadge(sub.sev, t)} />}
          facts={sub.casualties ? tollFigures(sub.type, tollOf(sub.type, sub.casualties), m.wizard).map((x) => ({ label: x.label, value: n(x.value) })) : []}
        />
      }
    >
      <ComposerStep index={1} last title={op.detail.remove_what} hint={op.detail.remove_hint} done>
        {sub.note && <p dir="auto" className="text-sm leading-relaxed text-fg-2 [text-align:match-parent]">{sub.note}</p>}
      </ComposerStep>
    </ComposerModal>
  );
}
