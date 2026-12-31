"use client";

import { useId, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, SIDE_ICONS } from "@/components/console";
import { IdentityFields } from "@/components/morgue/IdentityFields";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import type { Side } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import { VICTIM_KINDS, type Incident, type IncidentVictim, type VictimKind } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";
import { fromLocalInput, personName, victimBody, victimDraftOf, victimPatch, whenShort, type VictimDraft } from "@/lib/victims";
import { useVictimGesture } from "./useVictimGesture";
import { VictimSummary } from "./VictimSummary";

/** Une personne du bilan, nommée ou non : l'ajouter, ou compléter ce qu'on sait d'elle. */
export function VictimModal({ incident, victim, kind, onClose, onDone }: { incident: Incident; victim?: IncidentVictim; kind: VictimKind; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const p = m.pertes.person;
  const uid = useId();
  const hospitals = useArgos((s) => s.hospitals);
  // Un civil ne sait pas qu'une victime est militaire : la question ne lui est pas posée.
  const military = useAccountSide() === "military";
  const [draft, setDraft] = useState<VictimDraft>(() => victimDraftOf(victim, kind));
  const { busy, error, play } = useVictimGesture(onDone);
  const set = (patch: Partial<VictimDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const patch = victim ? victimPatch(victim, draft) : null;
  const name = personName({ lastName: draft.lastName, firstName: draft.firstName });
  const atMorgue = !!victim?.recordId;
  const hospital = hospitals.find((h) => h.id === draft.hospitalId);

  const submit = () =>
    patch
      ? play(() => api.updateVictim(incident.id, victim!.id, patch), m.victims.saved)
      : play(() => api.addVictim(incident.id, victimBody(draft)), m.victims.added);

  const last = {
    dead: { title: p.step_dead, done: draft.deathAt !== "" },
    injured: { title: p.step_injured, done: draft.hospitalId !== "" },
    missing: { title: p.step_missing, done: draft.lastSeen.trim() !== "" },
  }[draft.kind];
  return (
    <ComposerModal
      title={victim ? p.edit : p.add}
      eyebrow={tpl(p.eyebrow, { name: victim?.id ?? incident.id })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={victim ? p.submit_edit : p.submit_add}
      submitIcon={victim ? undefined : UI_ICONS.plus}
      busy={busy}
      error={error}
      checks={patch ? [{ key: "change", label: p.check_change, ok: Object.keys(patch).length > 0 }] : []}
      preview={
        <VictimSummary
          code={victim?.id}
          name={name ?? m.victims.unidentified}
          kind={draft.kind}
          military={draft.military}
          facts={[
            ...(draft.kind === "dead" ? [{ label: m.victims.death_at, value: whenShort(fromLocalInput(draft.deathAt)) ?? m.victims.time_unknown }] : []),
            ...(draft.kind === "injured" ? [{ label: m.victims.f_hospital, value: <span dir="auto">{hospital?.nom ?? "—"}</span> }] : []),
            ...(draft.kind === "missing" ? [{ label: m.victims.last_seen, value: <span dir="auto">{draft.lastSeen.trim() || "—"}</span> }] : []),
            { label: m.resp.g_sex, value: m.resp.dvi_sex[draft.sex] },
            { label: m.victims.f_age, value: draft.age.trim() ? `${draft.age} ${m.victims.years}` : m.victims.age_unknown },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={p.step_state} hint={atMorgue ? p.step_state_locked : undefined} done>
        {!atMorgue && <ChoiceTiles<VictimKind> label={p.step_state} hideLabel compact columns="grid-cols-3" value={draft.kind} onChange={(k) => set({ kind: k })} tiles={VICTIM_KINDS.map((k) => ({ value: k, title: p.kinds[k] }))} />}
        {military && (
          <div className="flex flex-col gap-1.5">
            <ChoiceTiles<Side>
              label={m.pertes.military.who}
              columns="grid-cols-2"
              value={draft.military ? "military" : "civil"}
              onChange={(s) => set({ military: s === "military" })}
              tiles={[
                { value: "civil", icon: SIDE_ICONS.civil, title: m.pertes.military.civil },
                { value: "military", icon: SIDE_ICONS.military, title: m.pertes.military.mark },
              ]}
            />
            {draft.military && <p className="text-xs text-fg-3">{p.military_hint}</p>}
          </div>
        )}
      </ComposerStep>
      <ComposerStep index={2} title={p.step_identity} hint={p.step_identity_hint} done={!!name}>
        <IdentityFields value={draft} onChange={set} disabled={busy} />
      </ComposerStep>
      <ComposerStep index={3} last title={last.title} done={last.done} optional={m.console.compose.optional}>
        {draft.kind === "dead" && (
          <div>
            <label htmlFor={`${uid}-death`} className={COMPOSE_LABEL}>{m.victims.death_at}</label>
            <input id={`${uid}-death`} type="datetime-local" className={COMPOSE_INPUT} value={draft.deathAt} onChange={(e) => set({ deathAt: e.target.value })} />
          </div>
        )}
        {draft.kind === "injured" && (
          <div>
            <label htmlFor={`${uid}-hosp`} className={COMPOSE_LABEL}>{m.victims.f_hospital}</label>
            <select id={`${uid}-hosp`} className={COMPOSE_INPUT} value={draft.hospitalId} onChange={(e) => set({ hospitalId: e.target.value })}>
              <option value="">{m.victims.f_hospital_none}</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>{`${h.nom} · ${h.ville}`}</option>
              ))}
            </select>
          </div>
        )}
        {draft.kind === "missing" && (
          <div>
            <label htmlFor={`${uid}-seen`} className={COMPOSE_LABEL}>{m.victims.last_seen}</label>
            <input id={`${uid}-seen`} dir="auto" maxLength={160} className={COMPOSE_INPUT} value={draft.lastSeen} onChange={(e) => set({ lastSeen: e.target.value })} />
          </div>
        )}
        <div>
          <label htmlFor={`${uid}-note`} className={COMPOSE_LABEL}>{p.note}</label>
          <input id={`${uid}-note`} dir="auto" maxLength={300} className={COMPOSE_INPUT} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
