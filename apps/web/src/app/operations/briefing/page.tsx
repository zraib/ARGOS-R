"use client";

// ============================================================================
// IRIS — Briefing (ADR 0091)
//
// L'écran suit l'opération choisie dans le bandeau. Sans elle, il les propose
// toutes, chacune avec son dernier briefing signé.
// ============================================================================

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BriefingIndex } from "@/components/briefing/BriefingIndex";
import { OperationBriefing } from "@/components/briefing/OperationBriefing";
import { useFollowed } from "@/components/operations/useFollowed";

export default function BriefingPage() {
  return (
    <Suspense fallback={null}>
      <Briefing />
    </Suspense>
  );
}

function Briefing() {
  const asked = useSearchParams().get("briefing");
  const followed = useFollowed();
  return followed ? <OperationBriefing key={`${followed.id}-${asked}`} incident={followed} asked={asked} /> : <BriefingIndex />;
}
