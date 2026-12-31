"use client";

// ============================================================================
// IRIS — le poste d'un responsable d'entité (ADR 0043)
//
// La fiche de SON entité, la même que lisent les centres, précédée de ce qui
// l'attend aujourd'hui et suivie de ses demandes et de ses comptes rendus.
// L'entité vient des affectations servies à la connexion ; le serveur refuse
// de toute façon d'écrire sur une autre. Qui en tient deux passe de l'une à
// l'autre en tête de page (ADR 0058).
// ============================================================================

import { Suspense, useMemo } from "react";
import { useResponsibility } from "@/lib/responsibility";
import { PosteProvider } from "@/components/poste/PosteContext";
import { EntityRecord } from "@/components/poste/EntityRecord";
import { EntitySwitch } from "@/components/poste/EntitySwitch";
import { NoResponsibility } from "@/components/responsibility/Shared";

export default function MonPostePage() {
  const { kind, entityId } = useResponsibility();
  const poste = useMemo(() => (kind && entityId ? { kind, entityId } : null), [kind, entityId]);
  if (!poste) return <NoResponsibility unassigned={!!kind} />;
  return (
    <PosteProvider value={poste}>
      {/* Les volets sont dans l'adresse (`?volet=`), que la page statique ne connaît pas. */}
      <Suspense fallback={null}>
        <EntitySwitch />
        <EntityRecord kind={poste.kind} id={poste.entityId} />
      </Suspense>
    </PosteProvider>
  );
}
