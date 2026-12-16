"use client";

// ============================================================================
// IRIS — véhicules d'un établissement ou d'un site : la flotte inscrite
// (immatriculée, avec son état) et, pour un établissement, la flotte
// DÉCLARÉE sur sa fiche (ambulances, hélicoptères). Les deux ne se confondent
// pas : la déclaration est un nombre tenu par l'établissement, la liste est
// celle des véhicules que la plateforme peut engager.
// ============================================================================

import { useArgos, useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import { fleetOf } from "@/lib/soins";
import { Chiffre } from "@/components/soins/StaffingSummary";
import type { Hospital } from "@/lib/types";

export function FleetSummary({ hospital }: { hospital?: Hospital }) {
  const s = useModules().soins;
  const { n } = useFormat();
  const view = useArgos((st) => st.holderVehicles);
  const f = view ? fleetOf(view.vehicles) : null;
  return (
    <div className="flex flex-col gap-3">
      {f && (
        <section className="flex flex-col gap-2">
          <h3 className="surtitre">{s.fleet_title}</h3>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Chiffre label={s.k_vehicles} value={n(f.total)} />
            <Chiffre label={s.k_free} value={n(f.free)} />
            <Chiffre label={s.k_engaged} value={n(f.engaged)} />
            <Chiffre label={s.k_down} value={n(f.down)} />
          </dl>
        </section>
      )}
      {hospital && (
        <section className="flex flex-col gap-2">
          <h3 className="surtitre">{s.declared_title}</h3>
          <dl className="grid grid-cols-2 gap-2 sm:max-w-md">
            <Chiffre label={s.declared_amb} value={n(hospital.amb)} />
            <Chiffre label={s.declared_heli} value={n(hospital.heli)} />
          </dl>
        </section>
      )}
    </div>
  );
}
