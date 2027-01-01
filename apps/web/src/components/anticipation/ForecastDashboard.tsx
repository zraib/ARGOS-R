"use client";

// ============================================================================
// IRIS — Prévisions : une région, sept jours (ADR 0083)
//
// On choisit une région ; la page dit ce qui l'attend, aléa par aléa et
// province par province, devant les seuils publiés, et ce qu'elle a pour y
// faire face. Les capacités du pays sont projetées au rythme mesuré. Aucune
// note composite, aucun chiffre supposé.
// ============================================================================

import { usePathname, useSearchParams } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { DashGrid, SPAN } from "@/components/dashboards/DashPanel";
import { useProjections } from "@/components/anticipation/AheadPanel";
import { ProjectionPanel } from "@/components/anticipation/ProjectionPanel";
import { ProvincePanel } from "@/components/anticipation/ProvincePanel";
import { HazardDays, MeansPanel } from "@/components/anticipation/RegionPanels";
import { RegionStrip } from "@/components/anticipation/RegionStrip";
import { RiversPanel } from "@/components/anticipation/RiversPanel";
import { WatchGate } from "@/components/anticipation/WatchGate";
import { useWatchReading } from "@/components/anticipation/useWatch";
import type { RegionForecastView, WatchView } from "@/lib/anticipation/vigilance";

export const ForecastDashboard = () => <WatchGate>{(watch) => <Forecast watch={watch} />}</WatchGate>;

function Forecast({ watch }: { watch: WatchView }) {
  const v = useModules().veille;
  const path = usePathname();
  const asked = useSearchParams().get("region");
  const own = useArgos((s) => (s.sessionUser?.assignments as { region?: string } | undefined)?.region);
  // Sans région demandée : celle du compte (Wali, Place d'Armes), sinon la plus exposée.
  const of = (name: string | null | undefined) => watch.regions.find((r) => r.region === name);
  const region = of(asked) ?? of(own) ?? watch.regions[0];
  const ahead = useProjections();
  const forecast = useWatchReading<RegionForecastView>(region.region, (name) => api.getRegionForecast(name));
  const pick = (name: string) => window.history.replaceState(null, "", `${path}?region=${encodeURIComponent(name)}`);

  return (
    <DashGrid>
      <RegionStrip view={watch} region={region.region} onPick={pick} />
      <HazardDays region={region} days={watch.days} />
      <MeansPanel region={region} />
      {forecast.data ? (
        <>
          <ProvincePanel key={region.region} view={forecast.data} />
          <RiversPanel view={forecast.data} read={watch.feeds.some((f) => f.source === "rivers" && f.at !== null)} />
        </>
      ) : (
        <p role="status" className={`py-10 text-center text-sm text-fg-3 ${SPAN.full}`}>{forecast.status === "error" ? v.forecast.error : v.loading}</p>
      )}
      <ProjectionPanel view={ahead.data} />
    </DashGrid>
  );
}
