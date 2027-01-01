"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useOrderDesk } from "@/components/bons/OrderParts";
import { useNow } from "@/components/incidents/useNow";
import { followUps, ofOperation, toRehouse, type DamageAssessment, type FollowUp, type FollowUpKind } from "@/lib/damage";
import { isActiveIncident } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { HREF } from "@/lib/nav";
import { hasPermission } from "@/lib/permissions";
import { useArgos, useModules } from "@/lib/store";
import { newDraft, TRACING_LIMITS } from "@/lib/tracings";
import { useOpens } from "@/lib/useNavContext";
import { useMyPermissions } from "@/lib/usePermissions";

const NONE: never[] = [];
/** Le périmètre proposé autour d'un bâtiment qui menace : une fois et demie la hauteur de dix étages ; l'officier l'ajuste. */
const CORDON_M = 50;

/** Le relevé, les familles en route et les tracés : lus à l'ouverture, tenus à jour par le flux temps réel. */
export function useDamageBoards() {
  const permissions = useArgos((s) => s.permissions);
  const loadDamage = useArgos((s) => s.loadDamage);
  const loadArrivals = useArgos((s) => s.loadArrivals);
  const loadTracings = useArgos((s) => s.loadTracings);
  useEffect(() => {
    if (permissions === null) return;
    void loadDamage();
    void loadArrivals();
    void loadTracings();
  }, [permissions, loadDamage, loadArrivals, loadTracings]);
}

/** Le relevé d'une opération (ou de toutes), et ce qu'il appelle. */
export function useDamage(incidentId: string | null) {
  useDamageBoards();
  const now = useNow(60_000);
  const board = useArgos((s) => s.damageBoard);
  const arrivals = useArgos((s) => s.arrivalsBoard?.arrivals) ?? NONE;
  const tracings = useArgos((s) => s.tracingsBoard?.tracings) ?? null;
  const incidents = useArgos((s) => s.incidents);
  return useMemo(() => {
    const list = ofOperation(board?.assessments ?? NONE, incidentId);
    const live = new Set(incidents.filter(isActiveIncident).map((i) => i.id));
    return { board, list, arrivals, todo: followUps(list, { live: (id) => live.has(id), arrivals, tracings, now }), left: (d: DamageAssessment) => toRehouse(d, arrivals) };
  }, [board, arrivals, tracings, incidents, incidentId, now]);
}

/** Tracer pour un constat : la carte s'ouvre, le tracé déjà posé au bon endroit ; `null` si ce compte ne trace pas là. */
export function useTraceFor(): (d: DamageAssessment) => (() => void) | null {
  const c = useModules().conduite.damage;
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const draws = useArgos((s) => s.tracingsBoard?.drawsFor) ?? NONE;
  const setDraft = useArgos((s) => s.setTracingDraft);
  const openTool = useArgos((s) => s.openTracingTool);
  return (d) => {
    const { incidentId, ll } = d;
    if (!mapOpen || !incidentId || !ll || !(draws as readonly string[]).includes(incidentId)) return null;
    const kind = d.kind === "road" ? "roadblock" : "perimeter";
    return () => {
      setDraft({ ...newDraft(kind, incidentId), pts: [[ll[0], ll[1]]], radiusM: CORDON_M, name: tpl(c[`trace_${kind}`], { name: `${d.building}, ${d.zone}` }).slice(0, TRACING_LIMITS.name) });
      openTool(incidentId);
      router.push(HREF.map);
    };
  };
}

/** Une fenêtre du relevé, ouverte sur une fiche. */
export type DamageWindow = { mode: "correct" | "reassess" | "remove" | "send" | "repair"; id: string };

/** La logistique donne le travail ; le responsable d'une unité le demande pour la sienne. */
export function useMayRepair(): boolean {
  const { desk, unitId } = useOrderDesk();
  return hasPermission(useMyPermissions(), "workorders:create") && (desk === "logistics" || unitId !== null);
}

/** Le geste que chaque suite demande, si ce compte peut le faire. */
export function useFollowUpActs(open: (w: DamageWindow) => void): (f: FollowUp) => (() => void) | null {
  const canReassess = useArgos((s) => s.damageBoard?.canReassess ?? false);
  const maySend = useArgos((s) => s.arrivalsBoard?.mayAnnounce ?? false);
  const mayOrder = useMayRepair();
  const trace = useTraceFor();
  const window: Record<Exclude<FollowUpKind, "block" | "cordon">, DamageWindow["mode"] | false> = {
    rehouse: maySend && "send",
    attach: canReassess && "correct",
    repair: mayOrder && "repair",
    confirm: canReassess && "reassess",
    recheck: canReassess && "reassess",
  };
  return ({ kind, damage }) => {
    if (kind === "block" || kind === "cordon") return trace(damage);
    const mode = window[kind];
    return mode ? () => open({ mode, id: damage.id }) : null;
  };
}
