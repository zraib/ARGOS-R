"use client";

import { Suspense, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { hasPermission } from "@/lib/permissions";
import { type Shelter, type SupplyStatus } from "@/lib/data/modules";
import { Icon } from "@/components/ui/Icon";
import { StatTile } from "@/components/ui/StatTile";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { NAV_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { AddShelterModal } from "@/components/org/AddEntityModals";
import { Alerte, Chargement, Compteur, ETAT_TEINTE, GRILLE_CARTES, Recherche, ShelterCard, etatSaturation, useNombre } from "@/components/opsnet/OpsnetParts";
import { Anneau, Approvisionnement, Composition, SaturationAbris } from "@/components/opsnet/OpsnetCharts";
import { ShelterRecord } from "@/components/entites/ShelterRecord";
import { PresentationToggle, SheltersTable, type Presentation } from "@/components/entites/ListParts";
import { useRecordParam } from "@/components/entites/useRecordParam";
import { SheltersWatch } from "@/app/capacite/abris/_parts/SheltersWatch";
import { SHELTER_PARAM } from "@/lib/entites";
import { tpl } from "@/lib/i18n/format";

// ============================================================================
// Abris — les lieux d'hébergement, leur occupation, leur ravitaillement et
// les équipes qui les tiennent (ADR 0032)
//
// La vue d'ensemble dit où il reste des places et où ça craque (rupture de
// ravitaillement, encadrement insuffisant, eau à fournir) ; la liste compare
// les abris ; la fiche d'un abri (`?abri=S3`, lien partageable) tient sa
// lecture opérationnelle, son personnel nommé, ses véhicules, ses engagements.
// ============================================================================

type Onglet = "vue" | "list";
type Filtre = "all" | SupplyStatus;
/** Le critique en tête : ce qui manque se lit d'abord. */
const NIVEAUX: SupplyStatus[] = ["critical", "low", "ok"];

export default function AbrisPage() {
  return (
    <Suspense fallback={null}>
      <Abris />
    </Suspense>
  );
}

function Abris() {
  const shelters = useArgos((s) => s.catalog.shelters);
  const loaded = useArgos((s) => s.domainLoaded);
  const m = useModules();
  const fiche = useRecordParam(SHELTER_PARAM);

  if (fiche.id) {
    const shelter = shelters.find((s) => s.id === fiche.id);
    if (shelter) return <ShelterRecord key={shelter.id} shelter={shelter} onBack={fiche.close} />;
    if (!loaded) return <Chargement />;
    return (
      <div className="flex flex-col gap-3">
        <EmptyState carte label={m.entites.missing_shelter} />
        <button type="button" className="btn-discret self-start text-sm max-lg:min-h-[44px]" onClick={fiche.close}>
          <Icon path={UI_ICONS.arrowLeft} size={14} className="rtl:rotate-180" />
          {m.entites.back_shelters}
        </button>
      </div>
    );
  }
  return <AbrisListe onOpen={fiche.open} />;
}

function AbrisListe({ onOpen }: { onOpen: (id: string) => void }) {
  const shelters = useArgos((s) => s.catalog.shelters);
  const loaded = useArgos((s) => s.domainLoaded);
  const permissions = useArgos((s) => s.permissions);
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const e = m.entites;
  const n = useNombre();
  const [onglet, setOnglet] = useState<Onglet>("vue");
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [presentation, setPresentation] = useState<Presentation>("cards");
  const [q, setQ] = useState("");
  const [ajout, setAjout] = useState(false);
  const canAdd = hasPermission(permissions, "shelters:create");

  const capacity = shelters.reduce((s, x) => s + x.capacity, 0);
  const displaced = shelters.reduce((s, x) => s + x.occupants, 0);
  const satPct = capacity > 0 ? Math.round((100 * displaced) / capacity) : 0;
  const compte = useMemo(
    () => ({
      critical: shelters.filter((x) => x.supplies === "critical").length,
      low: shelters.filter((x) => x.supplies === "low").length,
      ok: shelters.filter((x) => x.supplies === "ok").length,
    }),
    [shelters],
  );
  const motif = q.trim().toLocaleLowerCase();
  const vus = useMemo(
    () =>
      shelters.filter(
        (x: Shelter) =>
          (filtre === "all" || x.supplies === filtre) && (!motif || `${x.nom} ${x.ville} ${x.region ?? ""} ${x.id}`.toLocaleLowerCase().includes(motif)),
      ),
    [shelters, filtre, motif],
  );

  const enLecture = !loaded && shelters.length === 0;
  const niveau: Record<SupplyStatus, string> = { critical: m.shelters.sup_critical, low: m.shelters.sup_low, ok: m.shelters.sup_ok };
  const onglets: SegmentedOption<Onglet>[] = [
    { value: "vue", label: e.tab_overview },
    { value: "list", label: e.tab_shelters, count: motif || filtre !== "all" ? vus.length : shelters.length },
  ];
  const filtres: SegmentedOption<Filtre>[] = [
    { value: "all", label: m.common.all, count: shelters.length },
    ...NIVEAUX.map((k) => ({ value: k, label: niveau[k], count: compte[k] })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.shelters.kpi_active} value={enLecture ? "—" : n(shelters.length)} icon={NAV_ICONS.shelters} tint="gray" />
        <StatTile
          label={t.ops_occupants}
          value={capacity > 0 ? n(displaced) : "—"}
          sub={capacity > 0 ? tpl(c.of_total, { t: n(capacity) }) : undefined}
          icon={KPI_ICONS.personnel}
          tint={capacity > 0 ? ETAT_TEINTE[etatSaturation(satPct)] : "gray"}
        />
        <StatTile label={c.shelters.kpi_free} value={capacity > 0 ? n(Math.max(0, capacity - displaced)) : "—"} icon={KPI_ICONS.beds} tint="gray" />
        <StatTile label={c.shelters.kpi_critical} value={enLecture ? "—" : n(compte.critical)} icon={UI_ICONS.alert} tint={compte.critical > 0 ? "danger" : "gray"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={onglets} value={onglet} onChange={setOnglet} label={e.views} />
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
          <Recherche
            value={q}
            onChange={(v) => {
              setQ(v);
              if (v.trim() && onglet === "vue") setOnglet("list");
            }}
            label={c.shelters.search}
            className="min-w-0 flex-1 sm:w-72 sm:flex-none"
          />
          {onglet === "list" && <Compteur n={vus.length} total={shelters.length} />}
          {canAdd && (
            <button type="button" className="btn-primaire text-sm max-sm:w-full" onClick={() => setAjout(true)}>
              <Icon path={UI_ICONS.plus} size={15} />
              {t.ops_add_shelter}
            </button>
          )}
        </div>
      </div>

      {onglet === "vue" &&
        (enLecture ? (
          <Chargement />
        ) : shelters.length === 0 ? (
          <EmptyState carte label={canAdd ? tpl(c.shelters.empty_manage, { action: t.ops_add_shelter }) : c.shelters.empty} />
        ) : (
          <div className="flex flex-col gap-3">
            {compte.critical > 0 && (
              // L'alerte est un ÉNONCÉ, pas une pastille : elle se lit et se transmet.
              <Alerte>{tpl(c.opsnet.critical, { n: n(compte.critical) })}</Alerte>
            )}
            <SheltersWatch shelters={shelters} onOpen={onOpen} />
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <Anneau pct={satPct} label={t.ops_shelter_saturation} sous={tpl(c.opsnet.places_left, { n: n(Math.max(0, capacity - displaced)) })} />
              <SaturationAbris shelters={shelters} />
              <Approvisionnement shelters={shelters} />
              <div className="md:col-span-2 xl:col-span-3">
                <Composition shelters={shelters} />
              </div>
            </div>
          </div>
        ))}

      {onglet === "list" && (
        // Titre de niveau 2, hors écran : les cartes portent des titres de niveau 3.
        <section aria-labelledby="liste-abris" className="flex flex-col gap-3">
          <h2 id="liste-abris" className="sr-only">
            {e.tab_shelters}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented options={filtres} value={filtre} onChange={setFiltre} label={c.shelters.filter} />
            <span className="sm:ms-auto">
              <PresentationToggle value={presentation} onChange={setPresentation} />
            </span>
          </div>
          {enLecture ? (
            <Chargement />
          ) : vus.length === 0 ? (
            <EmptyState
              carte
              label={shelters.length === 0 ? (canAdd ? tpl(c.shelters.empty_manage, { action: t.ops_add_shelter }) : c.shelters.empty) : m.common.none}
            />
          ) : presentation === "table" ? (
            <>
              <div className="hidden md:block">
                <SheltersTable shelters={vus} onOpen={onOpen} />
              </div>
              <ul className={`${GRILLE_CARTES} md:hidden`}>
                {vus.map((s) => (
                  <ShelterCard key={s.id} shelter={s} onOpen={() => onOpen(s.id)} />
                ))}
              </ul>
            </>
          ) : (
            <ul className={GRILLE_CARTES}>
              {vus.map((s) => (
                <ShelterCard key={s.id} shelter={s} onOpen={() => onOpen(s.id)} />
              ))}
            </ul>
          )}
        </section>
      )}

      <AddShelterModal open={ajout} onClose={() => setAjout(false)} onCreated={(id) => id && onOpen(id)} />
    </div>
  );
}
