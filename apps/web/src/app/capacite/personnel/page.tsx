"use client";

// ============================================================================
// IRIS — Capacité · Personnel (ADR 0032)
//
// Un seul endroit pour retrouver n'importe quelle personne de la station :
// le personnel des unités, des établissements de santé (médecins, infirmiers,
// techniciens…), des abris et des sites mortuaires, et les comptes de la
// plateforme. Trois volets :
//   - Recherche : saisie avec suggestions, filtres, chiffres de tête, analyse
//     de l'effectif retenu, engagement d'une sélection sur un incident ;
//   - Engagements : qui est engagé, depuis quand, quelles relèves tombent ;
//   - Comptes de la plateforme : les comptes et leur déploiement (l'écran
//     Personnel d'avant, gardé tel quel).
// La recherche est servie par `/directory/people` (`personnel:view`) ; un
// rôle qui ne la lit pas garde le volet des comptes. Le Responsable Unité ne
// voit que son unité, et l'écran le dit.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { Chargement } from "@/components/opsnet/OpsnetParts";
import { personEngagements } from "@/lib/annuaire";
import { PeopleSearchView } from "@/components/annuaire/PeopleSearchView";
import { PeopleEngagementsView } from "@/components/annuaire/PeopleEngagementsView";
import { PersonProfileModal } from "@/components/annuaire/PersonProfileModal";
import { AccountsView } from "@/components/annuaire/AccountsView";

type Volet = "search" | "engagements" | "accounts";
const PANEL = "personnel-volet";

export default function PersonnelPage() {
  const a = useModules().annuaire;
  const permissions = useArgos((s) => s.permissions);
  const loadPeople = useArgos((s) => s.loadPeople);
  const dir = useArgos((s) => s.peopleDir);
  const status = useArgos((s) => s.peopleStatus);
  const [volet, setVolet] = useState<Volet>("search");
  const [fiche, setFiche] = useState<string | null>(null);

  // La recherche est lue dès que les droits sont connus, puis se relit d'elle-même (temps réel, gestes).
  useEffect(() => {
    void loadPeople();
  }, [permissions, loadPeople]);

  const denied = status === "denied";
  // Sans la recherche, il ne reste que les comptes : on y va directement.
  const courant: Volet = denied ? "accounts" : volet;
  const engagees = dir ? personEngagements(dir.open).length : undefined;
  const relief = dir ? personEngagements(dir.open).filter((e) => e.relief).length : 0;

  const options: SegmentedOption<Volet>[] = [
    ...(denied
      ? []
      : [
          { value: "search" as const, label: a.tab_search, count: dir?.people.length },
          {
            value: "engagements" as const,
            label: (
              <span className="inline-flex items-center gap-1.5">
                {a.tab_engagements}
                {relief > 0 && <Icon path={UI_ICONS.clock} size={12} className="text-amber-700 dark:text-amber-400" />}
              </span>
            ),
            count: engagees,
          },
        ]),
    { value: "accounts", label: a.tab_accounts },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented options={options} value={courant} onChange={setVolet} label={a.tabs_label} controls={PANEL} />
        {dir?.restricted && courant !== "accounts" && (
          <p className="flex items-start gap-2 text-xs leading-snug text-fg-2 sm:ms-auto">
            <Icon path={UI_ICONS.info} size={14} className="mt-px shrink-0" />
            {a.restricted}
          </p>
        )}
      </div>

      <div id={PANEL} role="tabpanel" aria-labelledby={`${PANEL}-${courant}`} className="min-w-0">
        {courant === "accounts" && <AccountsView />}
        {courant !== "accounts" && status === "error" && !dir && <EmptyState carte label={a.error} />}
        {courant !== "accounts" && !dir && status !== "error" && <Chargement />}
        {courant === "search" && dir && <PeopleSearchView dir={dir} onOpen={setFiche} />}
        {courant === "engagements" && dir && <PeopleEngagementsView dir={dir} onOpen={setFiche} />}
      </div>

      {fiche && <PersonProfileModal key={fiche} id={fiche} onClose={() => setFiche(null)} />}
    </div>
  );
}
