"use client";

// ============================================================================
// IRIS — modifier ou retirer un hôpital de campagne, dans la fenêtre commune
//
// Les étapes suivent celles du déploiement. L'état vient en premier : c'est
// lui qui décide du reste. Replié, seul l'état se change (rouvrir) ; pour
// replier, il faut que les lits soient vides. Le responsable de l'hôpital ne
// change pas son réseau : il se décide au-dessus de lui. Dès qu'il est nommé, il
// est seul à tenir le contenu de la fiche (ADR 0048) : les autres comptes n'ont
// ici que l'état, le réseau, l'opération servie et le directeur.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useHeldSides } from "@/lib/useHeldSides";
import {
  ChipPicker,
  ChoiceTiles,
  COMPOSE_INPUT,
  COMPOSE_LABEL,
  ComposerModal,
  ComposerStep,
  ComposerSummary,
  coordsLabel,
  LeadPicker,
  OperationSelect,
  PointPicker,
  Stepper,
  useServesSomething,
  type Signal,
} from "@/components/console";
import {
  CARE_SPECIALTIES,
  FIELD_KINDS,
  FIELD_LIMITS,
  FIELD_STATUSES,
  fieldChangeBody,
  fieldDraftOf,
  fieldProblem,
  readCoord,
  type FieldDraft,
  type FieldKind,
  type FieldStatus,
} from "@/lib/field-hospitals";
import { leadText } from "@/lib/leads";
import { FieldStatusPill } from "@/components/field-hospitals/FieldParts";
import { useFieldGesture, type FieldRecordView } from "@/components/field-hospitals/useFieldRecord";
import { HOSPITAL_KIND_ICONS } from "@/components/soins/hospinetConsole";

export const FIELD_SIGNAL: Record<FieldStatus, Signal> = { op: "ok", partial: "warn", closed: "idle" };

