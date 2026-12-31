"use client";

// ============================================================================
// IRIS — le poste d'un responsable (ADR 0043)
//
// Une seule fiche par entité : celle que lisent les centres sur Opsnet,
// Hospinet, Abris et Morgues. Quand son responsable l'ouvre depuis son menu,
// elle est dans ce contexte et devient son poste : elle s'ouvre sur
// « Aujourd'hui » et gagne « Demandes » et « Comptes rendus ».
// ============================================================================

import { createContext, useContext } from "react";
import type { PosteKind } from "@/lib/poste";

export interface PosteEntity {
  kind: PosteKind;
  entityId: string;
}

const PosteContext = createContext<PosteEntity | null>(null);

export const PosteProvider = PosteContext.Provider;

/** L'entité tenue depuis cet écran ; `null` quand la fiche est ouverte par quelqu'un d'autre. */
export function usePoste(): PosteEntity | null {
  return useContext(PosteContext);
}
