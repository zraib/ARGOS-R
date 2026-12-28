"use client";

// ============================================================================
// IRIS — Capacité · Moyens et équipement (ADR 0025, 0032)
//
// Tout ce que la station peut faire partir sur un incident, et ce qui est
// déjà parti. Le même bandeau que les réseaux d'entités, puis les onglets :
//   « Tableau de bord »  disponibilité des véhicules, stock face aux seuils,
//                    mouvements de la semaine, moyens partis par incident ;
//   « Recherche »    véhicules de toutes les entités et matériel de tous les
//                    parcs, cherchés d'une saisie, filtrés, comptés, engagés ;
//   « Catalogue », « Alertes », « Mouvements »  l'inventaire des parcs et son
//                    journal (entrées, sorties, transferts, corrections) ;
//   « Engagements »  les véhicules et le matériel sortis, les plus anciens
//                    d'abord, à relever ou à libérer.
// Les traceurs GPS (position des véhicules suivis) s'ouvrent d'ici.
//
// `?vue=` ouvre un onglet (`search`, `catalog`, `alerts`, `movements`,
// `engagements` ; sans lui, le tableau de bord) et `?q=` pré-remplit la
// recherche de l'inventaire ; l'adresse suit l'onglet choisi, pour qu'un lien
// ou un rechargement y ramène.
// ============================================================================

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { hasPermission } from "@/lib/permissions";
import { Icon } from "@/components/ui/Icon";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { NAV_ICONS } from "@/lib/icons";
import { NO_ENGAGEMENTS_FILTER, NO_MATERIEL_FILTER, meansKpis, openMeansEngagements, type MaterielFilter } from "@/lib/materiel";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { MeansDirectoryView } from "@/lib/registres";
import { fleetHealth } from "@/lib/dashboards/moyens";
import { ConsoleBand } from "@/components/console";
import { EmptyState } from "@/components/ui/EmptyState";
import { Chargement } from "@/components/opsnet/OpsnetParts";
import { MoyensDashboard } from "@/components/dashboards/MoyensDashboard";
import { useView } from "@/components/dashboards/useView";
import { MeansSearchTab } from "@/components/materiel/MeansSearchTab";
import { MeansEngagementsTab } from "@/components/materiel/MeansEngagementsTab";
import { Inventaire } from "./_parts/Inventaire";

const VUES = ["tableau", "search", "catalog", "alerts", "movements", "engagements"] as const;
type Vue = (typeof VUES)[number];
const PANEL = "moyens-vue";

export default function MoyensPage() {
  return (
    <Suspense fallback={null}>
      <Moyens />
    </Suspense>
  );
}

