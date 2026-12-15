"use client";

import Link from "next/link";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useEffect, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { AI_ENABLED } from "@/lib/ai/config";
import { HREF } from "@/lib/nav";
import type { Incident } from "@/lib/types";
import { typeLabel } from "@/lib/helpers";
import { casualtyEquivalents } from "@/lib/ai/shared";
import { buildBaseline, simulateWhatIf } from "@/lib/ai/whatif/incidentWhatif";
import { DEFAULT_DELTAS, type WhatIfContext, type WhatIfDeltas, type WhatIfImpact, type WhatIfPreset } from "@/lib/ai/whatif/types";
import { changedLevers, haversineKm, parseISO } from "@/components/whatif/parts/shared";
import { BasePanel, casualtiesOf } from "@/components/whatif/parts/BasePanel";
import { DeltaBadge } from "@/components/whatif/parts/DeltaBadge";
import { PickerModal } from "@/components/whatif/parts/PickerModal";
import { ResultPanel } from "@/components/whatif/parts/ResultPanel";
import { ScenarioPanel } from "@/components/whatif/parts/ScenarioPanel";
import { STEP_IDS, STEP_SCROLL, StepNav } from "@/components/whatif/parts/StepNav";
import { getIncidentDate } from "@/lib/derive";
import { unitsOn } from "@/lib/engagements";

