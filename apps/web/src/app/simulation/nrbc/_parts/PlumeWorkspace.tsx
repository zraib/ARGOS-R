"use client";

// ============================================================================
// IRIS — le panache chimique dans l'espace de modélisation (ADR 0105)
//
// Ouvert seul, il trace une hypothèse : un point, une substance, une ampleur,
// un vent qu'on donne, et l'hypothèse peut devenir un scénario du registre.
// Ouvert depuis une fiche (`?scenario=SIM-002`), il joue l'hypothèse de cette
// fiche, au point qu'elle pose, et le résultat s'enregistre dessus : une fiche
// et son calcul ne peuvent pas se contredire. Ouvert alors que la carte porte
// le panache d'un incident en cours, il s'ouvre sur ses réglages. Ouvert depuis
// la fiche d'une substance (`?substance=chlorine`, ADR 0109), il pose cette
// substance sur une hypothèse libre et attend le point du rejet.
// ============================================================================

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PlumePanel, type PlumeMode } from "@/components/simulation/PlumePanel";
import { SimWorkspace } from "@/components/simulation/SimWorkspace";
import { api } from "@/lib/api";
import { resolvePoint } from "@/lib/geo";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { leadOf, paramsOf, playedFor, resultOf, type LeakRun, type PlumeModel } from "@/lib/nrbc/leak";
import type { ScenarioParams, ScenarioPlaceDraft } from "@/lib/scenarios";
import { stationPlaces } from "@/lib/sim/places";
import { useArgos, useDict, useModules } from "@/lib/store";
import { NewScenarioModal } from "../../scenarios/_parts/NewScenarioModal";

/** Ce qu'on inscrit au registre : le calcul, et le référentiel sous lequel on le lit. */
interface Kept {
  run: LeakRun;
  model: PlumeModel;
}

/**
 * D'où part la fiche tirée d'une hypothèse jouée : ce qu'elle a joué, et pour
 * lieu le point du rejet, avec la province et la ville qu'il désigne.
 */
function startOf(run: LeakRun, words: { named: string; bare: string; nowhere: string }): { hazard: "plume"; params: ScenarioParams; name: string; place: ScenarioPlaceDraft } {
  const st = useArgos.getState();
  const where = resolvePoint(run.point, { provinces: st.provinces, cities: st.cities });
  const near = where.city ?? where.province ?? words.nowhere;
  const substance = st.nrbcSubstances.find((s) => s.id === run.setup.substanceId)?.labels[st.lang] ?? run.setup.substanceName;
  return {
    hazard: "plume",
    params: paramsOf(run.setup),
    name: substance ? tpl(words.named, { substance, place: near }) : tpl(words.bare, { place: near }),
    place: { ll: run.point, ...(where.city ? { label: where.city } : {}), ...(where.province ? { province: where.province } : {}), ...(where.region ? { region: where.region } : {}) },
  };
}

