"use client";

import { Suspense, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { hasPermission } from "@/lib/permissions";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { StatTile } from "@/components/ui/StatTile";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { NAV_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { AddUnitModal } from "@/components/org/AddEntityModals";
import { Anneau, DispoUnites, PreparationUnites } from "@/components/opsnet/OpsnetCharts";
import { OpsnetAffecteurIA } from "@/components/opsnet/OpsnetAffecteurIA";
import { Chargement, Compteur, DISPOS, ETAT_TEINTE, GRILLE_CARTES, Recherche, UnitCard, etatSaturation } from "@/components/opsnet/OpsnetParts";
import { UnitRecord } from "@/components/entites/UnitRecord";
import { UnitsEngagements } from "@/app/capacite/opsnet/_parts/UnitsEngagements";
import { PresentationToggle, UnitsTable, type Presentation } from "@/components/entites/ListParts";
import { useRecordParam } from "@/components/entites/useRecordParam";
import { UNIT_PARAM } from "@/lib/entites";
import { dispoLabel } from "@/lib/helpers";
import { unitCounts } from "@/lib/units";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Unit } from "@/lib/types";

// ============================================================================
// Opsnet — le réseau des unités et leur gestion (ADR 0032)
//
// PENDANT D'HOSPINET, PAS SA COPIE. Hospinet tient le réseau de SOIN ; Opsnet
// tient le réseau D'ACTION : les unités qu'on engage. Les abris, qui y
// vivaient, ont leur écran (Abris) : un lieu d'accueil se gère par ses
// places et ses équipes, pas par une préparation.
//
// TROIS NIVEAUX DE LECTURE. La vue d'ensemble dit ce qui est engageable
// maintenant ; la liste compare les unités (cartes ou tableau) ; la fiche
// d'une unité (`?unite=U2`, lien partageable) tient son personnel nommé, ses
// véhicules, son équipement et ce qui en est parti sur un incident.
//
// CE QUE L'ÉCRAN NE FAIT PAS TOUT SEUL. L'affecteur CLASSE et montre
// pourquoi ; engager reste un acte de commandement, tracé au registre des
// engagements (choisir des personnes ou des véhicules dans la fiche).
// ============================================================================

type Onglet = "vue" | "units";
type Filtre = "all" | Unit["dispo"];

/** Une unité répond à la recherche par son nom, sa ville, son commandant ou son identifiant. */
const correspond = (u: Unit, motif: string): boolean => `${u.nom} ${u.ville} ${u.cmdt} ${u.id}`.toLocaleLowerCase("fr").includes(motif);

export default function OpsnetPage() {
  // L'adresse porte la fiche ouverte : sa lecture attend le rendu client.
  return (
    <Suspense fallback={null}>
      <Opsnet />
    </Suspense>
  );
}

function Opsnet() {
  const units = useArgos((s) => s.units);
  const loaded = useArgos((s) => s.domainLoaded);
  const selUnit = useArgos((s) => s.selUnit);
  const setSelUnit = useArgos((s) => s.setSelUnit);
  const m = useModules();
  const fiche = useRecordParam(UNIT_PARAM, { id: selUnit, clear: () => setSelUnit(null) });

  if (fiche.id) {
    const unit = units.find((u) => u.id === fiche.id);
    if (unit) return <UnitRecord key={unit.id} unit={unit} onBack={fiche.close} />;
    if (!loaded) return <Chargement />;
    return (
      <div className="flex flex-col gap-3">
        <EmptyState carte label={m.entites.missing_unit} />
        <button type="button" className="btn-discret self-start text-sm max-lg:min-h-[44px]" onClick={fiche.close}>
          <Icon path={UI_ICONS.arrowLeft} size={14} className="rtl:rotate-180" />
          {m.entites.back_units}
        </button>
      </div>
    );
  }
  return <OpsnetListe onOpen={fiche.open} />;
}

function OpsnetListe({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const e = m.entites;
  const { n, pct } = useFormat();
  const units = useArgos((s) => s.units);
  const loaded = useArgos((s) => s.domainLoaded);
  const permissions = useArgos((s) => s.permissions);

  const [onglet, setOnglet] = useState<Onglet>("vue");
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [presentation, setPresentation] = useState<Presentation>("cards");
  const [ajout, setAjout] = useState(false);
  const [affecteurOpen, setAffecteurOpen] = useState(false);
  const [q, setQ] = useState("");
  const canAdd = hasPermission(permissions, "teams:create");

  const compte = useMemo(() => unitCounts(units), [units]);
  const kpi = useMemo(() => {
    const eff = units.reduce((s, u) => s + u.eff, 0);
    const dispoEff = units.filter((u) => u.dispo === "ready").reduce((s, u) => s + u.eff, 0);
    // Part de l'effectif IMMÉDIATEMENT engageable — pas le nombre d'unités :
    // dix sections de dix hommes ne valent pas une brigade de cent.
    return { eff, dispoEff, dispoPct: eff > 0 ? Math.round((100 * dispoEff) / eff) : 0 };
  }, [units]);

  const motif = q.trim().toLocaleLowerCase("fr");
  const vues = useMemo(() => units.filter((u) => (filtre === "all" || u.dispo === filtre) && (!motif || correspond(u, motif))), [units, filtre, motif]);
  const enCours = !loaded && units.length === 0;

  const onglets: SegmentedOption<Onglet>[] = [
    { value: "vue", label: e.tab_overview },
    { value: "units", label: e.tab_units, count: motif || filtre !== "all" ? vues.length : units.length },
  ];
  // Libellés de comptage, accordés au pluriel ; « En alerte » est invariable.
  const pluriel: Record<Unit["dispo"], string> = { ready: t.ops_ready, standby: dispoLabel("standby", t), deployed: t.ops_deployed };
  const filtres: SegmentedOption<Filtre>[] = [
    { value: "all", label: c.units.all, count: units.length },
    ...DISPOS.map((k) => ({ value: k, label: pluriel[k], count: compte[k] })),
  ];

  return (
    <div className="flex flex-col gap-4">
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
        <StatTile label={t.ops_ready} value={enCours ? "—" : n(compte.ready)} icon={UI_ICONS.check} tint={compte.ready > 0 ? "green" : "gray"} />
        <StatTile label={t.ops_deployed} value={enCours ? "—" : n(compte.deployed)} icon={UI_ICONS.send} tint={compte.deployed > 0 ? "blue" : "gray"} />
      </div>

      {/* --- vues, recherche, actions --------------------------------------- */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={onglets} value={onglet} onChange={setOnglet} label={e.views} />
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
          {/* Taper une recherche bascule vers la liste : chercher sans voir où l'on cherche n'apprend rien. */}
          <Recherche
            value={q}
            onChange={(v) => {
              setQ(v);
              if (v.trim() && onglet === "vue") setOnglet("units");
            }}
            label={c.units.search}
            className="min-w-0 max-sm:basis-full sm:w-72"
          />
          {onglet === "units" && <Compteur n={vues.length} total={units.length} />}
          {canAdd && (
            <button type="button" className="btn-primaire text-sm max-sm:flex-1" onClick={() => setAjout(true)}>
              <Icon path={UI_ICONS.plus} size={15} />
              {t.add_unit}
            </button>
          )}
          {/* L'affecteur n'est pas un onglet : c'est un OUTIL qu'on ouvre par-dessus l'écran. */}
          <button type="button" onClick={() => setAffecteurOpen(true)} className="btn-secondaire cible-tactile text-[13px] max-sm:flex-1">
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
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <Anneau pct={100 - kpi.dispoPct} label={t.ops_engagement_rate} sous={tpl(c.opsnet.available_now, { p: pct(kpi.dispoPct) })} />
              <DispoUnites units={units} />
              <PreparationUnites units={units} />
            </div>
            <UnitsEngagements onOpen={onOpen} />
          </div>
        ))}

      {/* --- unités : cartes ou tableau ----------------------------------- */}
      {onglet === "units" && (
        <section aria-labelledby="opsnet-unites" className="flex flex-col gap-3">
          <h2 id="opsnet-unites" className="sr-only">
            {e.tab_units}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented options={filtres} value={filtre} onChange={setFiltre} label={c.units.filter} />
            <span className="sm:ms-auto">
              <PresentationToggle value={presentation} onChange={setPresentation} />
            </span>
          </div>
          {enCours ? (
            <Chargement />
          ) : vues.length === 0 ? (
            <EmptyState
              carte
              label={units.length === 0 ? (canAdd ? tpl(c.units.empty_manage, { action: t.add_unit }) : c.units.empty) : m.common.none}
            />
          ) : presentation === "table" ? (
            <>
              <div className="hidden md:block">
                <UnitsTable units={vues} onOpen={onOpen} />
              </div>
              <ul className={`${GRILLE_CARTES} md:hidden`}>
                {vues.map((u) => (
                  <UnitCard key={u.id} unit={u} onOpen={() => onOpen(u.id)} />
                ))}
              </ul>
            </>
          ) : (
            <ul className={GRILLE_CARTES}>
              {vues.map((u) => (
                <UnitCard key={u.id} unit={u} onOpen={() => onOpen(u.id)} />
              ))}
            </ul>
          )}
        </section>
      )}

      {/* --- modales ------------------------------------------------------- */}
      <AddUnitModal open={ajout} onClose={() => setAjout(false)} onCreated={(id) => id && onOpen(id)} />

      <Modal open={affecteurOpen} onClose={() => setAffecteurOpen(false)} size="2xl" title={`${t.af_launcher} · ${t.nav_opsnet}`}>
        <OpsnetAffecteurIA />
      </Modal>
    </div>
  );
}
