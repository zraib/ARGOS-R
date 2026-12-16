"use client";

// ============================================================================
// IRIS — Hospinet : le réseau de soins et la gestion de chaque établissement
//
// LE PENDANT D'OPSNET, DANS LA MÊME CONSOLE. OPSnet tient le réseau d'action
// (les unités qu'on engage) ; Hospinet tient le réseau de soins (les lits,
// les soignants, les véhicules sanitaires). Les deux écrans se lisent de la
// même façon : une bande de télémétrie (chiffres du réseau et rail des états,
// qui filtre), une barre d'outils (vues, recherche, familles), puis le réseau
// rangé par famille — ici par catégorie d'établissement, le réseau militaire
// d'abord, les plus chargés en tête de chaque rang.
//
// TROIS VUES. Le réseau (les cartes) ; la synthèse (occupation par service,
// par réseau, synthèse rédigée) ; les engagements (ce que chaque
// établissement a de parti sur un incident), pour un compte qui lit le
// registre.
//
// LA FICHE EST UNE PAGE. `?hopital=H4` ouvre la fiche d'un établissement à la
// place de la liste (lien partageable, rouvert au rechargement ; le bouton
// « précédent » du navigateur la referme). L'affecteur IA et la carte
// demandent une fiche par le magasin (`selHosp`) : la page la reprend dans
// l'adresse.
//
// Les lits libres et l'occupation ne comptent que les établissements qui ont
// DÉCLARÉ leur occupation : les autres n'ont pas « tous leurs lits libres ».
// ============================================================================

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hospKind } from "@/lib/hospitals";
import { HOSPITAL_LOADS, assignableBeds, engagedByHolder, freeIcu, hospitalLoad, hospitalOccupancy, loadOfOccupancy, networkFigures, type HospitalLoad } from "@/lib/soins";
import type { Hospital, HospitalKind } from "@/lib/types";
import type { SoinsDict } from "@/lib/i18n/areas/soins.fr";
import { ConsoleBand, FilterChips, Insignia, NodeCard, NodeGroup } from "@/components/console";
import { Chargement, Recherche } from "@/components/opsnet/OpsnetParts";
import { AddHospitalModal } from "@/components/org/AddEntityModals";
import { HospinetIAPanel } from "@/components/health/HospinetIAPanel";
import { HospinetAffecteurIA } from "@/components/health/HospinetAffecteurIA";
import { useCanReadEngagements } from "@/components/soins/HolderEngagements";
import { HOSPITAL_KIND_ICONS, HOSPITAL_KIND_ORDER, LOAD_SIGNAL } from "@/components/soins/hospinetConsole";
import { HospitalRecord, type HospitalTab } from "@/app/capacite/hospinet/_parts/HospitalRecord";
import { HospitalsEngagements } from "@/app/capacite/hospinet/_parts/HospitalsEngagements";

type Vue = "reseau" | "synthese" | "engagements";

/** Le paramètre d'adresse qui porte la fiche ouverte. */
const PARAM = "hopital";

/** Un établissement répond à la recherche par son nom, son lieu, son type, son identifiant ou le sigle de sa catégorie. */
const correspond = (h: Hospital, motif: string, net: SoinsDict["net"]): boolean => {
  const k = net.kinds[hospKind(h)];
  return [h.nom, h.ville, h.region, h.province, h.type, h.id, k.code, k.name].some((v) => v?.toLocaleLowerCase("fr").includes(motif));
};

/** `useSearchParams` demande une frontière de chargement : la page l'enveloppe. */
export default function HospinetPage() {
  return (
    <Suspense fallback={null}>
      <Hospinet />
    </Suspense>
  );
}

