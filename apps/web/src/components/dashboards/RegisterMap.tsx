"use client";

// ============================================================================
// IRIS — où sont les capacités : un registre à la fois
//
// Une taille ne se compare qu'entre sites de même nature : un lit et une place
// d'abri ne font pas une même bulle. L'écran montre donc un registre, et l'on
// passe de l'un à l'autre.
// ============================================================================

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { HREF, navLabel } from "@/lib/nav";
import { SHELTER_PARAM, UNIT_PARAM } from "@/lib/entites";
import { Segmented } from "@/components/ui/Segmented";
import { SPAN } from "@/components/dashboards/DashPanel";
import { SitesPanel } from "@/components/dashboards/SitesPanel";
import { useOpenIncidents } from "@/components/dashboards/parts";
import { useHospitalSites, useMorgueSites, useShelterSites, useUnitSites } from "@/components/dashboards/sites";
import type { MortuaryRecord } from "@/lib/types";

export type MapKey = "hospitals" | "shelters" | "morgue" | "opsnet";
/** Le paramètre d'adresse qui ouvre une fiche, par registre. */
const RECORD: Record<MapKey, string> = { hospitals: "hopital", shelters: SHELTER_PARAM, morgue: "site", opsnet: UNIT_PARAM };

export function RegisterMap({ kinds, records }: { kinds: readonly MapKey[]; records: readonly MortuaryRecord[] }) {
  const t = useDict();
  const d = useModules().tableaux.ov.map;
  const router = useRouter();
  const incidents = useOpenIncidents();
  const [chosen, setChosen] = useState<MapKey>(kinds[0]);
  const kind = kinds.includes(chosen) ? chosen : kinds[0];
  const sites = {
    hospitals: useHospitalSites(useArgos((s) => s.hospitals)),
    shelters: useShelterSites(useArgos((s) => s.catalog.shelters)),
    morgue: useMorgueSites(
      useArgos((s) => s.morgues),
      records,
    ),
    opsnet: useUnitSites(useArgos((s) => s.units)),
  };
  return (
    <SitesPanel
      key={kind}
      title={d.title}
      className={SPAN.third}
      sites={sites[kind]}
      sizeLabel={d.size[kind]}
      incidents={incidents}
      onOpen={(id) => router.push(`${HREF[kind]}?${RECORD[kind]}=${encodeURIComponent(id)}`)}
      height={340}
      lead={kinds.length > 1 && <Segmented<MapKey> label={d.register} value={kind} onChange={setChosen} options={kinds.map((k) => ({ value: k, label: navLabel(k, t) }))} className="max-w-full" />}
    />
  );
}
