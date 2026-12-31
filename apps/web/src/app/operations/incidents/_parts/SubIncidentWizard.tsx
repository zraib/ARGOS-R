"use client";

import { useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { UI_ICONS } from "@/lib/icons";
import { SEVERITIES, sevBadge, subTypeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Incident, Severity, SubIncident } from "@/lib/types";
import { coordsText, correctedResponders, rankByDistance } from "@/lib/incidents/wizard";
import { sideOfHospital } from "@/lib/sides";
import { useAssigner } from "@/lib/useAssigner";
import { useUnitPosts } from "@/lib/useUnitPosts";
import { apiAttempt, failureMessage } from "@/components/incidents/apiResult";
import { ResponderRow } from "@/components/incidents/wizard/ResponderRow";
import { UnitRow } from "@/components/incidents/wizard/UnitRow";
import { COMPOSE_LABEL, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, SideMark, Stepper, TextField } from "@/components/console";

/**
 * L'ajout ou la correction d'un sous-incident, sur le modèle de la déclaration.
 * Rendu au niveau de la page, en frère de la fiche de l'incident, jamais dedans.
 */
export function SubIncidentWizard({ incident, sub, onClose }: { incident: Incident; sub?: SubIncident; onClose: () => void }) {
  const t = useDict();
  const m = useModules();
  const op = m.operations;
  const f = m.fenetres;
  const { n } = useFormat();
  const lang = useArgos((s) => s.lang);
  const subCatalog = useArgos((s) => s.subCatalog);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);

  // Sous-types suggérés pour le type d'incident parent, « Autre » toujours en fin.
  const suggested = subCatalog.byParent[incident.type] ?? [];
  const options = useMemo(() => {
    const ids = [...new Set([...suggested, "other", ...(sub ? [sub.type] : [])])];
    return ids
      .map((id) => ({ value: id, label: subTypeLabel(id, subCatalog.types, lang) }))
      .filter((o) => o.label);
  }, [suggested, sub, subCatalog.types, lang]);

  // Chaque côté affecte ses unités : le COIA et le PC FAR les militaires, le PC opérationnel les civiles.
  const { sides, assigns } = useAssigner();
  const postOf = useUnitPosts(incident.id);
  const [type, setType] = useState(sub?.type ?? "");
  const [sev, setSev] = useState<Severity>(sub?.sev ?? "medium");
  const [note, setNote] = useState(sub?.note ?? "");
  // Sans lieu propre, celui de l'incident parent (modifiable).
  const at = sub?.ll ?? incident.ll;
  const [lat, setLat] = useState(at[1].toFixed(4));
  const [lng, setLng] = useState(at[0].toFixed(4));
  const [dead, setDead] = useState(sub?.casualties?.dead ?? 0);
  const [injured, setInjured] = useState(sub?.casualties?.injured ?? 0);
  const [missing, setMissing] = useState(sub?.casualties?.missing ?? 0);
  const [selUnits, setSelUnits] = useState<string[]>(sub?.responders?.units ?? []);
  const [selHosps, setSelHosps] = useState<string[]>(sub?.responders?.hospitals ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (setter: (fn: (a: string[]) => string[]) => void, id: string) =>
    setter((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  const latN = parseFloat(lat), lngN = parseFloat(lng);
  const located = Number.isFinite(latN) && Number.isFinite(lngN);
  const hurt = dead + injured + missing;

  const submit = async () => {
    if (!type || busy) return;
    setBusy(true);
    setError(null);
    try {
      const hasResp = selUnits.length > 0 || selHosps.length > 0;
      const said = { type, sev, ll: located ? ([lngN, latN] as [number, number]) : undefined };
      const chosen = { units: selUnits, hospitals: selHosps };
      const live = sub && useArgos.getState().incidents.find((i) => i.id === incident.id)?.subIncidents?.find((s) => s.id === sub.id);
      const corrected = () => {
        const { units: u, hospitals: h } = correctedResponders(sub?.responders, chosen, (live ?? sub)?.responders);
        return { units: u, hospitals: h };
      };
      const { outcome, said: why } = await apiAttempt(
        sub
          ? // Corriger remplace : un bilan ramené à zéro ou une précision effacée partent aussi.
            api.updateSubIncident(incident.id, sub.id, {
              ...said,
              note: note.trim(),
              casualties: hurt > 0 || sub.casualties ? { ...sub.casualties, dead, injured, missing } : undefined,
              responders: hasResp || sub.responders ? corrected() : undefined,
            })
          : api.addSubIncident(incident.id, {
              ...said,
              note: note.trim() || undefined,
              casualties: hurt > 0 ? { dead, injured, missing } : undefined,
              responders: hasResp ? chosen : undefined,
            }),
      );
      if (outcome !== "ok") {
        // Refus ou panne : la fenêtre reste ouverte avec la saisie intacte. Rien n'a été rattaché.
        setError(`${failureMessage(op.failure, outcome, title, why)} ${op.failure.kept}`);
        return;
      }
      await loadDomain();
      showToast(sub ? op.detail.edited : t.si_added);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const title = sub ? op.detail.edit : t.si_add;
  // On montre celles qu'on peut affecter, et celles qui y sont déjà.
  const nearUnits = rankByDistance(units.filter((u) => assigns(u) || selUnits.includes(u.id)), located ? [lngN, latN] : null);
  const free = nearUnits.find((u) => assigns(u) && postOf(u).free)?.id;
  const nearHosps = rankByDistance(hospitals, located ? [lngN, latN] : null);
  const list = "flex max-h-[30dvh] flex-col gap-2 overflow-y-auto p-0.5 pe-1";
  const picked = (count: number) => (count > 0 ? <span className="ms-1 tabular-nums text-sec">({n(count)})</span> : null);

  return (
    <ComposerModal
      title={title}
      eyebrow={tpl(f.eb.sub, { id: incident.id })}
      size="2xl"
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={sub ? t.save : t.si_add}
      submitIcon={sub ? UI_ICONS.check : UI_ICONS.plus}
      busy={busy}
      error={error}
      checks={[
        { key: "type", label: f.ck.sub_type, ok: type !== "" },
        { key: "place", label: f.ck.coords, ok: located },
        { key: "toll", label: f.ck.toll, ok: hurt > 0, optional: true },
        { key: "means", label: f.ck.means, ok: selUnits.length + selHosps.length > 0, optional: true },
      ]}
      preview={
        <ComposerSummary
          code={sub?.id}
          title={options.find((o) => o.value === type)?.label ?? t.si_choose}
          marks={<Badge {...sevBadge(sev, t)} />}
          facts={[
            { label: f.parent, value: <span dir="auto">{incident.titre}</span> },
            { label: t.f_coords, value: <bdi dir="ltr" className="font-mono">{coordsText(located ? [lngN, latN] : null)}</bdi> },
            ...(hurt > 0 ? [{ label: t.wz_casualties, value: n(hurt), signal: "crit" as const }] : []),
            ...(selUnits.length > 0 ? [{ label: t.lg_units, value: n(selUnits.length) }] : []),
            ...(selHosps.length > 0 ? [{ label: t.lg_hosp, value: n(selHosps.length) }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={t.si_type} done={type !== ""}>
        <ChoiceTiles compact hideLabel columns="grid-cols-2 sm:grid-cols-3" label={t.si_type} tiles={options.map((o) => ({ value: o.value, title: o.label }))} value={type} onChange={setType} />
        <ChoiceTiles<Severity> compact columns="grid-cols-3" label={t.col_sev} tiles={SEVERITIES.map((v) => ({ value: v, title: sevBadge(v, t).label }))} value={sev} onChange={setSev} />
        <TextField label={t.si_note} value={note} onChange={setNote} />
      </ComposerStep>
      <ComposerStep index={2} title={t.wz2} hint={t.si_loc_hint} done={located}>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <TextField code inputMode="decimal" label={t.wz_lat} value={lat} onChange={setLat} />
          <TextField code inputMode="decimal" label={t.wz_lng} value={lng} onChange={setLng} />
        </div>
      </ComposerStep>
      <ComposerStep index={3} title={t.wz_casualties} optional={m.console.compose.optional} done={hurt > 0}>
        <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-3">
          <Stepper label={t.wz_dead} value={dead} onChange={setDead} />
          <Stepper label={t.wz_injured} value={injured} onChange={setInjured} />
          <Stepper label={t.wz_missing} value={missing} onChange={setMissing} />
        </div>
      </ComposerStep>
      <ComposerStep index={4} last title={f.step.means} hint={sides.length < 2 ? op.wizard.units_by_command_sub : undefined} optional={m.console.compose.optional} done={selUnits.length + selHosps.length > 0}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {nearUnits.length > 0 && (
            <fieldset className="min-w-0">
              <legend className={COMPOSE_LABEL}>{t.wz_units_near}{picked(selUnits.length)}</legend>
              <div className={list}>
                {nearUnits.map((u) => (
                  <UnitRow key={u.id} unit={u} post={postOf(u)} disabled={!assigns(u)} selected={selUnits.includes(u.id)} suggested={located && u.id === free} marked={sides.length > 1} onToggle={(id) => toggle(setSelUnits, id)} />
                ))}
              </div>
              <p className="mt-2 text-xs text-fg-3">{op.wizard.units_ordered}</p>
            </fieldset>
          )}
          <fieldset className="min-w-0">
            <legend className={COMPOSE_LABEL}>{t.wz_hospitals_near}{picked(selHosps.length)}</legend>
            <div className={list}>
              {nearHosps.map((h, i) => (
                <ResponderRow key={h.id} item={h} selected={selHosps.includes(h.id)} suggested={located && i === 0} marks={<SideMark side={sideOfHospital(h)} size="xs" />} onToggle={(id) => toggle(setSelHosps, id)} />
              ))}
            </div>
          </fieldset>
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