function Hospinet() {
  const t = useDict();
  const m = useModules();
  const net = m.soins.net;
  const hospitals = useArgos((st) => st.hospitals);
  const fieldHosps = useArgos((st) => st.fieldHosps);
  const loaded = useArgos((st) => st.domainLoaded);
  const selHosp = useArgos((st) => st.selHosp);
  const setSelHosp = useArgos((st) => st.setSelHosp);
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const fromUrl = params.get(PARAM);
  // L'onglet demandé avec la fiche (un hôpital de campagne ouvre la fiche de son établissement sur « Campagne »).
  const [volet, setVolet] = useState<HospitalTab | undefined>(undefined);

  const open = useCallback(
    (id: string, tab?: HospitalTab) => {
      setVolet(tab);
      router.push(`${path}?${PARAM}=${encodeURIComponent(id)}`, { scroll: true });
    },
    [path, router],
  );
  const close = useCallback(() => {
    setSelHosp(null);
    router.push(path, { scroll: true });
  }, [path, router, setSelHosp]);

  // L'adresse fait foi, le magasin la suit : le copilote sait quel
  // établissement est ouvert, et une fiche refermée par « précédent » ne
  // laisse pas de sélection fantôme.
  const urlPrec = useRef(fromUrl);
  useEffect(() => {
    const avant = urlPrec.current;
    urlPrec.current = fromUrl;
    if (fromUrl) setSelHosp(fromUrl);
    else if (avant) setSelHosp(null);
  }, [fromUrl, setSelHosp]);

  // Une fiche demandée d'ailleurs (l'affecteur IA, la carte) : la page la
  // reprend dans l'adresse. Un hôpital de campagne ouvre son établissement.
  useEffect(() => {
    if (!selHosp || selHosp === urlPrec.current) return;
    const campagne = fieldHosps.find((f) => f.id === selHosp);
    const cible = campagne?.hid ?? selHosp;
    if (cible === urlPrec.current) return;
    open(cible, campagne ? "field" : undefined);
  }, [selHosp, fieldHosps, open]);

  if (fromUrl) {
    const hosp = hospitals.find((h) => h.id === fromUrl);
    if (hosp) return <HospitalRecord key={hosp.id} hospital={hosp} onBack={close} initialTab={volet} />;
    if (!loaded) return <Chargement />;
    return (
      <div className="flex flex-col gap-3">
        <EmptyState carte label={net.missing} />
        <button type="button" className="btn-discret self-start text-sm max-lg:min-h-[44px]" onClick={close}>
          <Icon path={UI_ICONS.arrowLeft} size={14} className="rtl:rotate-180" />
          {tpl(m.console.back_to, { name: t.nav_hosp })}
        </button>
      </div>
    );
  }
  return <HospinetListe onOpen={open} />;
}

