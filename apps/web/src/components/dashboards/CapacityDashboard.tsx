"use client";

// ============================================================================
// IRIS — tableau de bord de la section Capacité
//
// L'accueil répond, de haut en bas, à ce qu'un état-major demande : la chaîne
// de prise en charge tient-elle ? comment évolue l'occupation et qu'est-ce qui
// appelle une décision ? où reste-t-il de la capacité ? que tient chaque
// registre, et qui est parti où ?
//
// Chaque panneau ne lit que les registres que le compte voit ; sans eux, il ne
// s'affiche pas. Les calculs sont dans `lib/dashboards/synthese.ts`.
// ============================================================================

import { useEffect, useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { itemVisible, navItem, type NavKey } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { mayRead } from "@/lib/permissions";
import { Chargement } from "@/components/opsnet/OpsnetParts";
import { DashGrid, DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { TrendPanel } from "@/components/dashboards/TrendPanel";
import { CareChainChoice } from "@/components/care-chain/CareChainChoice";
import { EngagementFlowPanel } from "@/components/dashboards/EngagementFlowPanel";
import { AlertsPanel } from "@/components/dashboards/AlertsPanel";
import { RegistersPanel } from "@/components/dashboards/RegistersPanel";
import { RegionMatrix } from "@/components/dashboards/RegionMatrix";
import { RegisterMap, type MapKey } from "@/components/dashboards/RegisterMap";
import { useCapacityHistory } from "@/components/dashboards/useCapacityHistory";
import { useMortuaryRegistry } from "@/components/dashboards/useMortuaryRegistry";
import { useRegistres } from "@/components/dashboards/useRegistres";
import { occupancyChanges, occupancySeries } from "@/components/dashboards/occupancy";
import { useDelta, useLoadThresholds } from "@/components/dashboards/parts";
import type { LoadKey } from "@/lib/dashboards/history";
import { capacityAlerts, careChain, regionCapacity, type AlertInput, type AlertKind, type LinkKey } from "@/lib/dashboards/synthese";

const LINK_NAV: Record<LinkKey, NavKey> = { rescue: "opsnet", evac: "equip", field: "hospitals", beds: "hospitals", icu: "hospitals", shelter: "shelters", morgue: "morgue" };

/** Où se traite chaque alerte : le registre, et l'onglet où le geste se fait. */
const ALERT_NAV: Record<AlertKind, { nav: NavKey; view?: string }> = {
  hospitals_full: { nav: "hospitals", view: "reseau" },
  icu_region: { nav: "hospitals" },
  shelter_supplies: { nav: "shelters" },
  shelter_full: { nav: "shelters", view: "reseau" },
  shelter_staff: { nav: "shelters" },
  morgue_full: { nav: "morgue", view: "reseau" },
  morgue_pending: { nav: "morgue", view: "corps" },
  capability_gap: { nav: "opsnet" },
  relief_due: { nav: "personnel", view: "engagements" },
  stock_critical: { nav: "equip", view: "alerts" },
  stock_low: { nav: "equip", view: "alerts" },
  fleet_down: { nav: "equip" },
};

const TREND_KEYS: readonly LoadKey[] = ["beds", "icu", "shelters", "morgues"];

export function CapacityDashboard() {
  const m = useModules();
  const d = m.tableaux;
  const ov = d.ov;
  const { n, pct } = useFormat();
  const delta = useDelta();
  const ctx = useNavContext();
  const loaded = useArgos((s) => s.domainLoaded);
  const permissions = useArgos((s) => s.permissions);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const fields = useArgos((s) => s.fieldHosps);
  const morgues = useArgos((s) => s.morgues);
  const shelters = useArgos((s) => s.catalog.shelters);
  const cities = useArgos((s) => s.cities);
  const peopleDir = useArgos((s) => s.peopleDir);
  const meansDir = useArgos((s) => s.meansDir);
  const board = useArgos((s) => s.engagementsBoard);
  const loadPeople = useArgos((s) => s.loadPeople);
  const loadMeans = useArgos((s) => s.loadMeans);
  const loadEngagements = useArgos((s) => s.loadEngagements);
  const thresholds = useLoadThresholds();

  // Les recherches et le registre des engagements, chacun seulement si le rôle
  // le lit ; ensuite le flux temps réel les tient à jour.
  const readsBoard = permissions !== null && mayRead(permissions, "assignments:view");
  const readsBodies = permissions !== null && mayRead(permissions, "morgue:view");
  useEffect(() => {
    void loadPeople();
    void loadMeans();
    if (readsBoard) void loadEngagements();
  }, [permissions, readsBoard, loadPeople, loadMeans, loadEngagements]);
  const registry = useMortuaryRegistry(readsBodies);
  const records = registry.loaded && !registry.failed ? registry.records : null;

  const href = (key: NavKey, view?: string): string | null => {
    const it = navItem(key);
    return it && itemVisible(it, ctx) ? `${it.href}${view ? `?vue=${view}` : ""}` : null;
  };
  const [seesUnits, seesHospitals, seesShelters, seesMorgues] = (["opsnet", "hospitals", "shelters", "morgue"] as const).map((k) => href(k) !== null);

  const input = useMemo<AlertInput>(
    () => ({
      units: seesUnits ? units : null,
      hospitals: seesHospitals ? hospitals : null,
      fields: seesHospitals ? fields : null,
      shelters: seesShelters ? shelters : null,
      morgues: seesMorgues ? morgues : null,
      records,
      vehicles: meansDir?.vehicles ?? null,
      stock: meansDir?.stock ?? null,
      people: peopleDir?.people ?? null,
      engagements: board?.open ?? null,
    }),
    [seesUnits, seesHospitals, seesShelters, seesMorgues, units, hospitals, fields, shelters, morgues, records, meansDir, peopleDir, board],
  );
  const chain = useMemo(() => careChain(input), [input]);
  const alerts = useMemo(() => capacityAlerts(input), [input]);
  const regions = useMemo(() => regionCapacity(input, cities), [input, cities]);

  const { data: week } = useCapacityHistory(168);
  const registres = useRegistres(records)
    .map((registre) => ({ registre, href: href(registre.nav) }))
    // Sans accès à l'écran ET sans donnée, rien ne distingue « rien de déclaré »
    // de « rien de lisible pour ce rôle » : la ligne se tait plutôt que de
    // trancher à tort.
    .filter(({ registre, href: h }) => h !== null || registre.mesure !== null);

  if (registres.length === 0) return null;
  const rienDeclare = loaded && registres.every(({ registre }) => registre.mesure === null);
  if (rienDeclare) return <p className="max-w-2xl text-[13px] leading-relaxed text-fg-2">{m.capacite.overview.nothing}</p>;
  if (!loaded) return <Chargement />;

  const capLabels: Record<LoadKey, string> = ov.trend;
  const kinds = [seesHospitals && "hospitals", seesShelters && "shelters", seesMorgues && "morgue", seesUnits && "opsnet"].filter((k): k is MapKey => !!k);
  const loads = regions.some((r) => r.bedsPct !== null);
  // Un responsable d'unité ne lit aucune capacité d'accueil : la courbe n'aurait rien à tracer.
  const receives = seesHospitals || seesShelters || seesMorgues;
  // Une seule région ne se compare à rien.
  const compares = regions.length > 1;

  return (
    <DashGrid>
      <CareChainChoice chain={chain} hrefOf={(key) => href(LINK_NAV[key])} />

      {receives && (
        <TrendPanel
          title={ov.trend.title}
          className={SPAN.wide}
          unit="pct"
          thresholds={thresholds}
          series={(r) => occupancySeries(r, TREND_KEYS, capLabels)}
          insight={(r) => {
            const list = occupancyChanges(r, TREND_KEYS).map((c) => `${capLabels[c.key]} ${delta(c.points, "points")}`);
            return list.length > 0 && tpl(d.since_day, { list: list.join(", ") });
          }}
          height={280}
        />
      )}
      <AlertsPanel className={receives ? undefined : SPAN.full} alerts={alerts} hrefOf={(kind) => href(ALERT_NAV[kind].nav, ALERT_NAV[kind].view)} />

      <RegistersPanel rows={registres} readings={week?.readings ?? []} loading={!loaded} />
      {kinds.length > 0 && <RegisterMap kinds={kinds} records={records ?? []} />}

      {compares && (
        <DashPanel title={ov.regions.title} className={board ? SPAN.large : SPAN.full} insight={loads && tpl(ov.regions.insight, { region: regions[0].region, p: pct(regions[0].bedsPct ?? 0) })}>
          <RegionMatrix regions={regions} />
        </DashPanel>
      )}
      {board && (
        <EngagementFlowPanel
          title={ov.flow.title}
          className={compares ? SPAN.small : SPAN.full}
          open={board.open}
          insight={(a, k) => tpl(ov.flow.insight, { n: n(a), k: n(k) })}
          empty={ov.flow.empty}
        />
      )}
    </DashGrid>
  );
}
