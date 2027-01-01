"use client";

// ============================================================================
// IRIS — le simulateur de tsunami dans l'espace de modélisation (ADR 0101)
//
// Ouvert seul, il se joue librement, et le calcul peut devenir un scénario du
// registre. Ouvert depuis une fiche (`?scenario=SIM-012`), il joue l'hypothèse
// de cette fiche, et le résultat s'enregistre dessus : une fiche et son
// calcul ne peuvent pas se contredire.
// ============================================================================

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SimWorkspace } from "@/components/simulation/SimWorkspace";
import { TsunamiPanel } from "@/components/simulation/TsunamiPanel";
import { tpl } from "@/lib/i18n/format";
import { TYPE_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { resolvePoint } from "@/lib/geo";
import type { ScenarioParams, ScenarioPlaceDraft } from "@/lib/scenarios";
import { paramsOf, resultOf, setupOf, summarise } from "@/lib/tsunami/result";
import { NewScenarioModal } from "../../scenarios/_parts/NewScenarioModal";

/**
 * D'où part la fiche tirée d'un calcul : l'hypothèse qu'on vient de jouer, et
 * pour lieu la ville que la vague frappe le plus fort. C'est une proposition ;
 * la fenêtre laisse poser un autre point de la côte.
 */
function startOf(name: string): { hazard: "tsunami"; params: ScenarioParams; name: string; place?: ScenarioPlaceDraft } {
  const st = useArgos.getState();
  const worst = st.tsunamiSim ? summarise(st.tsunamiSim).highest : null;
  const where = worst ? resolvePoint(worst.ll, { provinces: st.provinces, cities: st.cities }) : null;
  return {
    hazard: "tsunami",
    // L'hypothèse que le calcul a jouée, pas celle que l'écran montre si elle a bougé depuis.
    params: st.tsunamiPlayed ? paramsOf(st.tsunamiPlayed.setup, st.tsunamiPlayed.epicentre) : paramsOf(st.tsunamiSetup, st.tsunamiEpicentre),
    name,
    ...(worst ? { place: { ll: worst.ll, label: worst.name, ...(where?.province ? { province: where.province } : {}), ...(where?.region ? { region: where.region } : {}) } } : {}),
  };
}

export function TsunamiWorkspace() {
  const m = useModules();
  const x = m.simu.tsu;
  const asked = useSearchParams().get("scenario");
  const permissions = useArgos((s) => s.permissions);
  const loadScenarios = useArgos((s) => s.loadScenarios);
  const scenario = useArgos((s) => (asked ? (s.scenariosRegister?.scenarios.find((k) => k.id === asked && k.hazard === "tsunami") ?? null) : null));
  const playScenario = useArgos((s) => s.playTsunamiScenario);
  const arming = useArgos((s) => s.tsunamiArming);
  const setArming = useArgos((s) => s.setTsunamiArming);
  const [registering, setRegistering] = useState(false);

  useEffect(() => {
    void loadScenarios();
  }, [loadScenarios, permissions]);

  // À l'ouverture, la carte vient sur la faille et la côte qu'elle menace ; en partant, la demande s'éteint.
  const lookAt = useArgos((s) => s.lookAtTsunami);
  useEffect(() => {
    lookAt(true);
    return () => lookAt(false);
  }, [lookAt]);

  // L'hypothèse de la fiche demandée devient celle du simulateur ; si elle change sur un autre poste, le calcul repart d'elle.
  const hypothesis = scenario ? JSON.stringify(scenario.params) : null;
  useEffect(() => {
    if (scenario) playScenario(scenario);
    // `hypothesis` dit tout ce qui compte de la fiche : ses paramètres.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario?.id, hypothesis, playScenario]);

  return (
    <>
      <SimWorkspace title={x.title} icon={TYPE_ICONS.tsunami} note={m.simu.model.computed} armed={arming} onDisarm={() => setArming(false)}>
        <TsunamiPanel onRegister={() => setRegistering(true)} />
      </SimWorkspace>
      {registering && (
        <NewScenarioModal
          start={startOf(tpl(x.new_name, { fault: m.simu.scen.fault_name[(useArgos.getState().tsunamiPlayed?.setup ?? useArgos.getState().tsunamiSetup).fault] }))}
          onClose={() => setRegistering(false)}
          onCreated={async (id) => {
            // Le calcul qu'on vient d'inscrire s'enregistre sur sa fiche, et le simulateur s'y attache.
            const st = useArgos.getState();
            const created = st.scenariosRegister?.scenarios.find((k) => k.id === id);
            const run = st.tsunamiSim;
            if (!created || !run || !run.done) return;
            // La fenêtre a pu changer la source : ce calcul n'est alors pas celui de la fiche, qui se jouera d'elle-même.
            const mine = setupOf(created.params);
            if (!st.tsunamiPlayed || JSON.stringify(paramsOf(mine.setup, mine.epicentre)) !== JSON.stringify(paramsOf(st.tsunamiPlayed.setup, st.tsunamiPlayed.epicentre))) {
              st.playTsunamiScenario(created);
              st.showToast(m.simu.scen.created);
              return;
            }
            const r = await st.recordScenarioResult(id, resultOf(run, [created.place.ll[0], created.place.ll[1]]));
            st.attachTsunamiScenario(id);
            if (r.ok) st.markTsunamiSaved(run);
            st.showToast(r.ok ? tpl(m.simu.model.saved_new, { id }) : m.simu.scen.created);
          }}
        />
      )}
    </>
  );
}
