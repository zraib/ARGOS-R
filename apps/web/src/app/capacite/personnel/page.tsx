"use client";

// ============================================================================
// IRIS — Capacité · Personnel (ADR 0032)
//
// Un seul endroit pour retrouver n'importe quelle personne de la station :
// le personnel des unités, des établissements de santé (médecins, infirmiers,
// techniciens…), des abris et des sites mortuaires, et les comptes de la
// plateforme. Le même bandeau que les réseaux d'entités, puis quatre onglets,
// tenus dans l'adresse (`?vue=`) :
//   - Tableau de bord : équipes que l'on peut former, disponibilité dans le
//     temps, relèves à venir, métiers par entité ;
//   - Recherche : saisie avec suggestions, filtres, analyse de l'effectif
//     retenu, engagement d'une sélection sur un incident ;
//   - Engagements : qui est engagé, depuis quand, quelles relèves tombent ;
//   - Comptes de la plateforme : les comptes et leur déploiement (l'écran
//     Personnel d'avant, gardé tel quel).
// La recherche est servie par `/directory/people` (`personnel:view`) ; un
// rôle qui ne la lit pas garde le volet des comptes. Le Responsable Unité ne
// voit que son unité, et l'écran le dit.
// ============================================================================

import { Suspense, useEffect, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { Chargement } from "@/components/opsnet/OpsnetParts";
import { holdersWithPeople, peopleKpis, personEngagements } from "@/lib/annuaire";
import { NO_PEOPLE_FILTER, filterPeople, type PeopleDirectoryView, type PeopleFilter } from "@/lib/registres";
import { ConsoleBand } from "@/components/console";
import { PersonnelDashboard } from "@/components/dashboards/PersonnelDashboard";
import { useView } from "@/components/dashboards/useView";
import { PeopleSearchView } from "@/components/annuaire/PeopleSearchView";
import { PeopleEngagementsView } from "@/components/annuaire/PeopleEngagementsView";
import { PersonProfileModal } from "@/components/annuaire/PersonProfileModal";
import { AccountsView } from "@/components/annuaire/AccountsView";

const VOLETS = ["tableau", "search", "engagements", "accounts"] as const;
type Volet = (typeof VOLETS)[number];
const PANEL = "personnel-volet";

export default function PersonnelPage() {
  // L'adresse porte l'onglet : sa lecture attend le rendu client.
  return (
    <Suspense fallback={null}>
      <Personnel />
    </Suspense>
  );
}

function Personnel() {
  const { annuaire: a, tableaux } = useModules();
  const permissions = useArgos((s) => s.permissions);
  const loadPeople = useArgos((s) => s.loadPeople);
  const dir = useArgos((s) => s.peopleDir);
  const status = useArgos((s) => s.peopleStatus);
  const loadMeans = useArgos((s) => s.loadMeans);
  const [volet, setVolet] = useView<Volet>(VOLETS, "tableau");
  // Le filtre de la recherche, tenu ici : le bandeau et le tableau de bord l'ouvrent dessus.
  const [filtre, setFiltre] = useState<PeopleFilter>(NO_PEOPLE_FILTER);
  const chercher = (f: PeopleFilter) => {
    setFiltre(f);
    setVolet("search");
  };
  const [fiche, setFiche] = useState<string | null>(null);

  // La recherche est lue dès que les droits sont connus, puis se relit d'elle-même (temps réel, gestes).
  useEffect(() => {
    void loadPeople();
    void loadMeans();
  }, [permissions, loadPeople, loadMeans]);

  const denied = status === "denied";
  // Sans la recherche, il ne reste que les comptes : on y va directement.
  const courant: Volet = denied ? "accounts" : volet;
  const engagees = dir ? personEngagements(dir.open).length : undefined;
  const relief = dir ? personEngagements(dir.open).filter((e) => e.relief).length : 0;

  const options: SegmentedOption<Volet>[] = [
    ...(denied
      ? []
      : [
          { value: "tableau" as const, label: tableaux.tab },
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
      {dir && !denied && <Bandeau dir={dir} actif={courant === "search" ? filtre.status : "all"} onStatus={(status) => chercher({ ...NO_PEOPLE_FILTER, status })} />}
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
        {courant === "tableau" && dir && <PersonnelDashboard dir={dir} onFind={chercher} />}
        {courant === "search" && dir && <PeopleSearchView dir={dir} filter={filtre} onFilter={setFiltre} onOpen={setFiche} />}
        {courant === "engagements" && dir && <PeopleEngagementsView dir={dir} onOpen={setFiche} />}
      </div>

      {fiche && <PersonProfileModal key={fiche} id={fiche} onClose={() => setFiche(null)} />}
    </div>
  );
}

/** Le bandeau du registre : les chiffres qui décident d'un engagement, et le rail des disponibilités, qui ouvre la recherche filtrée. */
function Bandeau({ dir, actif, onStatus }: { dir: PeopleDirectoryView; actif: PeopleFilter["status"]; onStatus: (status: PeopleFilter["status"]) => void }) {
  const { annuaire: a, tableaux } = useModules();
  const p = tableaux.pe;
  const { n, pct } = useFormat();
  const kpi = useMemo(() => peopleKpis(dir.people, dir.open), [dir]);
  const holders = useMemo(() => holdersWithPeople(dir.people).length, [dir.people]);
  const share = kpi.total > 0 ? Math.round((100 * kpi.free) / kpi.total) : 0;
  // Déployées sans engagement au registre : elles ne sont ni libres ni engagées, le rail les compte à part.
  const horsRegistre = dir.people.filter((x) => x.status === "deployed" && !x.engagement).length;
  const nb = (status: PeopleFilter["status"]) => filterPeople(dir.people, { ...NO_PEOPLE_FILTER, status }).length;
  return (
    <ConsoleBand
      eyebrow={`${p.band} · ${tpl(p.band_holders, { n: n(holders) })}`}
      caption={kpi.total > 0 ? tpl(p.caption, { n: n(kpi.free), p: pct(share) }) : undefined}
      format={n}
      metrics={[
        { key: "people", label: a.kpi_people, value: n(kpi.total) },
        { key: "free", label: a.kpi_free, value: n(kpi.free), sub: tpl(a.kpi_free_sub, { p: pct(share) }), signal: share >= 40 ? "ok" : share >= 15 ? "warn" : "crit" },
        { key: "engaged", label: a.kpi_engaged, value: n(kpi.engaged), sub: kpi.stale > 0 ? tpl(a.kpi_engaged_sub, { n: n(kpi.stale) }) : undefined, signal: kpi.engaged > 0 ? "info" : undefined },
        { key: "relief", label: a.kpi_relief, value: n(kpi.relief), sub: tpl(a.kpi_relief_sub, { h: n(dir.reliefHours) }), signal: kpi.relief > 0 ? "warn" : undefined },
        { key: "scarce", label: a.kpi_scarce, value: n(kpi.exhausted), sub: a.kpi_scarce_sub, signal: kpi.exhausted > 0 ? "crit" : undefined },
      ]}
      rail={[
        { key: "free", label: a.status.free, value: nb("free"), signal: "ok" },
        { key: "engaged", label: a.status.engaged, value: nb("engaged"), signal: "info" },
        ...(horsRegistre > 0 ? [{ key: "deployed", label: a.status.deployed, value: horsRegistre, signal: "high" as const }] : []),
        { key: "rest", label: a.status.rest, value: nb("rest"), signal: "warn" },
        { key: "unavailable", label: a.status.unavailable, value: nb("unavailable"), signal: "idle" },
      ]}
      railLabel={p.rail}
      activeSegment={actif === "all" ? null : actif}
      onSegment={(key) => onStatus((key as PeopleFilter["status"] | null) ?? "all")}
    />
  );
}
