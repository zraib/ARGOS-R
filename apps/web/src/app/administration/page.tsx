"use client";

import { useDict, useModules } from "@/lib/store";
import { SectionLanding } from "@/components/sections/SectionLanding";
import { areaDef, areaLabel, itemVisible } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { AccessNotice } from "@/app/administration/_parts/AdminUI";
import { AdminOverview } from "@/app/administration/_parts/AdminOverview";

/**
 * Accueil de l'administration : l'état des comptes et de la station d'un coup
 * d'œil, puis les écrans de la section. Réservé aux rôles que la navigation y
 * admet — l'API refuse de toute façon les autres.
 */
export default function AdministrationPage() {
  const t = useDict();
  const a = useModules().admin;
  const ctx = useNavContext();
  if (!itemVisible(areaDef("admin").home, ctx)) return <AccessNotice title={areaLabel("admin", t)} text={a.ov_access} />;
  return (
    <SectionLanding area="admin">
      <AdminOverview />
    </SectionLanding>
  );
}
