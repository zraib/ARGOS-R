"use client";

// ============================================================================
// IRIS — modifier une unité depuis sa fiche d'Opsnet
//
// Ce que le serveur laisse changer en opération (`PATCH /units/:id`) :
// corps, commandant désigné (un compte, ADR 0035), effectif déclaré, posture,
// préparation, capacités. Le
// nom et la ville se fixent à la création. Un corps déclaré se change, il ne
// s'efface pas : le serveur n'accepte qu'un des quatre corps. La route est cantonnée (@RequireScope) : un
// Responsable Unité ne modifie que la sienne, l'administrateur toutes. On
// n'envoie que ce qui a changé.
// ============================================================================

import { useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { dispoLabel } from "@/lib/helpers";
import { CapabilityPicker } from "@/components/units/CapabilityPicker";
import { unitFormInitial, type UnitFormState } from "@/components/responsibility/formState";
import type { UpdateUnitBody } from "@/lib/api-client";
import { CORPS, CORPS_ICONS, corpsOf, type Corps } from "@/lib/corps";
import { sideOfUnit } from "@/lib/sides";
import type { Unit } from "@/lib/types";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, Delta, DISPO_SIGNAL, FieldNote, LeadPicker, RangeMeter, Stepper, readinessSignal } from "@/components/console";
import { useSave } from "@/components/console/useSave";
import { leadPatch } from "@/lib/leads";

const DISPOS = ["ready", "standby", "deployed"] as const;

/** Le formulaire de la fiche : celui du responsable, plus le corps (vide tant qu'il n'est pas déclaré). */
export type UnitEditState = UnitFormState & { corps: Corps | "" };

/** Les seuls champs changés ; `null` quand rien ne change. */
export function unitChange(before: UnitEditState, after: UnitEditState): UpdateUnitBody | null {
  const body: UpdateUnitBody = {};
  if (after.corps && after.corps !== before.corps) body.corps = after.corps;
  // Le commandant est un compte désigné (ADR 0035) : son libellé suit, le serveur l'écrit.
  const lead = leadPatch(before.lead, after.lead);
  if (lead !== undefined) body.lead = lead;
  if (after.eff !== before.eff) body.eff = after.eff;
  if (after.dispo !== before.dispo) body.dispo = after.dispo;
  if (after.readiness !== before.readiness) body.readiness = after.readiness;
  const caps = [...after.capabilities].sort().join(",");
  if (caps !== [...before.capabilities].sort().join(",")) body.capabilities = after.capabilities;
  return Object.keys(body).length > 0 ? body : null;
}

export function EditUnitModal({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const t = useDict();
  const m = useModules();
  const e = m.entites;
  const k = m.console;
  const kc = k.compose;
  const f = m.fenetres;
  const { n, pct } = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const loadRoster = useArgos((s) => s.loadRoster);
  const [depart] = useState<UnitEditState>(() => {
    const c = corpsOf(unit);
    return { ...unitFormInitial(unit), corps: c === "none" ? "" : c };
  });
  const [form, setForm] = useState<UnitEditState>(depart);
  const { busy, error, clear, save } = useSave();
  const change = unitChange(depart, form);
  const sig = readinessSignal(form.readiness);

  const edit = (patch: Partial<UnitEditState>) => {
    setForm((x) => ({ ...x, ...patch }));
    clear();
  };
  const enregistrer = () => {
    if (!change) return;
    void save(() => api.updateUnit(unit.id, change), () => {
      showToast(tpl(e.saved_unit, { nom: unit.nom }));
      void loadDomain();
      // La liste nominative rappelle l'effectif déclaré : on la relit aussi.
      void loadRoster();
      onClose();
    });
  };

  return (
    <ComposerModal
      title={tpl(f.edit_title, { what: e.edit_unit, name: unit.nom })}
      eyebrow={f.eb.unit}
      size="2xl"
      onClose={onClose}
      onSubmit={enregistrer}
      submitLabel={m.resp.save}
      busy={busy}
      error={error}
      checks={[
        { key: "corps", label: kc.check_corps, ok: form.corps !== "" },
        { key: "change", label: kc.check_change, ok: change !== null },
      ]}
      previewHint={e.edit_unit_hint}
      preview={
        <ComposerSummary
          code={unit.id}
          title={unit.nom}
          facts={[
            { label: k.corps_label, value: <Delta from={depart.corps ? k.corps[depart.corps].short : "—"} to={form.corps ? k.corps[form.corps].short : "—"} /> },
            { label: m.resp.u_effectif, value: <Delta from={n(depart.eff)} to={n(form.eff)} /> },
            { label: m.resp.u_posture, value: <Delta from={dispoLabel(depart.dispo, t)} to={dispoLabel(form.dispo, t)} />, signal: DISPO_SIGNAL[form.dispo] },
            { label: m.resp.u_readiness, value: <Delta from={pct(depart.readiness)} to={pct(form.readiness)} />, signal: sig },
            { label: kc.s_caps, value: <Delta from={n(depart.capabilities.length)} to={n(form.capabilities.length)} /> },
            { label: m.resp.u_cmdt, value: <span dir="auto">{form.lead?.nom ?? "—"}</span> },
          ]}
        />
      }
    >
      {/* Un corps déclaré se change, il ne s'efface pas. */}
      <ComposerStep index={1} title={k.corps_label} hint={k.corps_hint} done={form.corps !== ""}>
        <ChoiceTiles
          label={k.corps_label}
          hideLabel
          columns="grid-cols-2 sm:grid-cols-3"
          tiles={CORPS.map((v) => ({ value: v, code: k.corps[v].short, icon: CORPS_ICONS[v], title: k.corps[v].long, sub: m.moyens.side[sideOfUnit({ corps: v })] }))}
          value={form.corps}
          onChange={(corps) => edit({ corps })}
        />
      </ComposerStep>
      <ComposerStep index={2} title={kc.s_force} hint={kc.s_force_hint} done>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Stepper label={m.resp.u_effectif} value={form.eff} onChange={(eff) => edit({ eff })} step={10} />
          <RangeMeter label={m.resp.u_readiness} value={form.readiness} onChange={(readiness) => edit({ readiness })} signal={sig} />
        </div>
        <ChoiceTiles
          label={kc.posture}
          compact
          columns="grid-cols-1 sm:grid-cols-3"
          tiles={DISPOS.map((v) => ({ value: v, title: dispoLabel(v, t), sub: kc.posture_sub[v], signal: DISPO_SIGNAL[v] }))}
          value={form.dispo}
          onChange={(dispo) => edit({ dispo })}
        />
      </ComposerStep>
      <ComposerStep index={3} title={kc.s_caps} hint={kc.s_caps_hint} optional={kc.optional} done={form.capabilities.length > 0}>
        <CapabilityPicker value={form.capabilities} onChange={(capabilities) => edit({ capabilities })} console />
      </ComposerStep>
      <ComposerStep index={4} last title={k.lead.step.unit} hint={k.lead.modal_hint} optional={kc.optional} done={!!form.lead}>
        <LeadPicker kind="unit" value={form.lead} onChange={(lead) => edit({ lead })} except={{ kind: "unit", id: unit.id }} showHint={false} />
        {!depart.lead && depart.cmdt.trim() && depart.cmdt.trim() !== "—" && <FieldNote>{tpl(k.lead.legacy, { text: depart.cmdt })}</FieldNote>}
      </ComposerStep>
    </ComposerModal>
  );
}
