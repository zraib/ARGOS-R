"use client";

import { useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, COMPOSE_LABEL, SideMark, Stepper } from "@/components/console";
import { api } from "@/lib/api";
import { NOTE_MAX, ZONE_MAX, tacticalPosts } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { sideOfUnit } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** Donner une tâche à une unité affectée : où elle agit, ce qu'elle y fait, et sous quel délai (PC tactique). */
export function EmployModal({ incident, unitId, onDone, onClose }: { incident: Incident; unitId: string; onDone?: () => void; onClose: () => void }) {
  const d = useModules().dispositif;
  const c = d.employ;
  const unit = useArgos((s) => s.units.find((u) => u.id === unitId));
  const showToast = useArgos((s) => s.showToast);
  const loadMissions = useArgos((s) => s.loadMissions);
  const sessionMatricule = useArgos((s) => s.sessionUser?.matricule);
  // Le PC tactique qui tient une zone agit d'abord dans la sienne.
  const own = tacticalPosts(incident).find((p) => p.seats.some((s) => s.matricule === sessionMatricule))?.zone ?? "";
  const [zone, setZone] = useState(own);
  const [task, setTask] = useState("");
  const [eta, setEta] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const where = zone.trim();
  const what = task.trim();
  const name = unit?.nom ?? unitId;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await api
      .issueMission({
        incidentId: incident.id,
        label: `${name} — ${where}`,
        to: { role: "resp_unit", entity: unitId },
        payload: { kind: "task", unitId, zone: where, note: what, etaMin: eta },
      })
      .catch(() => null);
    setBusy(false);
    if (!res) return setError(c.failed);
    if (res.error || !res.response.ok) return setError(res.response.status === 403 ? d.failure.denied : c.failed);
    showToast(tpl(c.done, { unit: name }));
    void loadMissions();
    onDone?.();
    onClose();
  };

  return (
    <ComposerModal
      title={c.title}
      eyebrow={tpl(c.eyebrow, { id: incident.id })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit}
      submitIcon={UI_ICONS.send}
      busy={busy}
      error={error}
      checks={[
        { key: "zone", label: c.check_zone, ok: where !== "" },
        { key: "task", label: c.check_task, ok: what !== "" },
      ]}
      preview={
        <ComposerSummary
          code={incident.id}
          title={name}
          marks={unit ? <SideMark side={sideOfUnit(unit)} /> : undefined}
          facts={[
            { label: c.zone, value: where || "—" },
            { label: c.fact_eta, value: tpl(c.minutes, { n: eta }) },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.where} hint={c.where_hint} done={where !== ""}>
        <label className="block">
          <span className={COMPOSE_LABEL}>{c.zone}</span>
          <input dir="auto" className={COMPOSE_INPUT} value={zone} maxLength={ZONE_MAX} placeholder={c.zone_ph} onChange={(e) => setZone(e.target.value)} />
        </label>
      </ComposerStep>
      <ComposerStep index={2} last title={c.what} done={what !== ""}>
        <label className="block">
          <span className={COMPOSE_LABEL}>{c.task}</span>
          <textarea dir="auto" rows={3} className={COMPOSE_INPUT} value={task} maxLength={NOTE_MAX} placeholder={c.task_ph} onChange={(e) => setTask(e.target.value)} />
        </label>
        <Stepper label={c.when} value={eta} onChange={setEta} min={5} max={720} step={5} presets={[15, 30, 60, 120]} />
      </ComposerStep>
    </ComposerModal>
  );
}
