"use client";

// ============================================================================
// IRIS — ce que change le fait de cocher une unité sur une fiche (ADR 0071)
//
// La cocher lui donne l'ordre : elle quitte l'incident qu'elle sert. La
// décocher la relève. Ni l'un ni l'autre n'appartient à un niveau en dessous de
// celui qui l'a affectée ; le serveur tranche, l'écran le dit avant le clic.
// ============================================================================

import { useCallback, useMemo } from "react";
import { mayTakeFrom } from "@/lib/command";
import { commitmentsOf } from "@/lib/engagements";
import { useArgos } from "@/lib/store";
import type { Unit } from "@/lib/types";

export interface UnitPost {
  /** Les autres incidents qu'elle sert : la prendre ici l'en retire. */
  elsewhere: string[];
  /** Déployée, sans que ce compte voie où. */
  away: boolean;
  /** Elle ne sert nulle part : c'est elle qu'on suggère. */
  free: boolean;
  /** Ce compte dispose-t-il d'elle, là où elle sert ? */
  movable: boolean;
}

export type PostOf = (unit: Pick<Unit, "id" | "dispo">) => UnitPost;

export function useUnitPosts(incidentId?: string): PostOf {
  const role = useArgos((s) => s.role);
  const incidents = useArgos((s) => s.incidents);
  const engagements = useArgos((s) => s.engagements);
  const posts = useMemo(() => new Map(commitmentsOf(incidents, engagements).map((c) => [c.unitId, c])), [incidents, engagements]);
  return useCallback(
    ({ id: unitId, dispo }) => {
      const post = posts.get(unitId);
      if (!post) return { elsewhere: [], away: dispo === "deployed", free: dispo !== "deployed", movable: true };
      return {
        away: false,
        free: false,
        elsewhere: post.incidentIds.filter((id) => id !== incidentId),
        movable: post.order?.mission ? post.order.mission.gestures.includes("take") : post.incidentIds.every((id) => mayTakeFrom(role, incidents.find((i) => i.id === id))),
      };
    },
    [posts, incidentId, role, incidents],
  );
}
