"use client";

// ============================================================================
// IRIS — désigner (ou changer, ou retirer) le responsable d'une capacité
//
// Depuis la carte « responsable » d'une fiche : unité, établissement, hôpital
// de campagne, abri, site mortuaire (ADR 0035). La désignation passe par la
// route de modification de la fiche, avec ses droits et son cantonnement :
// un Responsable Unité désigne le commandant de SON unité, pas d'une autre.
// Elle ne donne aucun droit au compte désigné.
// ============================================================================

import { useState } from "react";
import { api } from "@/lib/api";
import { useResponsibility } from "@/lib/responsibility";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { ComposerModal, ComposerStep, ComposerSummary, LeadPicker } from "@/components/console";
import { leadPatch, leadText, type EntityLead, type LeadChoice, type LeadKind } from "@/lib/leads";

/**
 * Écrire la désignation sur la fiche, par sa route de modification : `lead`
 * est le matricule, `""` pour retirer. Le responsable d'un établissement tient
 * ses hôpitaux de campagne par le sien (`ofHospital`) ; les autres, par la
 * fiche de l'hôpital de campagne.
 */
export function sendLead(kind: LeadKind, entityId: string, lead: string, ofHospital?: string) {
  switch (kind) {
    case "unit":
      return api.updateUnit(entityId, { lead });
    case "hospital":
      return api.updateHospital(entityId, { lead });
    case "shelter":
      return api.updateShelter(entityId, { lead });
    case "morgue":
      return api.updateMorgue(entityId, { lead });
    case "field_hospital":
      return ofHospital ? api.updateFieldHospital(ofHospital, entityId, { lead }) : api.updateFieldRecord(entityId, { lead });
  }
}

const choiceOf = (lead: EntityLead | null | undefined): LeadChoice | null =>
  lead ? { matricule: lead.matricule, nom: lead.nom, ...(lead.grade ? { grade: lead.grade } : {}) } : null;

/** Le responsable désigné tel que les fiches chargées le portent. */
export function useCurrentLead(kind: LeadKind, entityId: string): { lead: EntityLead | null } {
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const shelters = useArgos((s) => s.shelters);
  const morgues = useArgos((s) => s.morgues);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  if (kind === "field_hospital") {
    return { lead: fieldHosps.find((x) => x.id === entityId)?.lead ?? null };
  }
  const list: readonly { id: string; lead?: EntityLead }[] =
    kind === "unit" ? units : kind === "hospital" ? hospitals : kind === "shelter" ? shelters : morgues;
  return { lead: list.find((x) => x.id === entityId)?.lead ?? null };
}

export function DesignateLeadModal({ kind, entityId, entityName, onClose }: { kind: LeadKind; entityId: string; entityName?: string; onClose: () => void }) {
  const m = useModules();
  const l = m.console.lead;
  const f = m.fenetres;
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const reloadMorgues = useArgos((s) => s.reloadMorgues);
  const { lead: current } = useCurrentLead(kind, entityId);
  const mine = useResponsibility();
  const [value, setValue] = useState<LeadChoice | null>(() => choiceOf(current));
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false);
  const patch = leadPatch(current, value);

  const save = async () => {
    if (patch === undefined || busy) return;
    setBusy(true);
    setRefused(false);
    try {
      const res = await sendLead(kind, entityId, patch, mine.kind === "hospital" ? (mine.entityId ?? undefined) : undefined);
      if (res.error || !res.response.ok) {
        setRefused(true);
        return;
      }
      showToast(value ? tpl(l.set, { title: l.title[kind], name: leadText(value) }) : tpl(l.cleared, { title: l.title[kind] }));
      await loadDomain();
      if (kind === "morgue") await reloadMorgues();
      onClose();
    } catch {
      setRefused(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ComposerModal
      title={entityName ? tpl(f.edit_title, { what: l.title[kind], name: entityName }) : l.title[kind]}
      eyebrow={f.eb.lead}
      onClose={onClose}
      onSubmit={() => void save()}
      submitLabel={l.save}
      busy={busy}
      error={refused ? l.refused : null}
      checks={[{ key: "change", label: m.console.compose.check_change, ok: patch !== undefined }]}
      previewHint={l.no_rights}
      preview={
        <ComposerSummary
          code={entityId}
          title={entityName ?? entityId}
          facts={[
            { label: f.today, value: <span dir="auto">{current ? leadText(current) : l.none}</span> },
            { label: f.after, value: <span dir="auto">{value ? leadText(value) : l.none}</span> },
          ]}
        />
      }
    >
      <ComposerStep index={1} last title={l.title[kind]} hint={l.modal_hint} done={!!value}>
        <LeadPicker kind={kind} value={value} onChange={setValue} except={{ kind, id: entityId }} showHint={false} />
      </ComposerStep>
    </ComposerModal>
  );
}