function Moyens() {
  const m = useModules();
  const d = m.materiel;
  const c = m.capacite;
  const params = useSearchParams();
  const catalog = useArgos((s) => s.catalog);
  const board = useArgos((s) => s.inventoryBoard);
  const meansDir = useArgos((s) => s.meansDir);
  const loadInventory = useArgos((s) => s.loadInventory);
  const loadMeans = useArgos((s) => s.loadMeans);
  const permissions = useArgos((s) => s.permissions);
  const meansStatus = useArgos((s) => s.meansStatus);
  const [vue, setVue] = useView<Vue>(VUES, "tableau");
  // Le filtre de la recherche, tenu ici : le bandeau et le tableau de bord l'ouvrent dessus.
  const [filtre, setFiltre] = useState<MaterielFilter>(NO_MATERIEL_FILTER);
  const [q, setQ] = useState(params.get("q") ?? "");

  // Le journal et la recherche des moyens se lisent dès que les droits sont
  // connus (les compteurs des onglets en dépendent) ; le flux temps réel les tient à jour.
  useEffect(() => {
    void loadInventory();
    void loadMeans();
  }, [loadInventory, loadMeans, permissions]);

  const equipment = catalog.equipment;
  const alerts = equipment.filter((e) => e.stock < e.threshold).length;
  const engaged = useMemo(() => (meansDir ? openMeansEngagements(meansDir.open, NO_ENGAGEMENTS_FILTER).length : undefined), [meansDir]);
  const options: SegmentedOption<Vue>[] = [
    { value: "tableau", label: m.tableaux.tab },
    { value: "search", label: d.tab_search },
    { value: "catalog", label: m.equip.tab_catalog, count: equipment.length },
    { value: "alerts", label: c.equip.tab_alerts, count: alerts },
    { value: "movements", label: m.equip.tab_movements, count: board?.movements.length },
    { value: "engagements", label: d.tab_engagements, count: engaged },
  ];
  // Les traceurs GPS s'ouvrent aussi d'ici, si le compte les lit.
  const traceurs = hasPermission(permissions, "tracking:view");
  // L'adresse garde l'onglet, et l'article cherché quand on y saute.
  const choisir = (v: Vue, article?: string) => setVue(v, { q: article ?? null });
  const chercher = (f: MaterielFilter) => {
    setFiltre(f);
    choisir("search");
  };
  const versMouvements = (itemId: string) => {
    setQ(itemId);
    choisir("movements", itemId);
  };

  return (
    <div className="flex flex-col gap-4">
      {meansDir && <Bandeau dir={meansDir} actif={vue === "search" ? filtre.status : "all"} onStatus={(status) => chercher({ ...NO_MATERIEL_FILTER, scope: status === "all" ? "all" : "vehicles", status })} />}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={options} value={vue} onChange={(v) => choisir(v)} label={d.views} controls={PANEL} className="max-w-full" />
        {traceurs && (
          <Link href="/capacite/traceurs" className="btn-discret shrink-0 text-sm max-lg:min-h-[44px] sm:ms-auto" aria-label={d.trackers_label}>
            <Icon path={NAV_ICONS.trackers} size={15} />
            {d.trackers}
          </Link>
        )}
      </div>

      <div id={PANEL} role="tabpanel" aria-labelledby={`${PANEL}-${vue}`} className="flex flex-col gap-4">
        {vue === "tableau" &&
          (meansDir ? (
            <MoyensDashboard dir={meansDir} onKind={(kind) => chercher({ ...NO_MATERIEL_FILTER, scope: "vehicles", kind })} onMovements={versMouvements} />
          ) : meansStatus === "denied" || meansStatus === "error" ? (
            <EmptyState carte label={meansStatus === "denied" ? d.denied : d.error} />
          ) : (
            <Chargement />
          ))}
        {vue === "search" && <MeansSearchTab filter={filtre} onFilter={setFiltre} onMovements={versMouvements} />}
        {(vue === "catalog" || vue === "alerts" || vue === "movements") && <Inventaire vue={vue} q={q} setQ={setQ} />}
        {vue === "engagements" && <MeansEngagementsTab onMovements={versMouvements} />}
      </div>
    </div>
  );
}

/** Le bandeau du registre : le parc et les stocks en chiffres, et le rail des états, qui ouvre la recherche filtrée. */
function Bandeau({ dir, actif, onStatus }: { dir: MeansDirectoryView; actif: MaterielFilter["status"]; onStatus: (status: MaterielFilter["status"]) => void }) {
  const m = useModules();
  const d = m.materiel;
  const e = m.tableaux.me;
  const { n, pct } = useFormat();
  const k = meansKpis(dir.vehicles, dir.stock, dir.open);
  const rate = fleetHealth(dir.vehicles).rate;
  const nb = (status: string) => dir.vehicles.filter((v) => v.status === status).length;
  return (
    <ConsoleBand
      eyebrow={`${e.band} · ${tpl(e.parks, { n: n(k.stockLines) })}`}
      caption={rate === null ? undefined : tpl(e.caption, { n: n(k.free), p: pct(rate) })}
      format={n}
      metrics={[
        { key: "vehicles", label: d.kpi_vehicles, value: n(k.vehicles) },
        { key: "free", label: d.kpi_free, value: n(k.free), sub: d.kpi_free_sub, signal: k.free > 0 ? "ok" : "crit" },
        { key: "engaged", label: d.kpi_engaged, value: n(k.engaged), sub: d.kpi_engaged_sub, signal: k.engaged > 0 ? "info" : undefined },
        { key: "low", label: d.kpi_low, value: n(k.lowLines), sub: tpl(d.kpi_low_sub, { n: n(k.stockLines) }), signal: k.lowLines > 0 ? "crit" : undefined },
        { key: "attention", label: d.kpi_attention, value: n(k.attention), sub: d.kpi_attention_sub, signal: k.attention > 0 ? "warn" : undefined },
      ]}
      rail={[
        { key: "free", label: d.kpi_free, value: k.free, signal: "ok" },
        { key: "engaged", label: d.status.engaged, value: k.engaged, signal: "info" },
        { key: "maintenance", label: d.status.maintenance, value: nb("maintenance"), signal: "warn" },
        { key: "out_of_service", label: d.status.out_of_service, value: nb("out_of_service"), signal: "crit" },
      ]}
      railLabel={e.rail}
      activeSegment={actif === "all" ? null : actif}
      onSegment={(key) => onStatus((key as MaterielFilter["status"] | null) ?? "all")}
    />
  );
}
