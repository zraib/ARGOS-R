"use client";

// ============================================================================
// IRIS — le simulateur de séisme dans l'espace de modélisation (ADR 0104)
//
// Ouvert seul, il se joue librement, et le séisme posé peut devenir un scénario
// du registre. Ouvert depuis la fiche d'un séisme suivi par la veille
// (`?ll=…&m=…&h=…`), il rejoue ce séisme. Ouvert depuis une fiche (`?scenario=SIM-001`), il joue
// l'hypothèse de cette fiche, à l'épicentre qu'elle pose, et le résultat
// s'enregistre dessus : une fiche et son calcul ne peuvent pas se contredire.
// ============================================================================

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { QuakePanel } from "@/components/simulation/QuakePanel";
import { SimWorkspace } from "@/components/simulation/SimWorkspace";
import { resolvePoint } from "@/lib/geo";
import { formatNumber, tpl } from "@/lib/i18n/format";
import { TYPE_ICONS } from "@/lib/icons";
import { exposureOf } from "@/lib/quake/exposure";
import { observedQuake, paramsOf, playedFor, resultOf, type QuakeRun } from "@/lib/quake/result";
import { quakeSites } from "@/lib/quake/sites";
import type { ScenarioParams, ScenarioPlaceDraft } from "@/lib/scenarios";
import { useArgos, useModules } from "@/lib/store";
import { NewScenarioModal } from "../../scenarios/_parts/NewScenarioModal";

/**
 * D'où part la fiche tirée d'un séisme joué : l'hypothèse qu'il a jouée, et
 * pour lieu son épicentre, avec la province et la ville qu'il désigne.
 */
function startOf(run: QuakeRun, words: { named: string; bare: string }): { hazard: "quake"; params: ScenarioParams; name: string; place: ScenarioPlaceDraft } {
  const st = useArgos.getState();
  const where = resolvePoint(run.epicentre, { provinces: st.provinces, cities: st.cities });
  const m = formatNumber(run.setup.magnitude, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, st.lang);
  const near = where.city ?? where.province;
  return {
    hazard: "quake",
    params: paramsOf(run.setup),
    name: near ? tpl(words.named, { m, place: near }) : tpl(words.bare, { m }),
    place: { ll: run.epicentre, ...(where.city ? { label: where.city } : {}), ...(where.province ? { province: where.province } : {}), ...(where.region ? { region: where.region } : {}) },
  };
}

export function QuakeWorkspace() {
  const m = useModules();
  const x = m.simu.quake;
  const query = useSearchParams();
  const asked = query.get("scenario");
  // Un séisme suivi par la veille, à rejouer ici : l'adresse le décrit. Une fiche demandée passe avant.
  const observed = asked ? null : [query.get("ll"), query.get("m"), query.get("h")].join("|");
  const permissions = useArgos((s) => s.permissions);
  const loadScenarios = useArgos((s) => s.loadScenarios);
  const scenario = useArgos((s) => (asked ? (s.scenariosRegister?.scenarios.find((k) => k.id === asked && k.hazard === "quake") ?? null) : null));
  const playScenario = useArgos((s) => s.playShakeScenario);
  const picking = useArgos((s) => s.simPicking === "shake");
  const setPicking = useArgos((s) => s.setSimPicking);
  const lookAt = useArgos((s) => s.lookAtShake);
  /** Le séisme qu'on inscrit au registre : la fenêtre part de lui, même si l'écran a bougé depuis. */
  const [registering, setRegistering] = useState<QuakeRun | null>(null);

  useEffect(() => {
    void loadScenarios();
  }, [loadScenarios, permissions]);

  // L'écran s'ouvre : la carte vient sur le séisme déjà posé, s'il y en a un.
  useEffect(() => {
    if (useArgos.getState().shakeRun) lookAt(true);
  }, [lookAt]);

  // L'hypothèse et le lieu de la fiche demandée deviennent ceux du simulateur ; s'ils changent sur un autre poste, le calcul repart d'eux.
  const hypothesis = scenario ? JSON.stringify([scenario.params, scenario.place.ll]) : null;
  useEffect(() => {
    if (scenario) playScenario(scenario);
    // `hypothesis` dit tout ce qui compte de la fiche : ses paramètres et son point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario?.id, hypothesis, playScenario]);

  const playShake = useArgos((s) => s.playShake);
  useEffect(() => {
    if (!observed) return;
    const [ll, mag, depth] = observed.split("|");
    const quake = observedQuake(ll || null, mag || null, depth || null);
    if (quake) playShake(quake.epicentre, quake.setup);
  }, [observed, playShake]);

  return (
    <>
      <SimWorkspace title={x.title} icon={TYPE_ICONS.earthquake} note={m.simu.model.computed} armed={picking} onDisarm={() => setPicking(null)}>
        <QuakePanel
          onRegister={() => {
            const run = useArgos.getState().shakeRun;
            if (run) setRegistering(run);
          }}
        />
      </SimWorkspace>
      {registering && (
        <NewScenarioModal
          start={startOf(registering, { named: x.new_name, bare: x.new_name_bare })}
          onClose={() => setRegistering(null)}
          onCreated={async (id) => {
            const st = useArgos.getState();
            const created = st.scenariosRegister?.scenarios.find((k) => k.id === id);
            if (!created) return;
            // La fenêtre a pu changer l'hypothèse ou l'épicentre : ce calcul n'est alors pas celui de la fiche, qui se jouera d'elle-même.
            if (st.shakeRun !== registering || !playedFor(registering, created)) {
              st.playShakeScenario(created);
              st.showToast(m.simu.scen.created);
              return;
            }
            const r = await st.recordScenarioResult(id, resultOf(registering, quakeSites(st), st.cities.length > 0 ? exposureOf(registering, st.cities) : null));
            st.attachShakeScenario(id);
            if (r.ok) st.markShakeSaved(registering);
            st.showToast(r.ok ? tpl(m.simu.model.saved_new, { id }) : m.simu.scen.created);
          }}
        />
      )}
    </>
  );
}
