"use client";

// ============================================================================
// IRIS — le registre des scénarios (ADR 0100)
//
// De haut en bas : où en sont les scénarios ; ce que la station a joué face à
// ce que la veille annonce ; ce que les scénarios joués demandent aux moyens ;
// ce qui reste à faire ; puis le registre. Le serveur garde les scénarios ;
// l'écran les lit en direct et ne propose que ce qu'il acceptera.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { regionsOf } from "@/lib/geo";
import { UI_ICONS } from "@/lib/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { DashGrid, SPAN } from "@/components/dashboards/DashPanel";
import { useWatch } from "@/components/anticipation/useWatch";
import { useScenarios } from "@/components/scenarios/useScenarios";
import { NO_FILTER, SCENARIO_HAZARDS, STATUS_ORDER, coverOf, type CoverCell, type ScenarioHazard, type ScenarioStatus, type ScenariosFilter } from "@/lib/scenarios";
import { CoverPanel } from "./CoverPanel";
import { DemandPanel } from "./DemandPanel";
import { NewScenarioModal } from "./NewScenarioModal";
import { Register } from "./Register";
import { ScenarioCycle } from "./ScenarioCycle";
import { ScenarioModal } from "./ScenarioModal";
import { TodoPanel } from "./TodoPanel";

const toRegister = () => document.getElementById("registre")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

export function ScenariosDashboard() {
  const d = useModules().simu.scen;
  const { scenarios } = useScenarios();
  const register = useArgos((s) => s.scenariosRegister);
  const status = useArgos((s) => s.scenariosStatus);
  const loadScenarios = useArgos((s) => s.loadScenarios);
  const provinces = useArgos((s) => s.provinces);
  const { watch } = useWatch();
  const params = useSearchParams();
  const openId = params.get("scenario");
  const [filter, setFilter] = useState<ScenariosFilter>(NO_FILTER);
  const [creating, setCreating] = useState<{ hazard?: ScenarioHazard; region?: string } | null>(null);

  const cover = useMemo(() => coverOf(scenarios, regionsOf(provinces), watch?.regions ?? []), [scenarios, provinces, watch]);
  const missing = useMemo(() => cover.flat().filter((c) => c.state === "missing").sort((x, y) => (y.level ?? 0) - (x.level ?? 0)), [cover]);

  const open = useCallback((id: string | null) => window.history.replaceState(null, "", `${window.location.pathname}${id ? `?scenario=${encodeURIComponent(id)}` : ""}`), []);
  const close = useCallback(() => open(null), [open]);
  const canCreate = register?.canCreate === true;

  /** Ce que le registre a pour cet aléa dans cette région ; s'il n'a rien, qui joue l'y commence. */
  const pick = useCallback(
    (hazard: ScenarioHazard, region: string, empty: boolean) => {
      if (empty && canCreate) return setCreating({ hazard, region });
      setFilter({ ...NO_FILTER, hazard, region });
      requestAnimationFrame(toRegister);
    },
    [canCreate],
  );
  const onCell = (c: CoverCell) => pick(c.hazard, c.region, c.scenarios.length === 0);

  // Arrivé de l'accueil de la section par un état : le registre s'ouvre filtré, et l'adresse redevient nue.
  const etat = params.get("etat");
  useEffect(() => {
    if (!etat || !(STATUS_ORDER as readonly string[]).includes(etat)) return;
    close();
    setFilter({ ...NO_FILTER, status: etat as ScenarioStatus });
    requestAnimationFrame(toRegister);
  }, [etat, close]);

  // Arrivé d'un manque de la veille : une fois le registre lu, on y répond et l'adresse redevient nue.
  const hazard = params.get("aleas") as ScenarioHazard | null;
  const region = params.get("region");
  const ready = register !== null && provinces.length > 0;
  useEffect(() => {
    if (!ready || !hazard || !region || !SCENARIO_HAZARDS.includes(hazard)) return;
    close();
    pick(hazard, region, !scenarios.some((s) => s.hazard === hazard && s.place.region === region && s.status !== "archived"));
  }, [ready, hazard, region, scenarios, close, pick]);

  if (!register) {
    if (status === "error")
      return (
        <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
          <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
          <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{d.load_error}</p>
          <button type="button" className="btn-secondaire text-sm" onClick={() => void loadScenarios()}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {d.err_network}
          </button>
        </div>
      );
    return <EmptyState carte label={status === "denied" ? d.err_denied : d.loading} />;
  }

  return (
    <>
      <DashGrid>
        <ScenarioCycle
          scenarios={scenarios}
          status={filter.status}
          onPick={(s) => {
            setFilter({ ...NO_FILTER, status: s });
            if (s !== "all") requestAnimationFrame(toRegister);
          }}
        />
        <CoverPanel cover={cover} regions={watch?.regions ?? null} onPick={onCell} />
        <TodoPanel scenarios={scenarios} missing={missing} onOpen={open} onCell={onCell} className={SPAN.third} />
        <DemandPanel scenarios={scenarios} onOpen={open} />
        <Register scenarios={scenarios} filter={filter} onFilter={setFilter} onOpen={open} onCreate={canCreate ? () => setCreating({}) : undefined} />
      </DashGrid>
      {creating && <NewScenarioModal start={creating} onClose={() => setCreating(null)} />}
      {openId && <ScenarioModal key={openId} id={openId} onClose={close} />}
    </>
  );
}
