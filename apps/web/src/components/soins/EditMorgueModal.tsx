"use client";

// ============================================================================
// IRIS — modifier la fiche d'un site mortuaire
//
// Nom, type, emplacements réfrigérés, effectif déclaré et statut. « Plein »
// n'est pas proposé : il se constate quand tous les emplacements sont pris.
// On n'envoie que ce qui change ; un responsable de site ne modifie que le
// sien (le serveur le vérifie de nouveau).
// ============================================================================

import { useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, Delta, SelectField, SidePicker, Stepper, TextField, type Signal } from "@/components/console";
import { useSave } from "@/components/console/useSave";
import { morgueChangeBody, morgueDraftOf, morgueProblem, type MorgueDeclaredStatus, type MorgueDraft } from "@/lib/soins";
import { MORGUE_TYPES, type MorgueSite } from "@/lib/types";
import { sideOfMorgue } from "@/lib/sides";

const STATUSES: readonly MorgueDeclaredStatus[] = ["op", "partial", "closed"];
const STATUS_SIGNAL: Record<MorgueDeclaredStatus, Signal> = { op: "ok", partial: "warn", closed: "idle" };

export function EditMorgueModal({ site, onClose, onSaved }: { site: MorgueSite; onClose: () => void; onSaved?: () => void }) {
  const m = useModules();
  const s = m.soins;
  const k = m.console.compose;
  const f = m.fenetres;
  const { n } = useFormat();
  const showToast = useArgos((st) => st.showToast);
  const reloadMorgues = useArgos((st) => st.reloadMorgues);
  const hospitals = useArgos((st) => st.hospitals);
  const [before] = useState<MorgueDraft>(() => morgueDraftOf(site));
  const [d, setD] = useState<MorgueDraft>(before);
  const { busy, error, clear, save } = useSave();

  const problem = morgueProblem(d);
  const change = morgueChangeBody(site, d);
  const edit = (patch: Partial<MorgueDraft>) => {
    clear();
    setD((cur) => ({ ...cur, ...patch }));
  };
  const enregistrer = () => {
    if (problem !== null || !change) return;
    void save(() => api.updateMorgue(site.id, change), () => {
      showToast(tpl(s.saved_morgue, { name: d.nom.trim() }));
      void reloadMorgues();
      onSaved?.();
      onClose();
    });
  };

  return (
    <ComposerModal
      title={tpl(f.edit_title, { what: s.edit_morgue, name: site.nom })}
      eyebrow={f.eb.morgue}
      size="2xl"
      onClose={onClose}
      onSubmit={enregistrer}
      submitLabel={m.capacite.roster.save}
      busy={busy}
      error={error}
      checks={[
        { key: "name", label: k.check_name, ok: problem !== "name" },
        { key: "change", label: k.check_change, ok: change !== null },
      ]}
      preview={
        <ComposerSummary
          code={site.id}
          title={d.nom.trim() || k.unnamed_morgue}
          facts={[
            { label: m.morgue.f_type, value: <Delta from={m.morgue.types[before.type]} to={m.morgue.types[d.type]} /> },
            { label: m.resp.g_capacity, value: <Delta from={n(before.capacity)} to={n(d.capacity)} /> },
            { label: m.resp.g_staff, value: <Delta from={n(before.staff)} to={n(d.staff)} /> },
            { label: m.resp.g_status, value: m.resp.morgue_statut[d.statut], signal: STATUS_SIGNAL[d.statut] },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={k.s_identity} hint={f.hint.morgue_identity} done={problem !== "name"}>
        <TextField label={s.f_site_name} value={d.nom} maxLength={120} onChange={(nom) => edit({ nom })} />
        <SelectField label={m.morgue.f_type} value={d.type} onChange={(v) => edit({ type: v as MorgueDraft["type"] })} options={MORGUE_TYPES.map((v) => ({ value: v, label: m.morgue.types[v] }))} />
        <SidePicker value={d.side ?? sideOfMorgue(site, hospitals)} onChange={(side) => edit({ side })} />
      </ComposerStep>
      <ComposerStep index={2} title={k.s_morgue_capacity} hint={k.s_morgue_capacity_hint} done>
        <div className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2">
          <Stepper label={m.resp.g_capacity} value={d.capacity} onChange={(capacity) => edit({ capacity })} />
          <Stepper label={m.resp.g_staff} value={d.staff} onChange={(staff) => edit({ staff })} />
        </div>
      </ComposerStep>
      <ComposerStep index={3} last title={m.resp.g_status} hint={s.full_note} done>
        <ChoiceTiles
          label={m.resp.g_status}
          hideLabel
          compact
          columns="grid-cols-1 sm:grid-cols-3"
          tiles={STATUSES.map((v) => ({ value: v, title: m.resp.morgue_statut[v], signal: STATUS_SIGNAL[v] }))}
          value={d.statut}
          onChange={(statut) => edit({ statut })}
        />
      </ComposerStep>
    </ComposerModal>
  );
}