function HospinetListe({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useDict();
  const m = useModules();
  const s = m.sante;
  const k = m.console;
  const net = m.soins.net;
  const { n, pct } = useFormat();
  const hospitals = useArgos((st) => st.hospitals);
  const loaded = useArgos((st) => st.domainLoaded);
  const role = useArgos((st) => st.role);
  const board = useArgos((st) => st.engagementsBoard);
  const loadEngagements = useArgos((st) => st.loadEngagements);
  const litRegistre = useCanReadEngagements();

  const [vue, setVue] = useState<Vue>("reseau");
  const [charge, setCharge] = useState<HospitalLoad | "all">("all");
  const [categorie, setCategorie] = useState<HospitalKind | "all">("all");
  const [q, setQ] = useState("");
  const [ajout, setAjout] = useState(false);
  const [affecteurOpen, setAffecteurOpen] = useState(false);
  const canAdd = role === "superadmin" || role === "admin";

  useEffect(() => {
    if (litRegistre) void loadEngagements();
  }, [litRegistre, loadEngagements]);

  const reseau = useMemo(() => networkFigures(hospitals), [hospitals]);
  const parCategorie = useMemo(() => {
    const out: Partial<Record<HospitalKind, number>> = {};
    for (const h of hospitals) out[hospKind(h)] = (out[hospKind(h)] ?? 0) + 1;
    return out;
  }, [hospitals]);
  const nbCategories = HOSPITAL_KIND_ORDER.filter((x) => (parCategorie[x] ?? 0) > 0).length;

  // Ce que chaque établissement a de parti sur un incident (vue « Engagements »).
  const engages = useMemo(() => (board ? engagedByHolder(board.open, "hospital") : []), [board]);
  const totalEngages = engages.reduce((sum, e) => sum + e.total, 0);

  const motif = q.trim().toLocaleLowerCase("fr");
  const vues = useMemo(
    () =>
      hospitals.filter(
        (h) => (charge === "all" || hospitalLoad(h) === charge) && (categorie === "all" || hospKind(h) === categorie) && (!motif || correspond(h, motif, net)),
      ),
    [hospitals, charge, categorie, motif, net],
  );
  const enCours = !loaded && hospitals.length === 0;

  // Les rangs : un par catégorie, le réseau militaire d'abord ; dans un rang,
  // les plus chargés en tête (ce qu'on ne peut plus solliciter), les non
  // déclarés à la fin.
  const rangs = useMemo(() => {
    const parKind = new Map<HospitalKind, Hospital[]>();
    for (const h of vues) {
      const key = hospKind(h);
      parKind.set(key, [...(parKind.get(key) ?? []), h]);
    }
    return HOSPITAL_KIND_ORDER.filter((key) => parKind.has(key)).map((key) => ({
      key,
      list: [...parKind.get(key)!].sort((a, b) => (hospitalOccupancy(b) ?? -1) - (hospitalOccupancy(a) ?? -1) || a.nom.localeCompare(b.nom, "fr")),
    }));
  }, [vues]);

  const sat = reseau.byLoad.saturated;
  const caption =
    reseau.declared === 0
      ? net.caption_unknown
      : tpl(sat === 0 ? net.caption_none : sat === 1 ? net.caption_one : net.caption, { s: n(sat), beds: n(reseau.free) });
  const nonDeclares = reseau.byLoad.unknown;
  const surTotal = (total: number) => tpl(k.of, { t: n(total) });

  const vuesOptions: SegmentedOption<Vue>[] = [
    { value: "reseau", label: net.view_network, count: hospitals.length },
    { value: "synthese", label: net.view_summary },
    ...(litRegistre ? [{ value: "engagements" as const, label: net.view_engagements, count: board ? totalEngages : undefined }] : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* --- bandeau de télémétrie du réseau ------------------------------ */}
      <ConsoleBand
        eyebrow={tpl(net.eyebrow, { n: n(hospitals.length), k: n(nbCategories) })}
        caption={enCours ? undefined : caption}
        format={n}
        metrics={[
          {
            key: "facilities",
            label: net.m_facilities,
            value: enCours ? "—" : n(hospitals.length),
            sub: nonDeclares > 0 ? tpl(net.m_unreported, { n: n(nonDeclares) }) : undefined,
          },
          {
            key: "beds",
            label: net.m_free_beds,
            value: reseau.declared ? n(reseau.free) : "—",
            sub: reseau.declared ? surTotal(reseau.beds) : undefined,
            signal: reseau.occupancy === null ? undefined : LOAD_SIGNAL[loadOfOccupancy(reseau.occupancy)],
          },
          {
            key: "icu",
            label: net.m_icu_free,
            value: reseau.declared ? n(reseau.icuFree) : "—",
            sub: reseau.declared ? surTotal(reseau.icu) : undefined,
            signal: reseau.icu > 0 ? (reseau.icuFree === 0 ? "crit" : (100 * reseau.icuFree) / reseau.icu < 8 ? "warn" : undefined) : undefined,
          },
          {
            key: "occupancy",
            label: net.m_occupancy,
            value: reseau.occupancy === null ? "—" : pct(reseau.occupancy),
            signal: reseau.occupancy === null ? undefined : LOAD_SIGNAL[loadOfOccupancy(reseau.occupancy)],
          },
          { key: "saturated", label: net.m_saturated, value: reseau.declared ? n(sat) : "—", signal: sat > 0 ? "crit" : undefined },
        ]}
        rail={HOSPITAL_LOADS.filter((l) => l !== "unknown" || nonDeclares > 0).map((l) => ({ key: l, label: net.load_pl[l], value: reseau.byLoad[l], signal: LOAD_SIGNAL[l] }))}
        railLabel={net.rail_label}
        activeSegment={charge === "all" ? null : charge}
        onSegment={(key) => {
          setCharge((key as HospitalLoad | null) ?? "all");
          setVue("reseau");
        }}
        actions={
          <>
            {canAdd && (
              <button type="button" className="btn-primaire text-sm max-sm:flex-1" onClick={() => setAjout(true)}>
                <Icon path={UI_ICONS.plus} size={15} />
                {t.add_hosp}
              </button>
            )}
            {/* L'affecteur n'est pas une vue : c'est un OUTIL qu'on ouvre par-dessus l'écran. */}
            <button type="button" onClick={() => setAffecteurOpen(true)} className="btn-secondaire cible-tactile text-[13px] max-sm:flex-1">
              <Icon path={UI_ICONS.target} size={15} strokeWidth={2} />
              <span className="tracking-wide">{t.af_launcher}</span>
            </button>
          </>
        }
      />

      {/* --- barre d'outils : vues, recherche, catégories ------------------ */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={vuesOptions} value={vue} onChange={setVue} label={net.views} />
          <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
            {/* Taper une recherche ramène au réseau : chercher sans voir où l'on cherche n'apprend rien. */}
            <Recherche
              value={q}
              onChange={(v) => {
                setQ(v);
                if (v.trim() && vue !== "reseau") setVue("reseau");
              }}
              label={t.hn_search}
              className="min-w-0 max-sm:basis-full sm:w-80"
            />
          </div>
        </div>
        {vue === "reseau" && hospitals.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <FilterChips<HospitalKind | "all">
              label={net.filter_kind}
              value={categorie}
              onChange={setCategorie}
              format={n}
              options={[
                { value: "all", label: k.all, count: hospitals.length },
                ...HOSPITAL_KIND_ORDER.filter((key) => (parCategorie[key] ?? 0) > 0).map((key) => ({
                  value: key,
                  code: net.kinds[key].code,
                  label: net.kinds[key].short,
                  count: parCategorie[key] ?? 0,
                })),
              ]}
            />
            {(charge !== "all" || categorie !== "all" || motif) && (
              <p className="ms-auto flex items-center gap-3 text-xs tabular-nums text-fg-2" aria-live="polite">
                {tpl(k.shown, { n: n(vues.length), total: n(hospitals.length) })}
                <button
                  type="button"
                  className="cible-tactile inline-flex items-center font-medium text-accent hover:underline"
                  onClick={() => {
                    setCharge("all");
                    setCategorie("all");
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

      {/* --- le réseau, rangé par catégorie -------------------------------- */}
      {vue === "reseau" &&
        (enCours ? (
          <Chargement />
        ) : vues.length === 0 ? (
          <EmptyState carte label={hospitals.length === 0 ? (loaded ? s.hn_empty : s.hn_loading) : k.no_match} />
        ) : (
          renderRangs()
        ))}

      {/* La synthèse du réseau, entière : occupation par service et par réseau, synthèse rédigée. */}
      {vue === "synthese" && <HospinetIAPanel />}

      {vue === "engagements" && <HospitalsEngagements onOpen={onOpen} />}

      {/* --- modales ------------------------------------------------------- */}
      <AddHospitalModal open={ajout} onClose={() => setAjout(false)} />
      <Modal open={affecteurOpen} onClose={() => setAffecteurOpen(false)} size="2xl" title={`${t.af_launcher} · ${t.nav_hosp}`}>
        <HospinetAffecteurIA />
      </Modal>
    </div>
  );

  /** Les rangs du réseau : un par catégorie, ses cartes en grille. */
  function renderRangs() {
    return (
      <div className="flex flex-col gap-6">
        {rangs.map((r) => {
          const cat = net.kinds[r.key];
          const chiffres = networkFigures(r.list);
          const satures = chiffres.byLoad.saturated;
          const summary =
            chiffres.declared === 0
              ? tpl(net.group_summary_unknown, { beds: n(r.list.reduce((sum, h) => sum + h.lits, 0)) })
              : tpl(satures === 0 ? net.group_summary_none : satures === 1 ? net.group_summary_one : net.group_summary, {
                  free: n(chiffres.free),
                  beds: n(chiffres.beds),
                  s: n(satures),
                });
          return (
            <NodeGroup
              key={r.key}
              title={cat.name}
              count={r.list.length}
              insignia={<Insignia size="md" code={cat.code} icon={HOSPITAL_KIND_ICONS[r.key]} />}
              summary={summary}
              rail={HOSPITAL_LOADS.map((l) => ({ key: l, value: chiffres.byLoad[l], signal: LOAD_SIGNAL[l] }))}
              limit={9}
            >
              {r.list.map((h) => {
                const load = hospitalLoad(h);
                const occ = hospitalOccupancy(h);
                const libres = assignableBeds(h);
                const rea = freeIcu(h);
                return (
                  <NodeCard
                    key={h.id}
                    id={h.id}
                    title={h.nom}
                    place={[h.ville, h.region].filter(Boolean).join(" · ")}
                    openLabel={tpl(k.open_record, { name: h.nom })}
                    status={{ label: net.load[load], signal: LOAD_SIGNAL[load] }}
                    insignia={<Insignia size="xs" code={cat.code} title={cat.name} />}
                    meter={{ label: net.card_occupancy, value: occ, signal: LOAD_SIGNAL[load], display: occ === null ? undefined : pct(occ) }}
                    stats={[
                      // Libres = armés − occupés − RÉSERVÉS : une EVASAN acceptée mais pas encore arrivée tient déjà son lit (P2-b).
                      { label: net.stat_free_beds, value: libres === null ? "—" : n(libres), sub: libres === null ? undefined : surTotal(h.lits), signal: libres === 0 ? "crit" : undefined },
                      { label: net.stat_icu_free, value: rea === null ? "—" : n(rea), sub: rea === null ? undefined : surTotal(h.rea), signal: rea === 0 && h.rea > 0 ? "crit" : undefined },
                      { label: net.stat_staff, value: occ === null ? "—" : n(h.staff) },
                    ]}
                    note={(h.reserved ?? 0) > 0 ? { label: tpl(s.hn_reserved, { n: n(h.reserved ?? 0) }), signal: "info" } : undefined}
                    onOpen={() => onOpen(h.id)}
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
