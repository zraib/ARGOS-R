"use client";

// ============================================================================
// « Ma responsabilité » — tableau de bord de l'entité dont le compte a la charge
//
// Aiguillage pur : l'entité est résolue depuis la portée ABAC servie par l'API
// à la connexion, puis la vue de la nature correspondante est rendue.
// Route jumelle : /ma-responsabilite/gestion (édition).
// Vue de supervision (superadmin) : /capacite/supervision.
// ============================================================================

import { useResponsibility } from "@/lib/responsibility";
import { OrdersInbox } from "@/components/missions/OrdersInbox";
import { RequestResource } from "@/components/missions/RequestResource";
import { SitrepForm } from "@/components/missions/SitrepForm";
import { NoResponsibility } from "@/components/responsibility/Shared";
import { HospitalDashboard } from "@/components/responsibility/HospitalViews";
import { FieldHospitalDashboard } from "@/components/responsibility/FieldHospitalViews";
import { UnitDashboard } from "@/components/responsibility/UnitViews";
import { ShelterDashboard } from "@/components/responsibility/ShelterViews";
import { MorgueDashboard } from "@/components/responsibility/MorgueViews";
import { EquipmentPark } from "@/components/responsibility/EquipmentViews";

export default function MaResponsabilitePage() {
  const { kind, entityId } = useResponsibility();

  if (!kind) return <NoResponsibility />;
  if (!entityId) return <NoResponsibility unassigned />;

  // L'identité de l'entité d'abord (qui, dans quel état, quel retard), puis ce
  // qui attend un geste — ordres, demande, compte rendu — AVANT les chiffres
  // qui informent (ADR 0007, lot P1-b).
  const todo = (
    <>
      <OrdersInbox />
      {/* Le sens montant : demander un moyen depuis son entité (lot P2-a). */}
      <RequestResource entityLabel={entityId} />
      {/* Le battement : rendre compte à la cadence du niveau d'alerte (P3-b). */}
      {kind !== "equipment" && kind !== "field_hospital" && <SitrepForm entityKind={kind} entityId={entityId} />}
    </>
  );

  switch (kind) {
    case "hospital": return <HospitalDashboard hid={entityId}>{todo}</HospitalDashboard>;
    case "field_hospital": return <FieldHospitalDashboard fid={entityId}>{todo}</FieldHospitalDashboard>;
    case "unit": return <UnitDashboard uid={entityId}>{todo}</UnitDashboard>;
    case "shelter": return <ShelterDashboard sid={entityId}>{todo}</ShelterDashboard>;
    case "morgue": return <MorgueDashboard mid={entityId}>{todo}</MorgueDashboard>;
    // Le parc n'a pas de tableau de bord distinct (non demandé) : la gestion
    // fait office de vue d'ensemble.
    case "equipment": return <EquipmentPark unitId={entityId}>{todo}</EquipmentPark>;
    default: return <NoResponsibility />;
  }
}
