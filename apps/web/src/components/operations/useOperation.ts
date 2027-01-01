"use client";

import { useEffect, useMemo } from "react";
import { useNow } from "@/components/incidents/useNow";
import { nextStep, stageOf, stagesOf, unitsAt, unitsUnseen, type NextStep, type OperationFacts, type Stage, type StageMark } from "@/lib/operations/stages";
import { dispatchHref, HREF } from "@/lib/nav";
import { hasPermission } from "@/lib/permissions";
import { useArgos } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";
import { useOpens } from "@/lib/useNavContext";

const NO_POINTS: never[] = [];

export interface OperationState {
  incident: Incident;
  marks: Record<Stage, StageMark>;
  stage: Stage;
  units: { total: number; onSite: number; unanswered: number };
  /** Ce compte civil n'y voit aucune unité : il n'y en a pas de civile, le reste ne lui est pas dit. */
  unseen: boolean;
  /** Lu par un compte civil : les chiffres sont ceux qu'il voit. */
  civil: boolean;
  next: NextStep | null;
  /** L'écran où l'étape suivante se fait, quand ce compte peut la faire et que ce n'est pas une fenêtre. */
  href?: string;
  /** L'opération attend, et ce compte peut la faire avancer maintenant. */
  mine: boolean;
}

/** Ce que la plateforme sait de chaque opération : son étape, ses unités, ce qu'elle attend et si c'est à ce compte. */
export function useOperationReader(): (i: Incident) => OperationState {
  const now = useNow(60_000);
  const engagements = useArgos((s) => s.engagements);
  const board = useArgos((s) => s.pointsBoard);
  const points = board?.points ?? NO_POINTS;
  const writesFor = board?.writesFor;
  const loadPoints = useArgos((s) => s.loadPoints);
  const role = useArgos((s) => s.role);
  const matricule = useArgos((s) => s.sessionUser?.matricule ?? "");
  const permissions = useArgos((s) => s.permissions);
  const opens = useOpens();
  const civil = useAccountSide() === "civil";
  useEffect(() => {
    if (permissions !== null) void loadPoints();
  }, [permissions, loadPoints]);
  return useMemo(() => {
    const can = (p: string) => hasPermission(permissions, p);
    const facts: OperationFacts = { engagements, points, now, civil };
    /** Une unité sans compte dans IRIS, dont ce poste peut noter la réponse. */
    const heard = (id: string) => engagements.some((e) => e.incidentId === id && e.state === "issued" && e.mission?.gestures.includes("relay"));
    return (incident) => {
      const next = nextStep(incident, facts, { role, matricule, can });
      const href =
        (next?.key === "units" || next?.key === "units_civil") && can("unit_assignments:create") && opens(HREF.dispatch) ? dispatchHref(incident.id)
        : next?.key === "answer" && (can("unit_assignments:create") || heard(incident.id)) && opens(HREF.dispatch) ? `${dispatchHref(incident.id)}&vue=engagements`
        : next?.key === "point" && writesFor?.includes(incident.id) && opens(HREF.reports) ? `${HREF.reports}?incident=${encodeURIComponent(incident.id)}&rediger=${encodeURIComponent(incident.id)}`
        : undefined;
      return { incident, marks: stagesOf(incident, facts), stage: stageOf(incident, facts), units: unitsAt(incident, engagements), unseen: unitsUnseen(incident, facts), civil, next, ...(href ? { href } : {}), mine: !!next?.pressing && (!!next.gesture || !!next.seat || !!href) };
    };
  }, [engagements, points, writesFor, now, role, matricule, permissions, opens, civil]);
}
