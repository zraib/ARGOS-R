"use client";

// ============================================================================
// IRIS — Capacité · Moyens et équipement (ADR 0025, 0032)
//
// Tout ce que la station peut faire partir sur un incident, et ce qui est
// déjà parti :
//   « Recherche »    véhicules de toutes les entités et matériel de tous les
//                    parcs, cherchés d'une saisie, filtrés, comptés, engagés ;
//   « Catalogue », « Alertes », « Mouvements »  l'inventaire des parcs et son
//                    journal (entrées, sorties, transferts, corrections) ;
//   « Engagements »  les véhicules et le matériel sortis, les plus anciens
//                    d'abord, à relever ou à libérer.
// Les traceurs GPS (position des véhicules suivis) s'ouvrent d'ici.
//
// `?vue=` ouvre une vue (`search`, `catalog`, `alerts`, `movements`,
// `engagements`) et `?q=` y pré-remplit la recherche de l'inventaire ; l'adresse
// suit l'onglet choisi, pour qu'un lien ou un rechargement y ramène.
// ============================================================================

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { hasPermission } from "@/lib/permissions";
import { Icon } from "@/components/ui/Icon";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { NAV_ICONS } from "@/lib/icons";
import { NO_ENGAGEMENTS_FILTER, openMeansEngagements } from "@/lib/materiel";
import { MeansSearchTab } from "@/components/materiel/MeansSearchTab";
import { MeansEngagementsTab } from "@/components/materiel/MeansEngagementsTab";
import { Inventaire } from "./_parts/Inventaire";

type Vue = "search" | "catalog" | "alerts" | "movements" | "engagements";
const VUES: readonly Vue[] = ["search", "catalog", "alerts", "movements", "engagements"];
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
  const depart = params.get("vue");
  const [vue, setVue] = useState<Vue>(VUES.includes(depart as Vue) ? (depart as Vue) : "search");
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
    { value: "search", label: d.tab_search },
    { value: "catalog", label: m.equip.tab_catalog, count: equipment.length },
    { value: "alerts", label: c.equip.tab_alerts, count: alerts },
    { value: "movements", label: m.equip.tab_movements, count: board?.movements.length },
    { value: "engagements", label: d.tab_engagements, count: engaged },
  ];
  // Les traceurs GPS s'ouvrent aussi d'ici, si le compte les lit.
  const traceurs = hasPermission(permissions, "tracking:view");
  // L'adresse garde l'onglet (et l'article cherché quand on y saute) sans
  // recharger la page.
  const choisir = (v: Vue, article?: string) => {
    setVue(v);
    const p = new URLSearchParams(window.location.search);
    p.set("vue", v);
    if (article) p.set("q", article);
    else p.delete("q");
    window.history.replaceState(null, "", `?${p.toString()}`);
  };
  const versMouvements = (itemId: string) => {
    setQ(itemId);
    choisir("movements", itemId);
  };

  return (
    <div className="flex flex-col gap-4">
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
        {vue === "search" && <MeansSearchTab onMovements={versMouvements} />}
        {(vue === "catalog" || vue === "alerts" || vue === "movements") && <Inventaire vue={vue} q={q} setQ={setQ} />}
        {vue === "engagements" && <MeansEngagementsTab onMovements={versMouvements} />}
      </div>
    </div>
  );
}