export function PlumeWorkspace() {
  const t = useDict();
  const m = useModules();
  const x = m.simu.plume;
  const query = useSearchParams();
  const asked = query.get("scenario");
  /** La substance d'où l'on vient ; une fiche du registre demandée passe avant. */
  const from = asked ? null : query.get("substance");
  const permissions = useArgos((s) => s.permissions);
  const loadScenarios = useArgos((s) => s.loadScenarios);
  const scenario = useArgos((s) => (asked ? (s.scenariosRegister?.scenarios.find((k) => k.id === asked && k.hazard === "plume") ?? null) : null));
  const playScenario = useArgos((s) => s.playLeakScenario);
  const showLeak = useArgos((s) => s.showLeak);
  const hideLeak = useArgos((s) => s.hideLeak);
  const picking = useArgos((s) => s.simPicking === "leak");
  const setPicking = useArgos((s) => s.setSimPicking);
  // La carte porte déjà le panache d'un incident : on vient pour ses réglages. Une fiche demandée passe avant.
  const [mode, setMode] = useState<PlumeMode>(() => (!asked && useArgos.getState().plumeIncidentId !== null ? "incident" : "leak"));
  /** L'hypothèse qu'on inscrit au registre : la fenêtre part d'elle, même si l'écran a bougé depuis. */
  const [registering, setRegistering] = useState<Kept | null>(null);

  useEffect(() => {
    void loadScenarios();
  }, [loadScenarios, permissions]);

  // Ce que la carte trace suit ce qu'on regarde : l'hypothèse ne se montre que sur cet écran, et le quitte avec lui.
  useEffect(() => {
    if (mode === "leak") showLeak();
    else hideLeak();
  }, [mode, showLeak, hideLeak]);
  useEffect(() => () => hideLeak(), [hideLeak]);

  // L'hypothèse et le lieu de la fiche demandée deviennent ceux du simulateur ; s'ils changent sur un autre poste, le calcul repart d'eux.
  const hypothesis = scenario ? JSON.stringify([scenario.params, scenario.place.ll]) : null;
  useEffect(() => {
    if (!scenario) return;
    setMode("leak");
    playScenario(scenario);
    // `hypothesis` dit tout ce qui compte de la fiche : ses paramètres et son point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario?.id, hypothesis, playScenario]);

  // Venu de la fiche d'une substance : l'hypothèse part d'elle, puis l'adresse redevient celle de l'écran —
  // la recharger ne doit pas reposer la substance par-dessus ce qu'on a réglé depuis.
  useEffect(() => {
    if (!from) return;
    let alive = true;
    void (async () => {
      await useArgos.getState().ensureNrbcSubstances();
      const known = useArgos.getState().nrbcSubstances.find((k) => k.id === from) ?? (await api.getSubstance(from)).data ?? null;
      if (!alive) return;
      const st = useArgos.getState();
      setMode("leak");
      if (known) {
        const name = known.labels[st.lang] || known.labels.fr;
        st.leakFromSubstance(known.id, name);
        if (!st.leakPoint) st.showToast(tpl(x.from_sheet, { name }));
      } else st.showToast(x.substance_gone);
      window.history.replaceState(null, "", window.location.pathname);
    })();
    return () => {
      alive = false;
    };
  }, [from, x]);

  return (
    <>
      <SimWorkspace title={t.nrbc_panel} icon={UI_ICONS.nrbc} note={m.simu.model.computed} armed={picking} onDisarm={() => setPicking(null)}>
        <PlumePanel
          mode={mode}
          onMode={setMode}
          onRegister={() => {
            const st = useArgos.getState();
            if (st.leakRun) setRegistering({ run: st.leakRun, model: leadOf(st.leakRun.view, st.leakLead) });
          }}
        />
      </SimWorkspace>
      {registering && (
        <NewScenarioModal
          start={startOf(registering.run, { named: x.new_name, bare: x.new_name_bare, nowhere: x.new_nowhere })}
          onClose={() => setRegistering(null)}
          onCreated={async (id) => {
            const st = useArgos.getState();
            const created = st.scenariosRegister?.scenarios.find((k) => k.id === id);
            if (!created) return;
            // La fenêtre a pu changer l'hypothèse ou le point : ce calcul n'est alors pas celui de la fiche, qui se jouera d'elle-même.
            if (st.leakRun !== registering.run || !playedFor(registering.run, created)) {
              st.playLeakScenario(created);
              st.showToast(m.simu.scen.created);
              return;
            }
            const r = await st.recordScenarioResult(id, resultOf(registering.run, registering.model, stationPlaces(st)));
            st.attachLeakScenario(id);
            if (r.ok) st.markLeakSaved(registering.run, registering.model);
            st.showToast(r.ok ? tpl(m.simu.model.saved_new, { id }) : m.simu.scen.created);
          }}
        />
      )}
    </>
  );
}