export function EditFieldModal({ record, onClose, onSaved }: { record: FieldRecordView; onClose: () => void; onSaved: () => Promise<void> | void }) {
  const m = useModules();
  const f = m.capacite.fieldHosp;
  const k = m.console.compose;
  const care = m.console.care;
  const lead = m.console.lead;
  const net = m.soins.net;
  const { n } = useFormat();
  const uid = useId();
  const h = record.field;
  /** Changer de réseau, c'est changer de côté : l'Administration seule tient les deux. */
  const bothSides = useHeldSides().length > 1;
  const network = useArgos((s) => s.fieldHosps);
  const showToast = useArgos((s) => s.showToast);
  const { busy, error, setError, save } = useFieldGesture(record, onSaved);
  const [draft, setDraft] = useState<FieldDraft>(() => fieldDraftOf({ defaultKind: h.kind, defaultLl: h.ll }, h));
  const edit = (patch: Partial<FieldDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError(null);
  };

  const serves = useServesSomething(h);
  const replie = h.statut === "closed";
  /** Le compte tient les chiffres de la fiche ; sinon il n'a que l'état, l'opération servie et le directeur. */
  const keeps = h.canKeep;
  const problem = fieldProblem(draft, network.map((x) => x.nom).filter((x) => x !== h.nom));
  const change = fieldChangeBody(h, draft);
  const cap = Number(draft.cap) || 0;
  const occ = Number(draft.occ) || 0;
  const lon = readCoord(draft.lon);
  const lat = readCoord(draft.lat);
  const moved: [number, number] | null = lon !== null && lat !== null && (lon !== h.ll[0] || lat !== h.ll[1]) ? [lon, lat] : null;

  const submit = async () => {
    if (!change) return;
    if (!(await save(replie ? { statut: draft.statut } : change))) return;
    const toast = change.statut === "closed" ? f.closed_toast : replie ? f.reopened_toast : f.saved_toast;
    showToast(tpl(toast, { nom: change.nom ?? h.nom }));
    onClose();
  };

  const kindTiles = (
    <ChoiceTiles<FieldKind>
      label={f.f_kind}
      columns="grid-cols-2"
      tiles={FIELD_KINDS.map((v) => ({ value: v, code: net.kinds[v].code, icon: HOSPITAL_KIND_ICONS[v], title: net.kinds[v].short }))}
      value={draft.kind}
      onChange={(kind) => edit({ kind })}
    />
  );
  const operation = <OperationSelect of={h} value={draft.incidentId} onChange={(incidentId) => edit({ incidentId })} none={m.console.field_op.none_option} />;
  const leadPicker = <LeadPicker kind="field_hospital" value={draft.lead} onChange={(next) => edit({ lead: next })} except={{ kind: "field_hospital", id: h.id }} showHint={false} />;

  return (
    <ComposerModal
      title={m.poste.fh.edit_title}
      eyebrow={k.eyebrow_field}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={f.save}
      busy={busy}
      blocked={change === null}
      error={error}
      checks={
        replie
          ? [{ key: "open", label: m.poste.fh.check_reopen, ok: draft.statut !== "closed" }]
          : [
              ...(keeps ? [{ key: "name", label: k.check_name, ok: problem !== "required" && problem !== "duplicate" }] : []),
              ...(keeps || draft.statut === "closed"
                ? [{ key: "occ", label: draft.statut === "closed" ? m.poste.fh.check_empty : k.check_occupancy, ok: problem !== "over" && problem !== "number" && problem !== "occupied" }]
                : []),
              ...(keeps
                ? [
                    { key: "position", label: k.check_position, ok: problem !== "position" },
                    { key: "care", label: care.legend, ok: draft.specialties.length > 0, optional: true },
                  ]
                : []),
            ]
      }
      preview={
        <ComposerSummary
          code={h.id}
          title={draft.nom.trim() || k.unnamed_field}
          marks={<FieldStatusPill status={draft.statut} />}
          facts={[
            { label: f.f_kind, value: f.kind[draft.kind] },
            { label: f.f_cap, value: n(cap) },
            { label: f.f_occ, value: n(occ) },
            { label: care.legend, value: n(draft.specialties.length) },
            { label: lead.title.field_hospital, value: draft.lead ? <bdi>{leadText(draft.lead)}</bdi> : "—" },
          ]}
        />
      }
    >
      <ComposerStep index={1} last={replie} title={f.f_status} hint={replie ? f.closed_note : keeps ? f.hint_status : m.evacuation.field_kept} done={draft.statut !== h.statut || !replie}>
        <ChoiceTiles<FieldStatus>
          hideLabel label={f.f_status}
          value={draft.statut}
          onChange={(statut) => edit({ statut })}
          columns="grid-cols-1 sm:grid-cols-3"
          compact
          tiles={FIELD_STATUSES.map((v) => ({ value: v, title: f.status[v], signal: FIELD_SIGNAL[v] }))}
        />
      </ComposerStep>
      {!replie && !keeps && (
        <>
          {serves && <ComposerStep index={2} title={m.console.shelter_op.label} hint={m.console.field_op.hint} optional={k.optional} done={!!draft.incidentId}>{operation}</ComposerStep>}
          <ComposerStep index={serves ? 3 : 2} last title={lead.step.field_hospital} optional={k.optional} done={!!draft.lead}>{leadPicker}</ComposerStep>
        </>
      )}
      {!replie && keeps && (
        <>
          <ComposerStep index={2} title={k.s_identity} hint={k.s_identity_field_hint} done={problem !== "required" && problem !== "duplicate"}>
            <div>
              <label htmlFor={`${uid}-nom`} className={COMPOSE_LABEL}>{f.f_name}</label>
              <input id={`${uid}-nom`} dir="auto" className={COMPOSE_INPUT} value={draft.nom} maxLength={FIELD_LIMITS.name} autoComplete="off" onChange={(e) => edit({ nom: e.target.value })} />
              {problem === "duplicate" && <p className="mt-1 text-xs text-red-700 dark:text-danger-400">{f.duplicate}</p>}
            </div>
            {bothSides && kindTiles}
          </ComposerStep>
          {serves && <ComposerStep index={3} title={m.console.shelter_op.label} hint={m.console.field_op.hint} optional={k.optional} done={!!draft.incidentId}>{operation}</ComposerStep>}
          <ComposerStep index={serves ? 4 : 3} title={k.s_field_beds} done={occ <= cap && cap > 0}>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Stepper label={f.f_cap} value={cap} min={1} max={FIELD_LIMITS.beds} step={10} onChange={(v) => edit({ cap: String(v) })} />
              <Stepper label={f.f_occ} value={occ} max={FIELD_LIMITS.beds} onChange={(v) => edit({ occ: String(v) })} />
            </div>
            {(problem === "over" || problem === "occupied") && <p className="text-xs text-red-700 dark:text-danger-400">{f[problem]}</p>}
          </ComposerStep>
          <ComposerStep index={serves ? 5 : 4} title={k.s_place} hint={k.s_field_place_hint} done>
            <PointPicker
              value={moved}
              fallback={h.ll}
              onPick={(ll) => edit({ lon: String(ll[0]), lat: String(ll[1]) })}
              onClear={() => edit({ lon: String(h.ll[0]), lat: String(h.ll[1]) })}
              title={draft.nom.trim() || undefined}
              note={moved ? undefined : `${m.poste.fh.place_now} ${coordsLabel(h.ll)}`}
            />
          </ComposerStep>
          <ComposerStep index={serves ? 6 : 5} title={m.poste.fh.care_title} hint={care.hint} done={draft.specialties.length > 0}>
            <ChipPicker legend={care.legend} options={CARE_SPECIALTIES.map((v) => ({ value: v, label: care.items[v] }))} value={draft.specialties} onChange={(specialties) => edit({ specialties })} />
            <div>
              <label htmlFor={`${uid}-note`} className={COMPOSE_LABEL}>{f.f_note}</label>
              <textarea id={`${uid}-note`} dir="auto" rows={2} className={`${COMPOSE_INPUT} resize-y`} value={draft.note} maxLength={FIELD_LIMITS.note} onChange={(e) => edit({ note: e.target.value })} />
            </div>
          </ComposerStep>
          <ComposerStep index={serves ? 7 : 6} last title={lead.step.field_hospital} optional={k.optional} done={!!draft.lead}>
            {leadPicker}
          </ComposerStep>
        </>
      )}
    </ComposerModal>
  );
}

