"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { hasPermission, mayRead } from "@/lib/permissions";
import { RESPONSIBILITY_OF_ROLE } from "@/lib/roles";
import type { Shelter } from "@/lib/data/modules";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { AddShelterModal } from "@/components/org/AddEntityModals";
import { Chargement, Recherche } from "@/components/opsnet/OpsnetParts";
import { ComposeLauncher, ConsoleBand, FilterChips, Insignia, NodeCard, NodeGroup, type BandMetric } from "@/components/console";
import { ShelterRecord } from "@/components/entites/ShelterRecord";
import { useRecordParam } from "@/components/entites/useRecordParam";
import { NeedsBand } from "@/components/abris/NeedsBand";
import { CapacityBoard } from "@/components/abris/CapacityBoard";
import { SheltersEngagements } from "@/components/abris/SheltersEngagements";
import { AbrisDashboard } from "@/components/dashboards/AbrisDashboard";
import { useView } from "@/components/dashboards/useView";
import { NIVEAU_SIGNAL, SATURATIONS } from "@/components/abris/signals";
import { FamilyInsignia } from "@/components/abris/FamilyInsignia";
import {
  OCCUPANCY_FULL,
  SHELTER_FAMILY_ORDER,
  SHELTER_PARAM,
  byOccupancy,
  networkReading,
  occupancyLevel,
  shelterCensus,
  shelterFamily,
  shelterReading,
  type Niveau,
  type ShelterFamily,
} from "@/lib/entites";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { shelterNeedsText, type ShelterNeed } from "@/lib/shelter-needs";
import { sideOfShelter } from "@/lib/sides";

// ============================================================================
// Abris — le réseau d'hébergement d'urgence (ADR 0032)
//
// MÊME CONSOLE QU'OPSNET, AUTRE GRANDEUR. Une unité se lit par ce qu'elle
// peut engager ; un abri par les places qui lui restent, ce qu'il faut lui
// livrer chaque jour et les équipes qui le tiennent. Le bandeau dit l'état
// du réseau et, en une phrase, le plus urgent ; la bande « Besoins du jour »
// dit ce que le réseau consomme (eau, repas, latrines, encadrants), règle à
// l'appui, et NOMME les abris en rupture.
//
// LE TABLEAU DE BORD D'ABORD (premier onglet) ; l'onglet « Réseau »
// (`?vue=reseau`) tient les abris et leur gestion.
//
// DEUX PRÉSENTATIONS DU RÉSEAU. La grille range les abris par famille (camps de
// tentes, bâtiments en dur) ; la liste est un tableau de capacité : une barre
// par abri, longue comme sa capacité, remplie de ses hébergés par âge. La
// fiche d'un abri (`?abri=AB-01`, lien partageable) tient sa situation, son
// personnel nommé, ses véhicules et ses engagements.
// ============================================================================

const VUES = ["tableau", "reseau", "engagements"] as const;
type Vue = (typeof VUES)[number];
/** La région que commutent les onglets. */
const PANEL = "abris-volet";
type Presentation = "grid" | "list";

/** Un abri répond à la recherche par son nom, sa commune, sa province, son identifiant ou ses besoins déclarés (cochés ou en remarque). */
const correspond = (s: Shelter, motif: string, needLabels: Readonly<Record<ShelterNeed, string>>): boolean =>
  `${s.nom} ${s.ville} ${s.province ?? ""} ${s.region ?? ""} ${s.id} ${s.incidentId ?? ""} ${shelterNeedsText(s, needLabels)}`.toLocaleLowerCase("fr").includes(motif);

