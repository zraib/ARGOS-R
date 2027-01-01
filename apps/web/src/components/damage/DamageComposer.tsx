"use client";

// ============================================================================
// IRIS — ouvrir une fiche du relevé, ou corriger ce qu'elle est
//
// Une fiche dit pour quelle opération, quoi, où, et ce qu'on a constaté. Le
// point est demandé : c'est lui qui la met sur la carte, sert à tracer un
// périmètre et à choisir l'abri le plus proche. L'évaluateur et l'heure sont
// ceux du serveur. Corriger ne touche pas au constat : c'est réévaluer qui le
// change.
// ============================================================================

import { useId, useMemo, useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, PointPicker, SelectField, TextField, coordsLabel } from "@/components/console";
import { useFollowed } from "@/components/operations/useFollowed";
import { DAMAGE_KINDS, DAMAGE_LIMITS, type DamageAssessment, type DamageKind } from "@/lib/damage";
import { isActiveIncident } from "@/lib/derive";
import { distKmExact, resolvePoint } from "@/lib/geo";
import { DAMAGE_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { EMPTY_EVALUATION, EvaluationFields, EvaluationNote, draftReady, evaluationBody, useEvaluationFacts, type EvaluationDraft } from "./EvaluationFields";
import { useDamageWords } from "./words";

/** Valeurs distinctes, dans l'ordre alphabétique de la langue. */
const distinct = (values: string[]): string[] => [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** L'opération proposée : celle d'où l'on vient, celle qu'on suit, la plus proche du point, ou la seule en cours. */
function useProposedOperation(given: string | undefined, ll: [number, number] | undefined): string {
  const followed = useFollowed();
  const incidents = useArgos((s) => s.incidents);
  return useMemo(() => {
    const open = incidents.filter(isActiveIncident);
    const known = (id?: string) => (id && open.some((i) => i.id === id) ? id : undefined);
    const near = ll && [...open].sort((a, b) => distKmExact(ll, a.ll) - distKmExact(ll, b.ll))[0]?.id;
    return known(given) ?? known(followed?.id) ?? near ?? (open.length === 1 ? open[0].id : "");
  }, [given, followed, incidents, ll]);
}

export function DamageComposer({ record, incidentId, ll, onClose }: { /** La fiche corrigée ; absente, on en ouvre une. */ record?: DamageAssessment; incidentId?: string; ll?: [number, number]; onClose: () => void }) {
  const m = useModules();
  const w = useDamageWords();
  const { c } = w;
  const k = m.console.compose;
  const id = useId();
  const facts = useEvaluationFacts();
  const known = useArgos((s) => s.damageBoard?.assessments);
  const incidents = useArgos((s) => s.incidents);
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const send = useArgos((s) => s.recordDamage);
  const relocate = useArgos((s) => s.relocateDamage);
  const showToast = useArgos((s) => s.showToast);

  const proposed = useProposedOperation(record?.incidentId ?? incidentId, ll);
  const [operation, setOperation] = useState<string | null>(record?.incidentId ?? null);
  const [kind, setKind] = useState<DamageKind>(record?.kind ?? "housing");
  const [building, setBuilding] = useState(record?.building ?? "");
  const [zone, setZone] = useState(() => record?.zone ?? (ll ? (resolvePoint(ll, { provinces, cities }).city ?? "") : ""));
  const [at, setAt] = useState<[number, number] | null>(record?.ll ? [record.ll[0], record.ll[1]] : (ll ?? null));
  const [draft, setDraft] = useState<EvaluationDraft>(EMPTY_EVALUATION);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = operation ?? proposed;
  const incident = incidents.find((i) => i.id === chosen);
  // L'opération d'une fiche reste proposée, même close depuis.
  const choices = incidents.filter((i) => isActiveIncident(i) || i.id === record?.incidentId);
  const buildings = useMemo(() => distinct((known ?? []).filter((d) => d.kind === kind).map((d) => d.building)), [known, kind]);
  const zones = useMemo(() => distinct((known ?? []).map((d) => d.zone)), [known]);
  const site = { incidentId: chosen, kind, building: building.trim(), zone: zone.trim() };
  const named = !!(site.building && site.zone);
  const changed = !record || site.incidentId !== (record.incidentId ?? "") || kind !== record.kind || site.building !== record.building || site.zone !== record.zone || at?.[0] !== record.ll?.[0] || at?.[1] !== record.ll?.[1];

  const submit = async () => {
    if (!at || !named || !chosen || busy || (!record && !draftReady(draft))) return;
    setBusy(true);
    setError(null);
    const r = record ? await relocate(record.id, { ...site, ll: at }) : draftReady(draft) ? await send({ ...site, ll: at, ...evaluationBody(kind, draft) }) : null;
    setBusy(false);
    if (!r) return;
    if (!r.ok) return setError(w.failure(r));
    showToast(record ? c.corrected : c.recorded);
    onClose();
  };

  return (
    <ComposerModal
      title={record ? `${c.correct} : ${record.building}` : c.new_assessment}
      eyebrow={m.fenetres.eb.damage}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={record ? c.submit_correct : c.submit_new}
      busy={busy}
      error={error ?? (choices.length === 0 ? c.open_operation : null)}
      checks={[
        { key: "operation", label: c.operation, ok: !!chosen },
        { key: "place", label: m.fenetres.ck.building, ok: named },
        { key: "point", label: c.point, ok: !!at },
        record ? { key: "change", label: c.check_change, ok: changed } : { key: "grade", label: m.fenetres.ck.evaluated, ok: draftReady(draft) },
      ]}
      preview={
        <ComposerSummary
          code={record?.id}
          title={site.building || c.building_label}
          facts={[
            { label: c.operation, value: <bdi>{incident ? `${incident.id} · ${incident.titre}` : chosen || "—"}</bdi> },
            { label: c.kind_label, value: c.kinds[kind] },
            { label: c.zone_label, value: <bdi>{site.zone || "—"}</bdi> },
            { label: c.point, value: at ? <bdi dir="ltr" className="font-mono">{coordsLabel(at)}</bdi> : "—" },
            ...(record ? [] : facts(kind, draft)),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.step_what} hint={record ? c.correct_hint : undefined} done={!!chosen}>
        <SelectField label={c.operation} value={chosen} onChange={setOperation} choose="—" options={choices.map((i) => ({ value: i.id, label: `${i.id} · ${i.titre}` }))} />
        <ChoiceTiles<DamageKind>
          label={c.kind_label}
          columns="grid-cols-1 sm:grid-cols-2"
          tiles={DAMAGE_KINDS.map((v) => ({ value: v, icon: DAMAGE_ICONS[v], title: c.kinds[v], sub: c.kinds_sub[v] }))}
          value={kind}
          onChange={setKind}
        />
      </ComposerStep>
      <ComposerStep index={2} title={c.step_where} hint={c.step_where_hint} done={named && !!at} last={!!record}>
        <TextField label={c.building_label} list={`${id}-noms`} value={building} maxLength={DAMAGE_LIMITS.building} placeholder={c.building_ph} onChange={setBuilding} />
        <datalist id={`${id}-noms`}>{buildings.map((b) => <option key={b} value={b} />)}</datalist>
        <PointPicker
          value={at}
          fallback={null}
          title={site.building || undefined}
          context={incident ? { ll: [incident.ll[0], incident.ll[1]], label: `${incident.id} · ${incident.titre}` } : null}
          onPick={(p, place) => {
            setAt(p);
            if (!site.zone) setZone(place.city ?? "");
          }}
          onClear={() => setAt(null)}
        />
        <TextField label={c.zone_label} list={`${id}-lieux`} value={zone} maxLength={DAMAGE_LIMITS.zone} placeholder={c.zone_ph} onChange={setZone} />
        <datalist id={`${id}-lieux`}>{zones.map((z) => <option key={z} value={z} />)}</datalist>
      </ComposerStep>
      {!record && (
        <>
          <ComposerStep index={3} title={m.fenetres.step.evaluation} done={draftReady(draft)}>
            <EvaluationFields kind={kind} value={draft} onChange={setDraft} />
          </ComposerStep>
          <ComposerStep index={4} last title={m.fenetres.step.observation} optional={k.optional} done={!!draft.note.trim()}>
            <EvaluationNote value={draft} onChange={setDraft} />
          </ComposerStep>
        </>
      )}
    </ComposerModal>
  );
}
