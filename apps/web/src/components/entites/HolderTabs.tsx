"use client";

// ============================================================================
// IRIS — les volets d'une fiche d'entité : Personnel, Véhicules, Équipement
// (unité seulement), Engagements (ADR 0026, 0032)
//
// Une seule fiche d'entité est ouverte à la fois dans le magasin : ce
// composant l'ouvre (`useHolderRoster`) et la referme en partant. Un volet
// n'apparaît que pour un rôle qui le lit d'après la matrice ; droits encore
// inconnus : tous, le serveur tranchera.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { mayRead } from "@/lib/permissions";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { ROSTER_READ } from "@/lib/store/slices/roster";
import type { HolderKind } from "@/lib/roster";
import { MembersPanel, VehiclesPanel, useHolderRoster } from "@/components/roster/RosterPanels";
import { EngagementsPanel, useHolderEngagements } from "@/components/entites/EngagementsPanel";
import { ParkPanel, usePark } from "@/components/entites/ParkPanel";

export type Volet = "pers" | "veh" | "equip" | "eng";

export function HolderTabs({
  kind,
  id,
  only,
}: {
  kind: HolderKind;
  id: string;
  /** Les volets à montrer (par défaut : tous ceux de la nature d'entité). */
  only?: readonly Volet[];
}) {
  const e = useModules().entites;
  const permissions = useArgos((s) => s.permissions);
  const membres = useArgos((s) => s.holderMembers);
  const vehicules = useArgos((s) => s.holderVehicles);
  const [volet, setVolet] = useState<Volet>("pers");
  const panneau = `volets-${useId().replace(/:/g, "")}`;

  useHolderRoster(kind, id);
  const lit = (permission: string) => permissions === null || mayRead(permissions, permission);
  const withPark = kind === "unit" && (!only || only.includes("equip")) && lit("equipment:view");
  const park = usePark(id, withPark);
  const engagements = useHolderEngagements(kind, id);

  const mien = <T extends { holderKind: HolderKind; holderId: string }>(v: T | null) => (v && v.holderKind === kind && v.holderId === id ? v : null);
  const m = mien(membres);
  const v = mien(vehicules);

  const tous: (SegmentedOption<Volet> & { show: boolean })[] = [
    { value: "pers", label: e.tab_staff, count: m?.members.length, show: lit(ROSTER_READ[kind].members) },
    { value: "veh", label: e.tab_vehicles, count: v?.vehicles.length, show: lit(ROSTER_READ[kind].vehicles) },
    { value: "equip", label: e.tab_equipment, count: Array.isArray(park) ? park.length : undefined, show: withPark },
    { value: "eng", label: e.tab_engagements, count: engagements.loading ? undefined : engagements.rows.length, show: true },
  ];
  const volets = tous.filter((o) => o.show && (!only || only.includes(o.value))).map(({ show: _show, ...o }) => o);
  const courant: Volet | null = volets.some((o) => o.value === volet) ? volet : volets[0]?.value ?? null;
  if (!courant) return null;

  const onglets = volets.length > 1;
  const contenu = (
    <>
      {courant === "pers" && <MembersPanel />}
      {courant === "veh" && <VehiclesPanel />}
      {courant === "equip" && <ParkPanel park={park} />}
      {courant === "eng" && <EngagementsPanel kind={kind} id={id} />}
    </>
  );

  // De vrais onglets : chaque onglet désigne la région qu'il commute
  // (`aria-controls`), la région s'annonce comme son panneau.
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {onglets && <Segmented options={volets} value={courant} onChange={setVolet} label={e.record_tabs} controls={panneau} className="self-start" />}
      {onglets ? (
        <div id={panneau} role="tabpanel" aria-labelledby={`${panneau}-${courant}`} className="flex min-w-0 flex-col gap-3">
          {contenu}
        </div>
      ) : (
        contenu
      )}
    </div>
  );
}