/** Une fiche saisie par erreur. Un hôpital qui ferme se replie et garde son historique. */
export function RemoveFieldModal({ record, onClose, onRemoved }: { record: FieldRecordView; onClose: () => void; onRemoved: () => void }) {
  const m = useModules();
  const t = useDict();
  const f = m.capacite.fieldHosp;
  const { n, date } = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const { busy, error, remove } = useFieldGesture(record, () => undefined);
  const h = record.field;
  return (
    <ComposerModal
      size="lg"
      danger
      title={f.remove}
      eyebrow={m.console.compose.eyebrow_field}
      onClose={onClose}
      onSubmit={() => void remove().then((ok) => {
        if (!ok) return;
        showToast(f.removed_toast);
        onRemoved();
      })}
      submitLabel={f.remove_yes}
      submitIcon={UI_ICONS.trash}
      busy={busy}
      error={error}
      checks={[]}
      preview={
        <ComposerSummary
          code={h.id}
          title={h.nom}
          marks={<FieldStatusPill status={h.statut} />}
          facts={[
            { label: f.f_cap, value: n(h.cap) },
            { label: f.f_occ, value: n(h.occ) },
            { label: t.since, value: date(h.deployedAt) },
          ]}
        />
      }
    >
      <ComposerStep index={1} last title={f.remove} done>
        <p className="text-[13px] leading-relaxed text-fg-2">{tpl(f.remove_confirm, { nom: h.nom })}</p>
      </ComposerStep>
    </ComposerModal>
  );
}
