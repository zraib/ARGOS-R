"use client";

import { useEffect, useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, COMPOSE_LABEL, SideMark, Stepper } from "@/components/console";
import { TracingSymbol } from "@/components/tracings/TracingSymbol";
import { api } from "@/lib/api";
import { NOTE_MAX, ZONE_MAX, tacticalPosts } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { sideOfUnit } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import { standingOf } from "@/lib/tracings";
import type { Incident } from "@/lib/types";

/** Donner une tâche à une unité affectée : où elle agit, ce qu'elle y fait, et sous quel délai (PC tactique). */
export function EmployModal({ incident, unitId, onDone, onClose }: { incident: Incident; unitId: string; onDone?: () => void; onClose: () => void }) {
  const m = useModules();
  const d = m.dispositif;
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
  // Le périmètre ou le barrage déjà tracé se prend d'un geste : l'ordre et la carte disent le même nom.
  const board = useArgos((s) => s.tracingsBoard);
  const loadTracings = useArgos((s) => s.loadTracings);
  useEffect(() => {
    void loadTracings();
  }, [loadTracings]);
  const drawn = standingOf(board, incident.id);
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
        {drawn.length > 0 && (
          <div role="group" aria-label={m.traces.employ}>
            <p className="mb-1.5 text-xs text-fg-3">{m.traces.employ}</p>
            <div className="flex flex-wrap gap-2">
              {drawn.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={where === t.name}
                  onClick={() => setZone(t.name.slice(0, ZONE_MAX))}
                  className={`flex min-h-[36px] items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors max-lg:min-h-[44px] ${where === t.name ? "border-sec bg-sec/10 text-sec" : "border-line text-fg-2 hover:border-line-strong hover:text-fg"}`}
                >
                  <TracingSymbol kind={t.kind} rule={t.rule} state={t.state} size={16} />
                  <bdi>{t.name}</bdi>
                </button>
              ))}
            </div>
          </div>
        )}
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