/** Un état de l'écran où il n'y a rien à calculer : il dit pourquoi, et où aller. */
function Notice({ icon, title, body, back }: { icon: string; title: string; body: string; back?: string }) {
  return (
    <div className="flex flex-1 items-center justify-center py-10">
      <div className="carte flex max-w-[460px] flex-col items-center gap-3 p-8 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sec/10 text-sec">
          <Icon path={icon} size={22} />
        </span>
        <h2 className="text-base font-semibold text-fg">{title}</h2>
        <p className="text-sm leading-relaxed text-fg-2">{body}</p>
        {back && (
          <Link href={HREF.simulators} className="btn-secondaire mt-1 text-sm max-lg:min-h-11">
            {back}
          </Link>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Scénario « Et si » : partir d'un incident réel, faire varier huit leviers, lire l'effet
// sur son risque. Trois étapes tenues ensemble à l'écran — situation de base,
// scénario, effet mesuré — et un calcul refait à chaque réglage, sur le poste.
// Rien n'est écrit : ni l'incident ni les moyens ne changent.
// ============================================================================
export function WhatIfPageShell() {
  const md = useModules();
  const m = md.simu.whatif;
  const f = useFormat();
  const incidents = useArgos((s) => s.incidents);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const hospitals = useArgos((s) => s.hospitals);
  const units = useArgos((s) => s.units);
  const engagements = useArgos((s) => s.engagements);
  const quakes = useArgos((s) => s.quakes);
  const lang = useArgos((s) => s.lang);
  const domainLoaded = useArgos((s) => s.domainLoaded);

  const [selectedId, setSelectedId] = useState<string>(() => {
    const first = incidents.find((i) => !i.archived);
    return first?.id ?? "";
  });
  const [deltas, setDeltas] = useState<WhatIfDeltas>(DEFAULT_DELTAS);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState("");
  const [qPicker, setQPicker] = useState("");

  // À l'ouverture directe de la page, les incidents arrivent APRÈS le premier
  // rendu : l'incident est choisi dès qu'ils sont là.
  useEffect(() => {
    if (selectedId && incidents.some((i) => i.id === selectedId)) return;
    const first = incidents.find((i) => !i.archived);
    if (first) setSelectedId(first.id);
  }, [incidents, selectedId]);

  const incident: Incident | undefined = useMemo(
    () => incidents.find((i) => i.id === selectedId),
    [incidents, selectedId],
  );

  // Contexte du moteur (WhatIfContext) depuis l'incident sélectionné + store
  const regionImmediate = md.whatif.region_immediate;
  const ctx: WhatIfContext | null = useMemo(() => {
    if (!incident) return null;

    // =============== BILAN HUMAIN (FIDÈLE : parent + TOUS sous-incidents SOMMÉS) ===============
    // Les victimes sont souvent saisies SUR les sous-incidents (ex: Saturation hospitalière)
    // et PAS sur l'incident parent. ON SOMME TOUT pour correspondre à l'UI incidents.
    // Infectés et contaminés pèsent comme des blessés.
    const bilan = casualtiesOf(incident);
    const casualties = casualtyEquivalents(bilan);

    // Affectés = (décès+blessés+disparus)*4 + sous-incidents*15 (fidèle moteur)
    const affected = bilan.total * 4 + (incident.subIncidents?.length ?? 0) * 15;

    let windKmh = 12;
    let rain24Mm = 4;
    // Prédictions météo éventuelles depuis RiskPredictions si dispo
    try {
      const w = (incident as Incident & { _weather?: { current?: { wind?: unknown }; daily?: { precipSum?: unknown }[] } })._weather;
      if (typeof w?.current?.wind === "number") windKmh = w.current.wind;
      if (typeof w?.daily?.[0]?.precipSum === "number") rain24Mm = w.daily[0].precipSum;
    } catch {
      /* noop */
    }

    // Séismes proche 72h — mag effective (max selon haversine <200km)
    const now = Date.now();
    const t72h = now - 72 * 3600 * 1000;
    let bestMag = 0;
    for (const q of quakes || []) {
      if (q.evtype && q.evtype !== "earthquake") continue;
      const qt = parseISO(q.time);
      if (!Number.isFinite(qt) || qt < t72h) continue;
      const km = haversineKm(incident.ll, q.ll);
      if (km > 200) continue;
      const mag = typeof q.mag === "number" ? q.mag : 0;
      const distF = Math.max(0, 1 - km / 150);
      const eff = mag * (0.5 + 0.5 * distF);
      if (eff > bestMag) bestMag = eff;
    }

    // Hopitaux proche <60km — FIDÈLE À HOSPINET : formule 100% IDENTIQUE
    // (occ / lits) * 100 — on prend MAX des hôpitaux dans 60km (pas de pondération rea/distance).
    let hospitalSatPct = 0;
    let nearHop = 0;
    for (const h of hospitals || []) {
      // Un établissement qui n'a rien déclaré n'a pas de saturation connue.
      if (!h.reportedAt) continue;
      const km = haversineKm(incident.ll, h.ll);
      if (km > 60) continue;
      nearHop++;
      const pct = h.lits > 0 ? Math.round(((h.occ ?? 0) / h.lits) * 100) : 0;
      if (pct > hospitalSatPct) hospitalSatPct = pct;
    }

    // Unités au travail, même règle que la mosaïque et la répartition.
    const deployedCount = unitsOn(incident, engagements).length;

    const start = getIncidentDate(incident)?.getTime();
    const durationMin = start === undefined ? 120 : Math.max(0, Math.round((now - start) / 60000));

    // Régions limitrophes (basé sur région + 3 villes d'unités proches)
    const regionsSet = new Set<string>([incident.region || regionImmediate]);
    const sortedUnits = [...(units || [])]
      .map((u) => ({ u, km: haversineKm(incident.ll, u.ll) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 6);
    for (const it of sortedUnits) if (it.u.ville) regionsSet.add(it.u.ville);
    const sortedHop = [...(hospitals || [])]
      .map((h) => ({ h, km: haversineKm(incident.ll, h.ll) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 4);
    for (const it of sortedHop) if (it.h.ville) regionsSet.add(it.h.ville);
    const nearbyRegions = Array.from(regionsSet).slice(0, 4);

    return {
      incidentType: incident.type,
      region: incident.region,
      severity: incident.sev,
      durationMin,
      deployedUnits: deployedCount,
      nearbyHospitals: nearHop,
      hospitalSatPct,
      casualties,
      affected,
      windKmh,
      rain24Mm,
      seismicEffectiveMag: bestMag,
      nearbyRegions,
    };
  }, [incident, hospitals, units, engagements, quakes, regionImmediate]);

  const baseline = useMemo(() => (ctx ? buildBaseline(ctx) : null), [ctx]);
  const impact: WhatIfImpact | null = useMemo(() => {
    if (!ctx || !baseline) return null;
    return simulateWhatIf(ctx, deltas);
  }, [ctx, baseline, deltas]);

  const reset = () => setDeltas(DEFAULT_DELTAS);
  const applyPreset = (p: WhatIfPreset) =>
    setDeltas({ ...DEFAULT_DELTAS, ...p.deltas });

  // Incidents list pour le picker
  const filtered = useMemo(() => {
    const q = qPicker.trim().toLowerCase();
    return (incidents || [])
      .filter((i) => !i.archived)
      .filter((i) => !typeFilter || i.type === typeFilter)
      .filter(
        (i) =>
          !q ||
          `${i.titre} ${i.region} ${i.id} ${typeLabel(i.type, incidentTypes, lang)}`.toLowerCase().includes(q),
      );
  }, [incidents, typeFilter, qPicker, incidentTypes, lang]);

  const presentTypes = useMemo(
    () => [...new Set((incidents || []).filter((i) => !i.archived).map((i) => i.type))],
    [incidents],
  );

  if (!AI_ENABLED) {
    return <Notice icon={UI_ICONS.power} title={m.disabled_title} body={m.disabled_body} back={m.back} />;
  }

  if (!incident || !ctx || !baseline || !impact) {
    // Tant que le domaine n'est pas chargé, « aucun incident » serait un faux constat.
    if (!domainLoaded) {
      return (
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4" aria-busy="true" aria-label={m.loading}>
          <div className="carte h-[54px] animate-pulse motion-reduce:animate-none" />
          <div className="carte h-[196px] animate-pulse motion-reduce:animate-none" />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="carte h-[420px] animate-pulse motion-reduce:animate-none" />
            <div className="carte h-[420px] animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      );
    }
    return <Notice icon={UI_ICONS.sliders} title={m.empty_title} body={m.empty_body} back={m.back} />;
  }

  const changed = changedLevers(deltas);

  return (
    <div className="relative mx-auto flex w-full max-w-[1400px] flex-col gap-4">
      <StepNav
        base={
          <span dir="auto" className="min-w-0 truncate">
            {incident.titre}
          </span>
        }
        scenario={changed === 0 ? m.levers_none : changed === 1 ? m.levers_one : tpl(m.levers_many, { n: f.n(changed) })}
        result={<DeltaBadge delta={impact.deltaScore} suffix={md.whatif.unit_pts} />}
      />

      <section id={STEP_IDS.base} tabIndex={-1} aria-label={m.step_base} className={STEP_SCROLL}>
        <BasePanel incident={incident} ctx={ctx} baseline={baseline} onPick={() => setPickerOpen(true)} />
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section id={STEP_IDS.scenario} tabIndex={-1} aria-label={m.step_scenario} className={STEP_SCROLL}>
          <ScenarioPanel
            deltas={deltas}
            onLever={(key, v) => setDeltas((d) => ({ ...d, [key]: v }))}
            onPreset={applyPreset}
            onReset={reset}
          />
        </section>
        <section id={STEP_IDS.result} tabIndex={-1} aria-label={m.step_result} className={`flex min-w-0 flex-col gap-4 ${STEP_SCROLL}`}>
          <ResultPanel incident={incident} ctx={ctx} impact={impact} changed={changed} />
        </section>
      </div>

      {pickerOpen && (
        <PickerModal
          onClose={() => setPickerOpen(false)}
          onPick={(id) => {
            setSelectedId(id);
            setDeltas(DEFAULT_DELTAS);
            setPickerOpen(false);
          }}
          incidents={filtered}
          incidentTypes={incidentTypes}
          presentTypes={presentTypes}
          typeFilter={typeFilter}
          setTypeFilter={setTypeFilter}
          q={qPicker}
          setQ={setQPicker}
          lang={lang}
          selectedId={selectedId}
        />
      )}
    </div>
  );
}
