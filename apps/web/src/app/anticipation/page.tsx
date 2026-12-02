"use client";

import { SectionLanding } from "@/components/sections/SectionLanding";
import { WatchOverview } from "@/app/anticipation/_parts/WatchOverview";

/** Veille : l'accueil d'Anticipation, avec la vue d'ensemble de ce qu'il faut surveiller. */
export default function AnticipationPage() {
  return (
    <SectionLanding area="anticipation">
      <WatchOverview />
    </SectionLanding>
  );
}
