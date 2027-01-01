"use client";

// ============================================================================
// IRIS — le simulateur de feu de forêt dans l'espace de modélisation (ADR 0102)
//
// Ouvert seul, il se joue librement, et le calcul peut devenir un scénario du
// registre. Ouvert depuis une fiche (`?scenario=SIM-012`), il joue l'hypothèse
// de cette fiche, au point qu'elle pose, et le résultat s'enregistre dessus :
// une fiche et son calcul ne peuvent pas se contredire.
// ============================================================================

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { FirePanel } from "@/components/simulation/FirePanel";
import { SimWorkspace } from "@/components/simulation/SimWorkspace";
import { paramsOf, playedFor, resultOf } from "@/lib/fire/result";
import type { FireRun } from "@/lib/fire/run";
import { resolvePoint } from "@/lib/geo";
import { tpl } from "@/lib/i18n/format";
import { TYPE_ICONS } from "@/lib/icons";
import type { ScenarioParams, ScenarioPlaceDraft } from "@/lib/scenarios";
import { useArgos, useModules } from "@/lib/store";
import { NewScenarioModal } from "../../scenarios/_parts/NewScenarioModal";

/**
 * D'où part la fiche tirée d'un calcul : l'hypothèse que ce calcul a jouée, et
 * pour lieu son point d'allumage, avec la province et la ville qu'il désigne.
 */
function startOf(run: FireRun, name: string): { hazard: "fire"; params: ScenarioParams; name: string; place: ScenarioPlaceDraft } {
  const st = useArgos.getState();
  const where = resolvePoint(run.origin, { provinces: st.provinces, cities: st.cities });
  return {
    hazard: "fire",
    params: paramsOf(run.setup),
    name,
    place: { ll: run.origin, ...(where.city ? { label: where.city } : {}), ...(where.province ? { province: where.province } : {}), ...(where.region ? { region: where.region } : {}) },
  };
}

export function FireWorkspace() {
  const m = useModules();
  const x = m.simu.fire;
  const asked = useSearchParams().get("scenario");
  const permissions = useArgos((s) => s.permissions);
  const loadScenarios = useArgos((s) => s.loadScenarios);
  const scenario = useArgos((s) => (asked ? (s.scenariosRegister?.scenarios.find((k) => k.id === asked && k.hazard === "fire") ?? null) : null));
  const playScenario = useArgos((s) => s.playFireScenario);
  const arming = useArgos((s) => s.fireArming);
  const setArming = useArgos((s) => s.setFireArming);
  /** Le calcul qu'on inscrit au registre : la fenêtre part de lui, même si l'écran a bougé depuis. */
  const [registering, setRegistering] = useState<FireRun | null>(null);

  useEffect(() => {
    void loadScenarios();
  }, [loadScenarios, permissions]);

  // L'hypothèse et le lieu de la fiche demandée deviennent ceux du simulateur ; s'ils changent sur un autre poste, le calcul repart d'eux.
  const hypothesis = scenario ? JSON.stringify([scenario.params, scenario.place.ll]) : null;
  useEffect(() => {
    if (scenario) playScenario(scenario);
    // `hypothesis` dit tout ce qui compte de la fiche : ses paramètres et son point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario?.id, hypothesis, playScenario]);

  return (
    <>
      <SimWorkspace title={x.title} icon={TYPE_ICONS.wildfire} note={m.simu.model.computed} armed={arming} onDisarm={() => setArming(false)}>
        <FirePanel
          onRegister={() => {
            const run = useArgos.getState().fireSim;
            if (run?.done) setRegistering(run);
          }}
        />
      </SimWorkspace>
      {registering && (
        <NewScenarioModal
          start={startOf(registering, tpl(x.new_name, { fuel: m.simu.scen.fuel_kind[registering.setup.fuel] }))}
          onClose={() => setRegistering(null)}
          onCreated={async (id) => {
            const st = useArgos.getState();
            const created = st.scenariosRegister?.scenarios.find((k) => k.id === id);
            if (!created) return;
            // La fenêtre a pu changer l'hypothèse ou le point : ce calcul n'est alors pas celui de la fiche, qui se jouera d'elle-même.
            if (st.fireSim !== registering || !playedFor(registering, created)) {
              st.playFireScenario(created);
              st.showToast(m.simu.scen.created);
              return;
            }
            const r = await st.recordScenarioResult(id, resultOf(registering));
            st.attachFireScenario(id);
            if (r.ok) st.markFireSaved(registering);
            st.showToast(r.ok ? tpl(m.simu.model.saved_new, { id }) : m.simu.scen.created);
          }}
        />
      )}
    </>
  );
}