export default function AbrisPage() {
  // L'adresse porte la fiche ouverte : sa lecture attend le rendu client.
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
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const e = m.entites;
  const a = e.ab;
  const k = m.console;
  const needLabels = k.needs.items;
  const { n, pct } = useFormat();
  const shelters = useArgos((s) => s.catalog.shelters);
  const loaded = useArgos((s) => s.domainLoaded);
  const permissions = useArgos((s) => s.permissions);
  const board = useArgos((s) => s.engagementsBoard);
  const loadEngagements = useArgos((s) => s.loadEngagements);

  const [vue, setVue] = useView<Vue>(VUES, "tableau");
  const [presentation, setPresentation] = useState<Presentation>("grid");
  const [saturation, setSaturation] = useState<Niveau | "all">("all");
  const [famille, setFamille] = useState<ShelterFamily | "all">("all");
  const [q, setQ] = useState("");
  const [ajout, setAjout] = useState(false);
  const role = useArgos((s) => s.role);
  // Un responsable tient son abri ; il n'en ouvre pas d'autres.
  const canAdd = hasPermission(permissions, "shelters:create") && !RESPONSIBILITY_OF_ROLE[role];
  const litRegistre = permissions !== null && mayRead(permissions, "assignments:view");

  useEffect(() => {
    if (litRegistre) void loadEngagements();
  }, [litRegistre, loadEngagements]);

  const reseau = useMemo(() => networkReading(shelters), [shelters]);
  const enCours = !loaded && shelters.length === 0;

  const motif = q.trim().toLocaleLowerCase("fr");
  const vus = useMemo(
    () =>
      shelters.filter(
        (s) =>
          (saturation === "all" || shelterReading(s).occupancy === saturation) &&
          (famille === "all" || shelterFamily(s) === famille) &&
          (!motif || correspond(s, motif, needLabels)),
      ),
    [shelters, saturation, famille, motif, needLabels],
  );

  const parFamille = useMemo(() => {
    const out: Partial<Record<ShelterFamily, number>> = {};
    for (const s of shelters) out[shelterFamily(s)] = (out[shelterFamily(s)] ?? 0) + 1;
    return out;
  }, [shelters]);

  // Les rangs : un par famille, du plus plein au plus libre.
  const rangs = useMemo(() => {
    const map = new Map<ShelterFamily, Shelter[]>();
    for (const s of vus) map.set(shelterFamily(s), [...(map.get(shelterFamily(s)) ?? []), s]);
    return SHELTER_FAMILY_ORDER.filter((f) => map.has(f)).map((f) => ({ key: f, shelters: byOccupancy(map.get(f)!) }));
  }, [vus]);

  // Ce que les abris ont de parti sur un incident (compte de la vue « Engagements »).
  const engages = useMemo(() => (board?.open ?? []).filter((x) => x.holderKind === "shelter").length, [board]);

  // --- la phrase du bandeau : le plus urgent d'abord --------------------------------
  const un = (v: number, one: string, many: string, extra: Record<string, string> = {}) => tpl(v === 1 ? one : many, { n: n(v), ...extra });
  const urgences = [
    reseau.rupture.length > 0 ? un(reseau.rupture.length, a.cap_rupture_one, a.cap_rupture) : null,
    reseau.bySaturation.critique > 0 ? un(reseau.bySaturation.critique, a.cap_full_one, a.cap_full, { p: pct(OCCUPANCY_FULL) }) : null,
    reseau.understaffed > 0 ? un(reseau.understaffed, a.cap_understaffed_one, a.cap_understaffed) : null,
  ].filter((x): x is string => x !== null);
  const caption = urgences.length > 0 ? urgences.join(a.cap_sep) + a.cap_end : tpl(a.cap_calm, { n: n(reseau.placesLeft) });

  const eyebrow = [
    a.eyebrow,
    un(reseau.shelters, a.count_shelters_one, a.count_shelters),
    ...(reseau.communes > 0 ? [un(reseau.communes, a.count_communes_one, a.count_communes)] : []),
  ].join(" · ");

  const staffSignal = reseau.occupants > 0 ? NIVEAU_SIGNAL[reseau.staffing.level] : undefined;
  const metrics: BandMetric[] = [
    {
      key: "sheltered",
      label: a.m_sheltered,
      value: enCours ? "—" : n(reseau.occupants),
      sub: reseau.capacity > 0 ? tpl(a.m_sheltered_sub, { c: n(reseau.capacity) }) : undefined,
    },
    { key: "free", label: a.m_free, value: reseau.capacity > 0 ? n(reseau.placesLeft) : "—" },
    {
      key: "occupancy",
      label: a.m_occupancy,
      value: reseau.pct === null ? "—" : pct(reseau.pct),
      signal: reseau.pct === null ? undefined : NIVEAU_SIGNAL[occupancyLevel(reseau.pct)],
    },
    {
      key: "children",
      label: a.m_children,
      value: reseau.census.counted > 0 ? n(reseau.census.children) : "—",
      sub: reseau.childrenPct === null ? undefined : tpl(a.m_children_sub, { p: pct(reseau.childrenPct) }),
    },
    {
      key: "staffing",
      label: a.m_staffing,
      value: reseau.occupants <= 0 ? "—" : reseau.staffing.ratio === null ? e.staffing_none : tpl(e.staffing_ratio, { n: n(reseau.staffing.ratio) }),
      sub: reseau.staff > 0 ? tpl(a.m_staffing_sub, { n: n(reseau.staff) }) : undefined,
      signal: staffSignal,
    },
  ];

  const vuesOptions: SegmentedOption<Vue>[] = [
    { value: "tableau", label: m.tableaux.tab },
    { value: "reseau", label: a.view_network, count: shelters.length },
    ...(litRegistre ? [{ value: "engagements" as const, label: a.view_engagements, count: board ? engages : undefined }] : []),
  ];
  const filtre = saturation !== "all" || famille !== "all" || motif !== "";
  const vide = canAdd ? tpl(c.shelters.empty_manage, { action: t.ops_add_shelter }) : c.shelters.empty;

  return (
    <div className="flex flex-col gap-5">
      {/* --- bandeau d'état du réseau ------------------------------------- */}
      <ConsoleBand
        eyebrow={eyebrow}
        caption={enCours || shelters.length === 0 ? undefined : caption}
        format={n}
        metrics={metrics}
        rail={SATURATIONS.map((s) => ({ key: s, label: a.saturation[s], value: reseau.bySaturation[s], signal: NIVEAU_SIGNAL[s] }))}
        railLabel={a.rail_label}
        activeSegment={saturation === "all" ? null : saturation}
        onSegment={(key) => {
          setSaturation((key as Niveau | null) ?? "all");
          setVue("reseau");
        }}
        actions={
          canAdd ? (
<ComposeLauncher label={t.ops_add_shelter} onClick={() => setAjout(true)} />
          ) : undefined
        }
      />

      {/* --- besoins du jour ; le tableau de bord les donne abri par abri ----- */}
      {vue !== "tableau" && !enCours && shelters.length > 0 && <NeedsBand reading={reseau} onOpen={onOpen} />}

      {/* --- barre d'outils : vues, recherche, présentation, familles --------- */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={vuesOptions} value={vue} onChange={setVue} label={e.views} controls={PANEL} />
          <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
            {/* Taper une recherche ramène au réseau : chercher sans voir où l'on cherche n'apprend rien. */}
            <Recherche
              value={q}
              onChange={(v) => {
                setQ(v);
                if (v.trim() && vue !== "reseau") setVue("reseau");
              }}
              label={c.shelters.search}
              className="min-w-0 max-sm:basis-full sm:w-72"
            />
            {vue === "reseau" && (
              <Segmented
                options={[
                  { value: "grid", label: k.layout_grid },
                  { value: "list", label: k.layout_list },
                ]}
                value={presentation}
                onChange={setPresentation}
                label={k.layout}
              />
            )}
          </div>
        </div>
        {vue === "reseau" && shelters.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <FilterChips<ShelterFamily | "all">
              label={a.filter_family}
              value={famille}
              onChange={setFamille}
              format={n}
              options={[
                { value: "all", label: k.all, count: shelters.length },
                ...SHELTER_FAMILY_ORDER.filter((f) => (parFamille[f] ?? 0) > 0).map((f) => ({
                  value: f,
                  code: f === "unknown" ? undefined : a.family[f].code,
                  label: a.family[f].long,
                  count: parFamille[f] ?? 0,
                })),
              ]}
            />
            {filtre && (
              <p className="ms-auto flex items-center gap-3 text-xs tabular-nums text-fg-2" aria-live="polite">
                {tpl(k.shown, { n: n(vus.length), total: n(shelters.length) })}
                <button
                  type="button"
                  className="cible-tactile inline-flex items-center font-medium text-accent hover:underline"
                  onClick={() => {
                    setSaturation("all");
                    setFamille("all");
                    setQ("");
                  }}
                >
                  {k.reset}
                </button>
              </p>
            )}
          </div>
        )}
      </div>

      <div id={PANEL} role="tabpanel" aria-labelledby={`${PANEL}-${vue}`} className="flex min-w-0 flex-col gap-5">
        {/* --- le réseau ------------------------------------------------------ */}
        {vue === "reseau" &&
          (enCours ? (
            <Chargement />
          ) : vus.length === 0 ? (
            <EmptyState carte label={shelters.length === 0 ? vide : k.no_match} />
          ) : presentation === "list" ? (
            <CapacityBoard shelters={vus} onOpen={onOpen} />
          ) : (
            renderRangs()
          ))}

        {vue === "engagements" && <SheltersEngagements onOpen={onOpen} />}

        {vue === "tableau" && (enCours ? <Chargement /> : shelters.length === 0 ? <EmptyState carte label={vide} /> : <AbrisDashboard onOpen={onOpen} />)}
      </div>

      <AddShelterModal open={ajout} onClose={() => setAjout(false)} onCreated={(id) => id && onOpen(id)} />
    </div>
  );

  /** Les rangs du réseau : un par famille d'abris, ses cartes en grille. */
  function renderRangs() {
    return (
      <div className="flex flex-col gap-6">
        {rangs.map((r) => {
          const fam = a.family[r.key];
          const occ = r.shelters.reduce((s, x) => s + Math.max(0, x.occupants), 0);
          const cap = r.shelters.reduce((s, x) => s + Math.max(0, x.capacity), 0);
          return (
            <NodeGroup
              key={r.key}
              title={fam.long}
              count={r.shelters.length}
              insignia={<FamilyInsignia size="md" family={r.key} code={fam.code} />}
              summary={tpl(a.group_summary, { o: n(occ), f: n(Math.max(0, cap - occ)) })}
              rail={SATURATIONS.map((s) => ({ key: s, value: r.shelters.filter((x) => shelterReading(x).occupancy === s).length, signal: NIVEAU_SIGNAL[s] }))}
              limit={8}
            >
              {r.shelters.map((s) => {
                const rd = shelterReading(s);
                const census = shelterCensus(s);
                const sig = NIVEAU_SIGNAL[rd.occupancy];
                const besoins = shelterNeedsText(s, needLabels);
                return (
                  <NodeCard
                    key={s.id}
                    id={s.id}
                    title={s.nom}
                    place={[s.ville, s.province, s.incidentId].filter(Boolean).join(" · ")}
                    side={sideOfShelter(s)}
                    openLabel={tpl(k.open_record, { name: s.nom })}
                    status={{ label: a.saturation[rd.occupancy], signal: sig }}
                    insignia={r.key === "unknown" ? undefined : <Insignia size="xs" code={fam.code} title={fam.long} />}
                    meter={{ label: a.card_occupancy, value: s.capacity > 0 ? Math.min(100, rd.pct) : null, signal: sig, display: pct(rd.pct) }}
                    stats={[
                      { label: a.stat_free, value: n(rd.placesLeft), sub: tpl(c.of_total, { t: n(s.capacity) }) },
                      { label: a.stat_children, value: census.counted ? n(census.children) : "—" },
                      {
                        label: a.stat_staffing,
                        value: s.occupants <= 0 || rd.staffing.ratio === null ? (s.occupants <= 0 ? "—" : "0") : tpl(a.ratio_short, { n: n(rd.staffing.ratio) }),
                        signal: s.occupants > 0 ? NIVEAU_SIGNAL[rd.staffing.level] : undefined,
                      },
                    ]}
                    note={
                      s.supplies === "critical"
                        ? { label: besoins ? tpl(a.note_rupture, { needs: besoins }) : a.note_rupture_bare, signal: "crit" }
                        : s.supplies === "low"
                          ? { label: besoins ? tpl(a.note_low, { needs: besoins }) : a.note_low_bare, signal: "warn" }
                          : undefined
                    }
                    onOpen={() => onOpen(s.id)}
                  />
                );
              })}
            </NodeGroup>
          );
        })}
      </div>
    );
  }
}
