"use client";

import { SectionLanding } from "@/components/sections/SectionLanding";
import { WatchDashboard } from "@/components/anticipation/WatchDashboard";

/** Veille : l'accueil d'Anticipation, le tableau de vigilance des aléas. */
export default function AnticipationPage() {
  return (
    <SectionLanding area="anticipation">
      <WatchDashboard />
    </SectionLanding>
  );
}
