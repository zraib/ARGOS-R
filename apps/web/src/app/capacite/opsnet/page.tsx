"use client";

import { useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { StatTile } from "@/components/ui/StatTile";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { NAV_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { AddUnitModal, AddShelterModal } from "@/components/org/AddEntityModals";
import {
  Anneau,
  Approvisionnement,
  Composition,
  DispoUnites,
  PreparationUnites,
  SaturationAbris,
} from "@/components/opsnet/OpsnetCharts";
import { OpsnetAffecteurIA } from "@/components/opsnet/OpsnetAffecteurIA";
import { ShelterDetailModal, UnitDetailModal } from "@/components/opsnet/OpsnetDetails";
import {
  Alerte,
  Chargement,
  Compteur,
  ETAT_TEINTE,
  GRILLE_CARTES,
  Recherche,
  ShelterCard,
  UnitCard,
  etatSaturation,
} from "@/components/opsnet/OpsnetParts";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Shelter } from "@/lib/data/modules";
import type { Unit } from "@/lib/types";

// ============================================================================
// OPSnet — réseau opérationnel (unités + abris)
//
// PENDANT D'HOSPINET, PAS SA COPIE. Hospinet tient le réseau de SOIN : des
// établissements, des lits, un plateau technique. OPSnet tient le réseau
// D'ACTION et D'ACCUEIL : les unités qu'on engage et les abris où l'on héberge.
// Les deux se lisent de la même façon — vue d'ensemble, graphes, affecteur,
// création — parce qu'un état-major ne doit pas réapprendre un écran par
// famille de moyens. Mais les grandeurs diffèrent, et les colonnes aussi : une
// unité a une préparation, pas un taux d'occupation ; un abri a un
// approvisionnement, pas une garde.
//
// CE QUE L'ÉCRAN NE FAIT PAS. Il n'affecte rien tout seul. L'affecteur CLASSE
// et montre pourquoi ; l'engagement reste un acte de commandement, tracé par le
// module de déploiement (lot V-2).
// ============================================================================

// L'affecteur n'est pas un onglet : c'est un OUTIL qu'on ouvre par-dessus
// l'écran, comme dans Hospinet. Un onglet en ferait une quatrième vue à
// parcourir ; une modale en fait un geste, et rend l'écran au dispositif dès
// qu'on la referme.
type Onglet = "vue" | "units" | "shelters";

/** Une unité répond à la recherche par son nom, sa ville ou son commandant. */
const correspond = (u: Unit, motif: string): boolean => `${u.nom} ${u.ville} ${u.cmdt}`.toLocaleLowerCase("fr").includes(motif);

export default function OpsnetPage() {
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const { n, pct } = useFormat();
  const units = useArgos((s) => s.units);
  const shelters = useArgos((s) => s.catalog.shelters);
  const loaded = useArgos((s) => s.domainLoaded);

  const [onglet, setOnglet] = useState<Onglet>("vue");
  const [ajoutUnite, setAjoutUnite] = useState(false);
  const [ajoutAbri, setAjoutAbri] = useState(false);
  const [detailU, setDetailU] = useState<Unit | null>(null);
  const [detailA, setDetailA] = useState<Shelter | null>(null);
  const [affecteurOpen, setAffecteurOpen] = useState(false);
  const [q, setQ] = useState("");

  const kpi = useMemo(() => {
    const eff = units.reduce((s, u) => s + u.eff, 0);
    const dispoEff = units.filter((u) => u.dispo === "ready").reduce((s, u) => s + u.eff, 0);
    const cap = shelters.reduce((s, x) => s + x.capacity, 0);
    const occ = shelters.reduce((s, x) => s + x.occupants, 0);
    return {
      eff,
      dispoEff,
      // Part de l'effectif IMMÉDIATEMENT engageable — pas le nombre d'unités :
      // dix sections de dix hommes ne valent pas une brigade de cent.
      dispoPct: eff > 0 ? Math.round((100 * dispoEff) / eff) : 0,
      cap,
      occ,
      satPct: cap > 0 ? Math.round((100 * occ) / cap) : 0,
      critiques: shelters.filter((x) => x.supplies === "critical").length,
    };
  }, [units, shelters]);

  const filtre = q.trim().toLocaleLowerCase("fr");
  const unitesVues = useMemo(() => (filtre ? units.filter((u) => correspond(u, filtre)) : units), [units, filtre]);
  const abrisVus = useMemo(
    () => (filtre ? shelters.filter((s) => `${s.nom} ${s.ville}`.toLocaleLowerCase("fr").includes(filtre)) : shelters),
    [shelters, filtre],
  );

  const onglets: SegmentedOption<Onglet>[] = [
    { value: "vue", label: t.ops_tab_overview },
    { value: "units", label: t.ops_tab_units, count: filtre ? unitesVues.length : units.length },
    { value: "shelters", label: t.ops_tab_shelters, count: filtre ? abrisVus.length : shelters.length },
  ];
  const enCours = !loaded && units.length === 0 && shelters.length === 0;

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      {/* --- bandeau de commandement -------------------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.ops_kpi_units} value={enCours ? "—" : n(units.length)} icon={NAV_ICONS.units} tint="gray" />
        {/* Le total suit le chiffre en précision (« sur 3 450 ») : à 360 px, la
            valeur garde toute la largeur de sa tuile. */}
        <StatTile
          label={t.ops_kpi_available}
          value={kpi.eff > 0 ? n(kpi.dispoEff) : "—"}
          sub={kpi.eff > 0 ? tpl(c.of_total, { t: n(kpi.eff) }) : undefined}
          icon={KPI_ICONS.personnel}
          tint={kpi.eff > 0 ? ETAT_TEINTE[etatSaturation(100 - kpi.dispoPct)] : "gray"}
        />
        <StatTile label={t.ops_kpi_shelters} value={enCours ? "—" : n(shelters.length)} icon={NAV_ICONS.shelters} tint="gray" />
        <StatTile
          label={t.ops_occupants}
          value={kpi.cap > 0 ? n(kpi.occ) : "—"}
          sub={kpi.cap > 0 ? tpl(c.of_total, { t: n(kpi.cap) }) : undefined}
          icon={KPI_ICONS.beds}
          tint={kpi.cap > 0 ? ETAT_TEINTE[etatSaturation(kpi.satPct)] : "gray"}
        />
      </div>

      {/* --- vues, recherche, actions --------------------------------------- */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={onglets} value={onglet} onChange={setOnglet} label={c.opsnet.views} />
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
          {/* La recherche est toujours là, et taper bascule vers l'onglet qui
              porte des résultats — chercher sans voir où l'on cherche
              n'apprend rien. */}
          <Recherche
            value={q}
            onChange={(v) => {
              setQ(v);
              const motif = v.trim().toLocaleLowerCase("fr");
              if (motif && onglet === "vue") setOnglet(units.some((u) => correspond(u, motif)) ? "units" : "shelters");
            }}
            label={t.ops_search}
            className="min-w-0 max-sm:basis-full sm:w-72"
          />
          {onglet === "units" && <Compteur n={unitesVues.length} total={units.length} />}
          {onglet === "shelters" && <Compteur n={abrisVus.length} total={shelters.length} />}
          {/* Au téléphone : les deux créations côte à côte, l'affecteur sur sa ligne —
              trois boutons de front y couperaient leurs libellés en deux. */}
          <button className="btn-secondaire text-sm max-sm:flex-1 max-sm:basis-[calc(50%-0.25rem)]" onClick={() => setAjoutUnite(true)}>
            <Icon path={UI_ICONS.plus} size={15} />
            {t.add_unit}
          </button>
          <button className="btn-primaire text-sm max-sm:flex-1 max-sm:basis-[calc(50%-0.25rem)]" onClick={() => setAjoutAbri(true)}>
            <Icon path={UI_ICONS.plus} size={15} />
            {t.ops_add_shelter}
          </button>
          <button type="button" onClick={() => setAffecteurOpen(true)} className="btn-secondaire cible-tactile text-[13px] max-sm:basis-full">
            <Icon path={UI_ICONS.target} size={15} strokeWidth={2} />
            <span className="tracking-wide">{t.af_launcher}</span>
          </button>
        </div>
      </div>

      {/* --- vue d'ensemble ----------------------------------------------- */}
      {onglet === "vue" &&
        (enCours ? (
          <Chargement />
        ) : (
          <div className="flex flex-col gap-3">
            {kpi.critiques > 0 && (
              // L'alerte est un ÉNONCÉ, pas une pastille : « Abris en rupture
              // d'approvisionnement : 1 » se lit et se transmet ; un point rouge
              // ne se transmet pas.
              <Alerte>{tpl(c.opsnet.critical, { n: n(kpi.critiques) })}</Alerte>
            )}
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <Anneau pct={100 - kpi.dispoPct} label={t.ops_engagement_rate} sous={tpl(c.opsnet.available_now, { p: pct(kpi.dispoPct) })} />
              <DispoUnites units={units} />
              <PreparationUnites units={units} />
              <Anneau pct={kpi.satPct} label={t.ops_shelter_saturation} sous={tpl(c.opsnet.places_left, { n: n(Math.max(0, kpi.cap - kpi.occ)) })} />
              <SaturationAbris shelters={shelters} />
              <Approvisionnement shelters={shelters} />
              <div className="md:col-span-2 xl:col-span-3">
                <Composition shelters={shelters} />
              </div>
            </div>
          </div>
        ))}

      {/* --- unités : une carte par unité, comme les établissements d'Hospinet --- */}
      {onglet === "units" && (
        <section aria-labelledby="opsnet-unites">
          <h2 id="opsnet-unites" className="sr-only">
            {t.ops_tab_units}
          </h2>
          {enCours ? (
            <Chargement />
          ) : unitesVues.length === 0 ? (
            <EmptyState carte label={units.length === 0 ? t.ops_no_units : m.common.none} />
          ) : (
            <ul className={GRILLE_CARTES}>
              {unitesVues.map((u) => (
                <UnitCard key={u.id} unit={u} onOpen={() => setDetailU(u)} />
              ))}
            </ul>
          )}
        </section>
      )}

      {/* --- abris : même carte, grandeurs d'un lieu d'hébergement ---------- */}
      {onglet === "shelters" && (
        <section aria-labelledby="opsnet-abris">
          <h2 id="opsnet-abris" className="sr-only">
            {t.ops_tab_shelters}
          </h2>
          {enCours ? (
            <Chargement />
          ) : abrisVus.length === 0 ? (
            <EmptyState carte label={shelters.length === 0 ? t.ops_no_shelters : m.common.none} />
          ) : (
            <ul className={GRILLE_CARTES}>
              {abrisVus.map((a) => (
                <ShelterCard key={a.id} shelter={a} onOpen={() => setDetailA(a)} />
              ))}
            </ul>
          )}
        </section>
      )}

      {/* --- modales ------------------------------------------------------- */}
      <AddUnitModal open={ajoutUnite} onClose={() => setAjoutUnite(false)} />
      <AddShelterModal open={ajoutAbri} onClose={() => setAjoutAbri(false)} />

      <Modal open={affecteurOpen} onClose={() => setAffecteurOpen(false)} size="2xl" title={`${t.af_launcher} · ${t.nav_opsnet}`}>
        <OpsnetAffecteurIA />
      </Modal>

      <UnitDetailModal unit={detailU} onClose={() => setDetailU(null)} />
      <ShelterDetailModal shelter={detailA} onClose={() => setDetailA(null)} />
    </div>
  );
}
