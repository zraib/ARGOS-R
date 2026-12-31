"use client";

// ============================================================================
// IRIS — la fiche d'une entité, d'après sa nature et son identifiant (ADR 0043)
//
// Une seule fiche par entité : celle des registres de Capacité. Le poste d'un
// responsable et la supervision l'ouvrent ici, sans passer par la liste.
// ============================================================================

import { useArgos, useModules } from "@/lib/store";
import { EmptyState } from "@/components/ui/EmptyState";
import { Chargement } from "@/components/opsnet/OpsnetParts";
import { useMortuaryRegistry } from "@/components/dashboards/useMortuaryRegistry";
import { UnitRecord } from "@/components/entites/UnitRecord";
import { ShelterRecord } from "@/components/entites/ShelterRecord";
import { MorgueRecord } from "@/components/morgue/MorgueRecord";
import { HospitalRecord } from "@/components/soins/HospitalRecord";
import { FieldHospitalRecord } from "@/components/field-hospitals/FieldHospitalRecord";
import { ParkRecord } from "@/components/materiel/ParkRecord";
import type { PosteKind } from "@/lib/poste";

export function EntityRecord({ kind, id }: { kind: PosteKind; id: string }) {
  switch (kind) {
    case "hospital": return <Hospital id={id} />;
    case "field_hospital": return <FieldHospitalRecord key={id} id={id} />;
    case "unit": return <Unit id={id} />;
    case "shelter": return <Shelter id={id} />;
    case "morgue": return <Morgue id={id} />;
    case "equipment": return <ParkRecord key={id} unitId={id} />;
  }
}

/** Pas encore reçue, ou introuvable : on dit laquelle des deux. */
function Absent() {
  const loaded = useArgos((s) => s.domainLoaded);
  const m = useModules();
  return loaded ? <EmptyState carte label={m.poste.missing} /> : <Chargement />;
}

function Hospital({ id }: { id: string }) {
  const hospital = useArgos((s) => s.hospitals.find((h) => h.id === id));
  return hospital ? <HospitalRecord key={id} hospital={hospital} /> : <Absent />;
}

function Unit({ id }: { id: string }) {
  const unit = useArgos((s) => s.units.find((u) => u.id === id));
  return unit ? <UnitRecord key={id} unit={unit} /> : <Absent />;
}

function Shelter({ id }: { id: string }) {
  const shelter = useArgos((s) => s.shelters.find((x) => x.id === id));
  return shelter ? <ShelterRecord key={id} shelter={shelter} /> : <Absent />;
}

function Morgue({ id }: { id: string }) {
  const site = useArgos((s) => s.morgues.find((x) => x.id === id));
  const registry = useMortuaryRegistry();
  return site ? <MorgueRecord key={id} site={site} records={registry.records} onChanged={registry.refresh} /> : <Absent />;
}
