import { SectionLanding } from "@/components/sections/SectionLanding";
import { CapacityDashboard } from "@/components/dashboards/CapacityDashboard";

/** Accueil de la section Capacité : son tableau de bord. Les écrans suivent sous `lg`, où le menu est un tiroir. */
export default function CapacitePage() {
  return (
    <SectionLanding area="capacite">
      <CapacityDashboard />
    </SectionLanding>
  );
}
