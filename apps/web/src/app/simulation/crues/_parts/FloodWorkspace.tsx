"use client";

// ============================================================================
// IRIS — le simulateur de crue dans l'espace de modélisation (ADR 0103)
//
// Ouvert seul, il se joue librement, et le calcul peut devenir un scénario du
// registre. Ouvert depuis une fiche (`?scenario=SIM-012`), il joue l'hypothèse
// de cette fiche, au point qu'elle pose, et le résultat s'enregistre dessus :
// une fiche et son calcul ne peuvent pas se contredire. Ouvert depuis une
// station suivie de l'Anticipation (`?station=…`), il part de cette station.
// ============================================================================

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { FloodPanel } from "@/components/simulation/FloodPanel";
import { SimWorkspace } from "@/components/simulation/SimWorkspace";
import { paramsOf, playedFor, resultOf } from "@/lib/flood/result";
import type { FloodView } from "@/lib/flood/run";
import { resolvePoint } from "@/lib/geo";
import { tpl } from "@/lib/i18n/format";
import { TYPE_ICONS } from "@/lib/icons";
import type { ScenarioParams, ScenarioPlaceDraft } from "@/lib/scenarios";
import { useArgos, useModules } from "@/lib/store";
import { NewScenarioModal } from "../../scenarios/_parts/NewScenarioModal";

/**
 * D'où part la fiche tirée d'un calcul : l'hypothèse que ce calcul a jouée, et
 * pour lieu son point de départ, avec la province et la ville qu'il désigne.
 * Elle se nomme par sa source et cette ville (« Crue de rivière, Ouled Slama »).
 */
function startOf(run: FloodView, source: string, named: string): { hazard: "flood"; params: ScenarioParams; name: string; place: ScenarioPlaceDraft } {
  const st = useArgos.getState();
  const where = resolvePoint(run.origin, { provinces: st.provinces, cities: st.cities });
  return {
    hazard: "flood",
    params: paramsOf(run.setup),
    name: where.city ? tpl(named, { source, place: where.city }) : source,
    place: { ll: run.origin, ...(where.city ? { label: where.city } : {}), ...(where.province ? { province: where.province } : {}), ...(where.region ? { region: where.region } : {}) },
  };
}

export function FloodWorkspace() {
  const m = useModules();
  const x = m.simu.flood;
  const query = useSearchParams();
  const asked = query.get("scenario");
  const station = asked ? null : query.get("station");
  const permissions = useArgos((s) => s.permissions);
  const loadScenarios = useArgos((s) => s.loadScenarios);
  const scenario = useArgos((s) => (asked ? (s.scenariosRegister?.scenarios.find((k) => k.id === asked && k.hazard === "flood") ?? null) : null));
  const playScenario = useArgos((s) => s.playFloodScenario);
  const selectGauge = useArgos((s) => s.selectFloodGauge);
  const arming = useArgos((s) => s.floodArming);
  const setArming = useArgos((s) => s.setFloodArming);
  /** Le calcul qu'on inscrit au registre : la fenêtre part de lui, même si l'écran a bougé depuis. */
  const [registering, setRegistering] = useState<FloodView | null>(null);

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

  // La station demandée devient le point de départ ; les droits lus, ses débits se proposent.
  useEffect(() => {
    if (station) void selectGauge(station);
  }, [station, selectGauge, permissions]);

  return (
    <>
      <SimWorkspace title={x.title} icon={TYPE_ICONS.flood} note={m.simu.model.computed} armed={arming} onDisarm={() => setArming(false)}>
        <FloodPanel
          onRegister={() => {
            const run = useArgos.getState().floodSim;
            if (run?.done) setRegistering(run);
          }}
        />
      </SimWorkspace>
      {registering && (
        <NewScenarioModal
          start={startOf(registering, m.simu.scen.flood_source[registering.setup.source], x.new_name)}
          onClose={() => setRegistering(null)}
          onCreated={async (id) => {
            const st = useArgos.getState();
            const created = st.scenariosRegister?.scenarios.find((k) => k.id === id);
            if (!created) return;
            // La fenêtre a pu changer l'hypothèse ou le point : ce calcul n'est alors pas celui de la fiche, qui se jouera d'elle-même.
            if (st.floodSim !== registering || !playedFor(registering, created)) {
              st.playFloodScenario(created);
              st.showToast(m.simu.scen.created);
              return;
            }
            const r = await st.recordScenarioResult(id, resultOf(registering));
            st.attachFloodScenario(id);
            if (r.ok) st.markFloodSaved(registering);
            st.showToast(r.ok ? tpl(m.simu.model.saved_new, { id }) : m.simu.scen.created);
          }}
        />
      )}
    </>
  );
}
