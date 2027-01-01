"use client";

// ============================================================================
// IRIS — le retour d'expérience (ADR 0085)
//
// Ce que treize mois d'opérations apprennent à qui prépare la suivante : combien
// de temps prend chaque étape, ce qui revient et n'a pas de plan, quand l'alerte
// tombe, où l'on arrive tard, ce qui dure, et ce que chacun en a retenu. Le
// serveur compte (`GET /analytics`) ; les opérations nommées sont celles que le
// compte voit.
// ============================================================================

import { useEffect } from "react";
import { useArgos, useModules } from "@/lib/store";
import { DashGrid } from "@/components/dashboards/DashPanel";
import { useNow } from "@/components/incidents/useNow";
import { Durations } from "./_parts/Durations";
import { Operations } from "./_parts/Operations";
import { Recurring } from "./_parts/Recurring";
import { TimeChain } from "./_parts/TimeChain";
import { When } from "./_parts/When";

export default function ReviewPage() {
  const a = useModules().anticipation;
  const review = useArgos((s) => s.analytics);
  const reload = useArgos((s) => s.reloadAnalytics);
  const now = useNow(300_000);
  // Relu à l'ouverture : un ordre franchi depuis change les délais sans changer le reste du domaine.
  useEffect(() => reload(), [reload]);
  if (!review) return <p role="status" className="text-sm text-fg-3">{a.loading}</p>;
  return (
    <DashGrid>
      <TimeChain review={review} />
      <Recurring review={review} />
      <When review={review} />
      <Durations review={review} />
      <Operations review={review} now={now} />
    </DashGrid>
  );
}
