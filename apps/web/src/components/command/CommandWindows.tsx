"use client";

// ============================================================================
// IRIS — les fenêtres du dispositif militaire, montées une fois (ADR 0042)
//
// La fiche d'incident, le registre, la mosaïque, la barre du haut et la cloche
// ouvrent la même fenêtre par `openCommand` ; elle se lit ici, à un seul
// endroit, et se ferme d'elle-même si l'incident n'est plus sous les yeux.
// ============================================================================

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ActModal } from "@/components/command/ActModal";
import { ActivateFarModal } from "@/components/command/ActivateFarModal";
import { AlertModal } from "@/components/command/AlertModal";
import { DecideSignalModal } from "@/components/command/DecideSignalModal";
import { EmployModal } from "@/components/command/EmployModal";
import { RelieveModal } from "@/components/command/RelieveModal";
import { SeatModal } from "@/components/command/SeatModal";
import { SignalModal } from "@/components/command/SignalModal";
import { TacticalModal } from "@/components/command/TacticalModal";
import { DamageComposer } from "@/components/damage/DamageComposer";
import { LogComposer } from "@/components/journal/LogComposer";
import { StrikeModal } from "@/components/journal/StrikeModal";
import { incidentHref } from "@/lib/nav";
import { useArgos } from "@/lib/store";

export function CommandWindows() {
  const router = useRouter();
  const w = useArgos((s) => s.commandWindow);
  const close = useArgos((s) => s.closeCommand);
  const incident = useArgos((s) => (w && "incidentId" in w ? s.incidents.find((i) => i.id === w.incidentId) : undefined));
  const signal = useArgos((s) => (w?.kind === "decide" ? s.signalsBoard?.signals.find((x) => x.id === w.signalId) : undefined));
  const orphan = !!w && (("incidentId" in w && w.incidentId && !incident) || (w.kind === "decide" && !signal));
  useEffect(() => {
    if (orphan) close();
  }, [orphan, close]);

  if (!w || orphan) return null;
  if (w.kind === "signal") return <SignalModal onClose={close} />;
  if (w.kind === "alert") return <AlertModal onClose={close} />;
  if (w.kind === "damage") return <DamageComposer key={w.ll?.join() ?? w.incidentId} incidentId={w.incidentId} ll={w.ll} onClose={close} />;
  if (w.kind === "decide") return signal ? <DecideSignalModal key={signal.id} signal={signal} onClose={close} onDone={(id) => router.push(incidentHref(id))} /> : null;
  if (!incident) return null;
  switch (w.kind) {
    case "activate":
      return <ActivateFarModal key={incident.id} incident={incident} onClose={close} />;
    case "tactical":
      return <TacticalModal key={incident.id} incident={incident} onClose={close} />;
    case "seat":
      return <SeatModal key={`${incident.id}-${w.roles.join()}`} incident={incident} roles={w.roles} postId={w.postId} onClose={close} />;
    case "relieve":
      return <RelieveModal key={w.matricule} incident={incident} matricule={w.matricule} name={w.name} role={w.role} onClose={close} />;
    case "employ":
      return <EmployModal key={w.unitId} incident={incident} unitId={w.unitId} onClose={close} />;
    case "log":
      return <LogComposer key={w.entry?.id ?? incident.id} incident={incident} entry={w.entry} onClose={close} />;
    case "strike":
      return <StrikeModal key={w.entry.id} entry={w.entry} onClose={close} />;
    default:
      return <ActModal key={`${incident.id}-${w.kind}`} incident={incident} kind={w.kind} onClose={close} />;
  }
}
