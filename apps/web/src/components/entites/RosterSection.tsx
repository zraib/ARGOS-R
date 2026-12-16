"use client";

// ============================================================================
// IRIS — « Personnel et véhicules » sur le tableau de bord d'un responsable
//
// Le Responsable Unité et le Responsable Abri tiennent la liste nominative et
// le parc de LEUR entité depuis « Ma responsabilité » : les mêmes volets que
// la fiche d'Opsnet ou d'Abris, cantonnés par le serveur à leur entité. La
// supervision, qui ouvre ce tableau de bord pour une entité choisie, voit ce
// que sa matrice lui laisse lire.
// ============================================================================

import { useModules } from "@/lib/store";
import { Section } from "@/components/responsibility/Shared";
import { HolderTabs } from "@/components/entites/HolderTabs";
import type { HolderKind } from "@/lib/roster";

export function RosterSection({ kind, id }: { kind: HolderKind; id: string }) {
  const e = useModules().entites;
  return (
    <Section title={e.resp_roster}>
      <p className="text-xs leading-snug text-fg-3">{e.resp_roster_hint}</p>
      <HolderTabs kind={kind} id={id} only={["pers", "veh", "eng"]} />
    </Section>
  );
}
