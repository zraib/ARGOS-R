"use client";

// Vues « Ma responsabilité » pour l'UNITÉ : tableau de bord + gestion.
// L'unité est résolue depuis la portée ABAC ; toute écriture passe par
// PATCH /units/:id, route cantonnée côté API (@RequireScope("unit")).

import { useState, type FormEvent, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Panel } from "@/components/ui/Panel";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill, type Tone } from "@/components/ui/Pill";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import {
  DT, FIELD, HINT, IncidentRows, LABEL, LOAD_FILL, LOAD_TEXT, Loading, RespHeader, Section, type LoadLevel,
} from "@/components/responsibility/Shared";
import type { Unit } from "@/lib/types";
import { StatTile } from "@/components/ui/StatTile";

// « Déployée » n'est pas une tension : c'est une information, d'où le bleu.
const DISPO_TONES: Record<Unit["dispo"], Tone> = { ready: "green", deployed: "blue", standby: "gray" };

const LEVEL_TINT: Record<LoadLevel, "green" | "amber" | "danger"> = { ok: "green", tight: "amber", critical: "danger" };

/** Préparation : plus le taux est HAUT, mieux c'est — l'inverse d'une occupation. */
function readinessLevel(pct: number): LoadLevel {
  if (pct >= 85) return "ok";
  if (pct >= 70) return "tight";
  return "critical";
}

/** L'unité dont la session a la charge, ou `null` si pas encore chargée. */
function useMyUnit(uid: string): Unit | null {
  const units = useArgos((s) => s.units);
  return units.find((u) => u.id === uid) ?? null;
}

/**
 * Tableau de bord de l'unité. `children` s'insère entre l'identité et les
 * chiffres : la page y place ce qui attend un geste (ordres, compte rendu).
 */
export function UnitDashboard({ uid, children }: { uid: string; children?: ReactNode }) {
  const m = useModules();
  const unit = useMyUnit(uid);
  const incidents = useArgos((s) => s.incidents);
  if (!unit) return <Loading>{children}</Loading>;

  const myIncidents = incidents.filter((i) => !i.archived && i.responders?.units?.includes(uid));
  const level = readinessLevel(unit.readiness);

  return (
    <section className="flex animate-fade-in flex-col gap-4">
      <RespHeader
        icon={NAV_ICONS.units}
        title={unit.nom}
        subtitle={`${unit.ville} · ${unit.cmdt}`}
        badge={<Pill tone={DISPO_TONES[unit.dispo]} label={m.resp.unit_dispo[unit.dispo]} />}
        sitrep={{ kind: "unit", entityId: uid }}
      />

      {children}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.resp.u_effectif} value={unit.eff} icon={KPI_ICONS.personnel} tint="gray" />
        <StatTile label={m.resp.u_readiness} value={`${unit.readiness} %`} icon={UI_ICONS.activity} tint={LEVEL_TINT[level]} />
        <StatTile label={m.resp.u_posture} value={<span className="text-lg">{m.resp.unit_dispo[unit.dispo]}</span>} icon={UI_ICONS.shield} tint="gray" />
        <StatTile label={m.resp.u_missions} value={myIncidents.length} icon={KPI_ICONS.incidents} tint={myIncidents.length > 0 ? "blue" : "gray"} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title={m.resp.u_posture_block}>
          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
              <span className="font-medium text-fg">{m.resp.u_readiness}</span>
              <span className={`font-semibold tabular-nums ${LOAD_TEXT[level]}`}>{unit.readiness} %</span>
            </div>
            <ProgressBar value={unit.readiness} fill={LOAD_FILL[level]} height="h-2.5" />
          </div>
          <dl className="grid grid-cols-2 gap-3 border-t border-line pt-3">
            <div className="min-w-0">
              <dt className={DT}>{m.resp.u_cmdt}</dt>
              <dd className="mt-0.5 break-words text-[13px] font-medium text-fg">{unit.cmdt || "—"}</dd>
            </div>
            <div className="min-w-0">
              <dt className={DT}>{m.resp.u_effectif}</dt>
              <dd className="mt-0.5 text-[13px] font-medium tabular-nums text-fg">{unit.eff}</dd>
            </div>
          </dl>
        </Section>

        <Section title={m.resp.u_engaged} count={myIncidents.length}>
          {myIncidents.length === 0 ? <EmptyState label={m.resp.no_incident} /> : <IncidentRows items={myIncidents} />}
        </Section>
      </div>
    </section>
  );
}

export function UnitManagement({ uid }: { uid: string }) {
  const m = useModules();
  const unit = useMyUnit(uid);
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const [form, setForm] = useState(() => ({
    cmdt: unit?.cmdt ?? "", eff: unit?.eff ?? 0,
    dispo: (unit?.dispo ?? "ready") as Unit["dispo"], readiness: unit?.readiness ?? 0,
  }));
  const [busy, setBusy] = useState(false);
  if (!unit) return <Loading />;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.updateUnit(uid, form);
      if (res.error) { showToast(m.resp.err_denied); return; }
      showToast(m.resp.saved);
      void loadDomain();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex animate-fade-in flex-col gap-4">
      <RespHeader back icon={NAV_ICONS.units} title={m.resp.manage_unit} subtitle={`${unit.nom} — ${unit.ville}`} />

      <Panel title={m.resp.u_posture_block} subtitle={m.sante.rs_figures} actions={<Pill tone={DISPO_TONES[form.dispo]} label={m.resp.unit_dispo[form.dispo]} />}>
        <form className="flex flex-col gap-4" onSubmit={(e) => void save(e)} noValidate>
          <p className={`${HINT} mt-0`}>{m.sante.rs_figures_hint}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="block">
              <span className={LABEL}>{m.resp.u_cmdt}</span>
              <input className={FIELD} value={form.cmdt} onChange={(e) => setForm((f) => ({ ...f, cmdt: e.target.value }))} />
            </label>
            <label className="block">
              <span className={LABEL}>{m.resp.u_effectif}</span>
              <input className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" value={form.eff} onChange={(e) => setForm((f) => ({ ...f, eff: Math.max(0, parseInt(e.target.value, 10) || 0) }))} />
            </label>
            <label className="block">
              <span className={LABEL}>{m.resp.u_posture}</span>
              <select className={FIELD} value={form.dispo} onChange={(e) => setForm((f) => ({ ...f, dispo: e.target.value as Unit["dispo"] }))}>
                {(["ready", "deployed", "standby"] as const).map((d) => (
                  <option key={d} value={d}>{m.resp.unit_dispo[d]}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={LABEL}>{m.resp.u_readiness} (%)</span>
              <input className={`${FIELD} tabular-nums`} type="number" min={0} max={100} inputMode="numeric" value={form.readiness} onChange={(e) => setForm((f) => ({ ...f, readiness: Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0)) }))} />
            </label>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn-primaire text-sm max-sm:w-full" disabled={busy}>
              {busy ? m.resp.saving : m.resp.save}
            </button>
          </div>
        </form>
      </Panel>
    </section>
  );
}
