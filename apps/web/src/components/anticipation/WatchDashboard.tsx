"use client";

// ============================================================================
// IRIS — la Veille : l'accueil d'Anticipation (ADR 0083)
//
// De haut en bas, ce qu'un poste de commandement demande : la chaîne qui va de
// la mesure à la décision tient-elle ? où, quand et pour quel aléa faut-il
// s'attendre à quelque chose ? que manque-t-il là-bas ? qu'est-ce qui vient de
// changer ? Le tableau est dressé par le serveur, les seuils sont les siens.
// ============================================================================

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useArgos } from "@/lib/store";
import { itemVisible, navItem, quakeHref, type NavKey } from "@/lib/nav";
import { useNavContext, useOpens } from "@/lib/useNavContext";
import { DashGrid, SPAN } from "@/components/dashboards/DashPanel";
import { AheadPanel, useProjections } from "@/components/anticipation/AheadPanel";
import { DecisionChain } from "@/components/anticipation/DecisionChain";
import { GapsPanel } from "@/components/anticipation/GapsPanel";
import { HazardMatrix } from "@/components/anticipation/HazardMatrix";
import { MapPanel } from "@/components/anticipation/MapPanel";
import { QuakesPanel, useNationalQuakes } from "@/components/anticipation/QuakesPanel";
import { ChangesPanel, CoverPanel, ExposurePanel } from "@/components/anticipation/WatchPanels";
import { WatchGate } from "@/components/anticipation/WatchGate";
import type { WatchView } from "@/lib/anticipation/vigilance";

export const WatchDashboard = () => <WatchGate>{(watch) => <Dashboard watch={watch} />}</WatchGate>;

function Dashboard({ watch }: { watch: WatchView }) {
  const router = useRouter();
  const ctx = useNavContext();
  const opens = useOpens();
  const permissions = useArgos((s) => s.permissions);
  const loadOrsec = useArgos((s) => s.loadOrsec);
  const quakes = useNationalQuakes();
  const ahead = useProjections();

  // Le dernier maillon du schéma dit si ORSEC est déclenché.
  useEffect(() => {
    void loadOrsec();
  }, [loadOrsec, permissions]);

  const hrefOf = (key: NavKey): string | null => {
    const it = navItem(key);
    return it && itemVisible(it, ctx) ? it.href : null;
  };
  const today = watch.days[0];
  const covers = watch.regions.some((r) => r.cover);
  const series = ahead.data === null || ahead.data.series.length > 0;
  const openQuake = (id: string) => opens(quakeHref(id)) && router.push(quakeHref(id));

  return (
    <DashGrid>
      <DecisionChain view={watch} hrefOf={hrefOf} />
      <MapPanel view={watch} />
      <GapsPanel gaps={watch.gaps} regions={watch.regions} today={today} />
      <HazardMatrix view={watch} />
      <ExposurePanel view={watch} />
      <CoverPanel view={watch} />
      <ChangesPanel changes={watch.changes} today={today} at={watch.at} className={covers ? SPAN.half : SPAN.full} />
      <QuakesPanel view={quakes.data} onOpen={openQuake} className={series ? SPAN.wide : SPAN.full} />
      <AheadPanel view={ahead.data} />
    </DashGrid>
  );
}
