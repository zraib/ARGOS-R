"use client";

import { SectionLanding } from "@/components/sections/SectionLanding";
import { IncidentMosaic } from "@/components/incidents/mosaic/IncidentMosaic";

// L'accueil de la section EST la mosaïque des incidents : pas d'en-tête de
// section, toute la hauteur va aux incidents. Les autres écrans de la section
// restent listés dessous, par groupes, comme dans le menu.
export default function OperationsPage() {
  return (
    <SectionLanding area="operations" header={false}>
      <IncidentMosaic />
    </SectionLanding>
  );
}
