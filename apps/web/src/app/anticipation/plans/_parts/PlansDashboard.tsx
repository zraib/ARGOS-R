"use client";

// ============================================================================
// IRIS — le registre des plans (ADR 0020, 0084)
//
// De haut en bas : où en sont les plans et qui les tient ; ceux qui sont
// déclenchés, et qui doit agir ; ce que les plans couvrent face à la
// vigilance, et ce qu'il faut reprendre ; puis le registre. Le serveur garde
// les plans ; l'écran les lit en direct et ne propose que ce qu'il acceptera.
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
import { useNow } from "@/components/incidents/useNow";
import { TriggeredPlans } from "@/components/plans/TriggeredPlans";
import { usePlans } from "@/components/plans/usePlans";
import { NO_FILTER, PLAN_HAZARDS, coverOf, type CoverCell, type PlanDraft, type PlanHazard, type PlansFilter } from "@/lib/plans";
import { CoverPanel } from "./CoverPanel";
import { LoadPanel } from "./LoadPanel";
import { NewPlanModal } from "./NewPlanModal";
import { PlanCycle } from "./PlanCycle";
import { PlanModal } from "./PlanModal";
import { Register } from "./Register";
import { TodoPanel } from "./TodoPanel";

const toRegister = () => document.getElementById("registre")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

export function PlansDashboard() {
  const a = useModules().anticipation;
  const { plans } = usePlans();
  const register = useArgos((s) => s.plansRegister);
  const status = useArgos((s) => s.plansStatus);
  const loadPlans = useArgos((s) => s.loadPlans);
  const provinces = useArgos((s) => s.provinces);
  const { watch } = useWatch();
  const now = useNow(30_000);
  const params = useSearchParams();
  const openId = params.get("plan");
  const [filter, setFilter] = useState<PlansFilter>(NO_FILTER);
  const [creating, setCreating] = useState<Partial<PlanDraft> | null>(null);

  const today = new Date(now).toLocaleDateString("en-CA");
  const cover = useMemo(() => coverOf(plans, regionsOf(provinces), watch?.regions ?? []), [plans, provinces, watch]);
  const missing = useMemo(() => cover.flat().filter((c) => c.state === "missing").sort((x, y) => (y.level ?? 0) - (x.level ?? 0)), [cover]);

  const open = useCallback((id: string | null) => window.history.replaceState(null, "", `${window.location.pathname}${id ? `?plan=${encodeURIComponent(id)}` : ""}`), []);
  const close = useCallback(() => open(null), [open]);
  const canCreate = register?.canCreate === true;

  /** Ce que le registre a pour cet aléa dans cette région ; s'il manque, qui rédige l'y commence. */
  const pick = useCallback(
    (hazard: PlanHazard, region: string, lacking: boolean) => {
      if (lacking && canCreate) return setCreating({ hazards: [hazard], regions: [region] });
      setFilter({ ...NO_FILTER, hazard, region });
      requestAnimationFrame(toRegister);
    },
    [canCreate],
  );
  const onCell = (c: CoverCell) => pick(c.hazard, c.region, c.state === "missing" && c.coming.length === 0);

  // Arrivé d'un manque de la veille : une fois le registre lu, on y répond et l'adresse redevient nue.
  const hazard = params.get("aleas") as PlanHazard | null;
  const region = params.get("region");
  const ready = register !== null && provinces.length > 0;
  useEffect(() => {
    if (!ready || !hazard || !region || !PLAN_HAZARDS.includes(hazard)) return;
    close();
    pick(hazard, region, !plans.some((p) => p.hazards.includes(hazard) && (p.national || p.regions.includes(region)) && p.status !== "expired"));
  }, [ready, hazard, region, plans, close, pick]);

  if (!register) {
    if (status === "error")
      return (
        <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
          <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
          <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{a.plans.load_error}</p>
          <button type="button" className="btn-secondaire text-sm" onClick={() => void loadPlans()}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {a.retry}
          </button>
        </div>
      );
    return <EmptyState carte label={status === "denied" ? a.plans.err_denied : a.plans.loading} />;
  }

  const live = plans.some((p) => p.triggered);
  return (
    <>
      <DashGrid>
        <PlanCycle
          plans={plans}
          missing={missing}
          today={today}
          now={now}
          status={filter.status}
          onPick={(s) => {
            setFilter({ ...NO_FILTER, status: s });
            if (s !== "all") requestAnimationFrame(toRegister);
          }}
        />
        {live && <TriggeredPlans plans={plans} now={now} onOpen={open} className={SPAN.large} />}
        {live && <LoadPanel plans={plans} now={now} />}
        <CoverPanel cover={cover} watched={watch !== null} onPick={onCell} />
        <TodoPanel plans={plans} missing={missing} today={today} onPlan={open} onCell={onCell} className={SPAN.third} />
        <Register plans={plans} filter={filter} onFilter={setFilter} onOpen={open} onCreate={canCreate ? () => setCreating({}) : undefined} today={today} />
      </DashGrid>
      {creating && <NewPlanModal start={creating} onClose={() => setCreating(null)} />}
      {openId && <PlanModal key={openId} id={openId} operation={params.get("operation") ?? undefined} now={now} onClose={close} />}
    </>
  );
}
