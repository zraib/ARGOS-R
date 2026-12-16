"use client";

// ============================================================================
// IRIS — Hospinet : le réseau hospitalier et la gestion de chaque établissement
//
// Deux vues (synthèse du réseau, liste des établissements) et la fiche d'un
// établissement par-dessus la liste. La fiche réunit ce qu'un directeur ou
// une cellule de crise lit d'un coup d'œil : lits et services, personnel
// nominatif (et les équipes qu'il permet de former), véhicules, hôpitaux de
// campagne, engagements en cours sur des incidents ; et les gestes de
// gestion : modifier les chiffres déclarés, effacer un établissement (le
// serveur refuse tant qu'il tient quelque chose, et dit quoi).
// `?hopital=<id>` ouvre directement la fiche d'un établissement (ADR 0032).
// ============================================================================

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Segmented } from "@/components/ui/Segmented";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hospitalDetail } from "@/lib/derive";
import { useHospitalWards } from "@/lib/useHospitalWards";
import { EmptyState } from "@/components/ui/EmptyState";
import { AddHospitalModal } from "@/components/org/AddEntityModals";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { DT, Gauge, LOAD_FILL, LOAD_TEXT, LOAD_TONE, choiceCls, type LoadLevel } from "@/components/responsibility/Shared";
import { Modal } from "@/components/ui/Modal";
import { HealthGlyph } from "@/components/health/HealthGlyph";
import { HospinetIAPanel } from "@/components/health/HospinetIAPanel";
import { HospinetAffecteurIA } from "@/components/health/HospinetAffecteurIA";
import { occLabelKey, occLevel } from "@/components/health/parts/shared";
import { HOSPITAL_KINDS, hospKind, hospitalTypeLabel, isReported, kindLabel, occupancyPct } from "@/lib/hospitals";
import { HospitalDeathModal } from "@/components/morgue/HospitalDeathModal";
import { FieldHospitalsPanel } from "@/components/field-hospitals/FieldHospitalsPanel";
import { freePlaces, nearestSites, sitesOfHospital } from "@/lib/morgue";
import { api } from "@/lib/api";
import type { HospitalKind, MortuaryRecord } from "@/lib/types";
import { HREF } from "@/lib/nav";
import { StatTile } from "@/components/ui/StatTile";
import { MembersPanel, VehiclesPanel } from "@/components/roster/RosterPanels";
import { EraseEntityButton, useCanErase } from "@/components/registres/EraseEntity";
import { HolderRosterScope } from "@/components/soins/HolderRosterScope";
import { StaffingSummary } from "@/components/soins/StaffingSummary";
import { FleetSummary } from "@/components/soins/FleetSummary";
import { HolderEngagements, useCanReadEngagements } from "@/components/soins/HolderEngagements";
import { EditHospitalModal } from "@/components/soins/EditHospitalModal";
import { useCanEditEntity, useCanReadRoster } from "@/components/soins/rights";
import { holderEngagements } from "@/lib/soins";

type Tab = "staff" | "beds" | "veh" | "field" | "eng";
type Vue = "apercu" | "etabs";

/** Teinte de tuile au palier de charge. */
const LEVEL_TINT: Record<LoadLevel, "green" | "amber" | "danger"> = { ok: "green", tight: "amber", critical: "danger" };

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
  const s = m.sante;
  const hospitals = useArgos((st) => st.hospitals);
  const domainLoaded = useArgos((st) => st.domainLoaded);
  const role = useArgos((st) => st.role);
  const selHosp = useArgos((st) => st.selHosp);
  const setSelHosp = useArgos((st) => st.setSelHosp);
  const fieldHosps = useArgos((st) => st.fieldHosps);
  // Lits par service : services déclarés de chaque établissement (`/hospitals/:id/wards`).
  const wardsByHosp = useHospitalWards();
  const [tab, setTab] = useState<Tab>("staff");
  // Deux vues : la synthèse du réseau, et la liste des établissements. La
  // synthèse et la liste ne s'empilent pas — il fallait dérouler tout le
  // panneau de synthèse pour atteindre les établissements.
  const [vue, setVue] = useState<Vue>("apercu");
  const [adding, setAdding] = useState(false);
  const [affecteurOpen, setAffecteurOpen] = useState(false);
  // Filtres de la liste : le référentiel compte plus de cent établissements —
  // catégorie et recherche libre les rendent exploitables.
  const [kindFilter, setKindFilter] = useState<HospitalKind | "all">("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  // Lien direct vers une fiche : `?hopital=H4`. La fiche ouverte depuis la
  // liste écrit son lien dans l'adresse (à copier, à envoyer), la fermeture
  // l'efface.
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const lien = params.get("hopital");
  useEffect(() => {
    if (!lien) return;
    setVue("etabs");
    setSelHosp(lien);
  }, [lien, setSelHosp]);

  const canManage = role === "superadmin" || role === "admin";
  const hosp = selHosp ? hospitals.find((h) => h.id === selHosp) : null;
  const canEdit = useCanEditEntity("hospital", hosp?.id);
  // Un responsable devant l'établissement d'un autre ne lit ni sa liste
  // nominative ni son parc : les deux onglets disparaissent, la fiche
  // s'ouvre sur les lits.
  const canReadRoster = useCanReadRoster("hospital", hosp?.id);
  const canErase = useCanErase("hospital");
  const canReadEngagements = useCanReadEngagements();
  const membres = useArgos((st) => st.holderMembers);
  const vehicules = useArgos((st) => st.holderVehicles);
  const board = useArgos((st) => st.engagementsBoard);
  const loadEngagements = useArgos((st) => st.loadEngagements);
  // Le registre des engagements, lu à l'ouverture d'une fiche : l'onglet
  // affiche combien de personnes et de véhicules sont partis.
  const ficheOuverte = hosp?.id ?? null;
  useEffect(() => {
    if (ficheOuverte && canReadEngagements) void loadEngagements();
  }, [ficheOuverte, canReadEngagements, loadEngagements]);
  // Décès en établissement → site mortuaire : qui peut écrire sur Hospinet
  // le déclare ; les transferts annoncés par cet établissement s'affichent
  // jusqu'à leur réception (registre du service morgue).
  const morgues = useArgos((st) => st.morgues);
  const [deathOpen, setDeathOpen] = useState(false);
  const [registry, setRegistry] = useState<MortuaryRecord[]>([]);
  const canDeclare = role === "superadmin" || role === "admin" || role === "greencell" || role === "resp_hospital";
  const hospId = hosp?.id ?? null;
  const nbSites = morgues.length;
  useEffect(() => {
    if (!hospId || nbSites === 0) return;
    let vivant = true;
    void api.getMortuaryRegistry().then((res) => {
      if (vivant && Array.isArray(res.data)) setRegistry(res.data);
    });
    return () => {
      vivant = false;
    };
  }, [hospId, nbSites, deathOpen]);
  const transfertsEnCours = hosp ? registry.filter((r) => r.origin?.kind === "hospital" && r.origin.id === hosp.id && r.pendingReceipt) : [];
  // La morgue suit la logique de l'hôpital : celle(s) rattachée(s) à l'établissement, sinon la plus indiquée de sa région.
  const morguesRattachees = hosp ? sitesOfHospital(hosp.id, morgues) : [];
  const morgueIndiquee = hosp && morguesRattachees.length === 0 ? nearestSites(hosp.ll, morgues, registry, { region: hosp.region })[0]?.site : undefined;

  // Nombre d'établissements par catégorie (puces de filtre).
  const counts = useMemo(() => {
    const c: Partial<Record<HospitalKind, number>> = {};
    for (const h of hospitals) {
      const k = hospKind(h);
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [hospitals]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hospitals.filter((h) => {
      if (kindFilter !== "all" && hospKind(h) !== kindFilter) return false;
      if (!q) return true;
      return [h.nom, h.ville, h.region, h.province, h.type].some((v) => v?.toLowerCase().includes(q));
    });
  }, [hospitals, kindFilter, query]);

  // Nombres et pourcentages dans la langue de l'écran.
  const { n: nf, pct: pourcent } = useFormat();

  // Lits libres et occupation : seulement sur les établissements qui ont
  // DÉCLARÉ leur occupation. Les autres n'ont pas « tous leurs lits libres ».
  const declares = hospitals.filter(isReported);
  const litsTot = declares.reduce((n, h) => n + h.lits, 0);
  const litsOcc = declares.reduce((n, h) => n + h.occ, 0);
  const litsLibres = declares.reduce((n, h) => n + Math.max(0, h.lits - h.occ - (h.reserved ?? 0)), 0);
  const reaTot = declares.reduce((n, h) => n + h.rea, 0);
  const reaLibres = declares.reduce((n, h) => n + Math.max(0, h.rea - h.reaOcc), 0);
  const occPct = litsTot > 0 ? Math.round((100 * litsOcc) / litsTot) : null;
  const reaPct = reaTot > 0 ? Math.round((100 * (reaTot - reaLibres)) / reaTot) : null;
  const nonDeclares = hospitals.length - declares.length;
  const sousTitre = nonDeclares > 0 ? tpl(t.kpi_beds_unreported, { n: nf(nonDeclares) }) : undefined;
  // « sur N », suivi du nombre d'établissements qui n'ont rien déclaré : le
  // total ne couvre alors qu'une partie du réseau, et la tuile le dit.
  const sousTuile = (total: number) =>
    [declares.length ? tpl(s.hn_free_of, { t: nf(total) }) : null, sousTitre].filter(Boolean).join(" · ") || undefined;
  const filtered = kindFilter !== "all" || query.trim() !== "";

  const open = (id: string) => {
    setTab("staff");
    setSelHosp(id);
    router.replace(`${pathname}?hopital=${encodeURIComponent(id)}`, { scroll: false });
  };
  const fermer = () => {
    setSelHosp(null);
    setEditing(false);
    if (lien) router.replace(pathname, { scroll: false });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* --- chiffres clés du réseau ---------------------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.hn_facilities} value={nf(hospitals.length)} icon={NAV_ICONS.hospitals} tint="gray" />
        <StatTile
          label={t.beds_free}
          value={declares.length ? nf(litsLibres) : "—"}
          icon={UI_ICONS.beds}
          tint={occPct === null ? "gray" : LEVEL_TINT[occLevel(occPct)]}
          sub={sousTuile(litsTot)}
        />
        <StatTile
          label={t.icu}
          value={declares.length ? nf(reaLibres) : "—"}
          icon={UI_ICONS.heart}
          tint={reaPct === null ? "gray" : LEVEL_TINT[occLevel(reaPct)]}
          sub={sousTuile(reaTot)}
        />
        <StatTile
          label={t.occupancy}
          value={occPct === null ? "—" : pourcent(occPct)}
          icon={UI_ICONS.activity}
          tint={occPct === null ? "gray" : LEVEL_TINT[occLevel(occPct)]}
          sub={occPct === null ? t.hosp_not_reported : m.hospinet[occLabelKey(occPct)]}
        />
      </div>

      {/* --- barre d'outils : vue à gauche, recherche et actions à droite ----- */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<Vue>
          label={s.hn_view_label}
          value={vue}
          onChange={setVue}
          options={[
            { value: "apercu", label: t.hn_tab_overview },
            { value: "etabs", label: t.hn_facilities, count: hospitals.length },
          ]}
        />
        <div className="ms-auto flex flex-wrap items-center gap-2 max-sm:w-full">
          {/* Toujours visible : taper conduit à la liste, d'où que l'on parte. */}
          <div className="relative max-sm:w-full sm:w-[280px]">
            <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
            <input
              className="input-champ ps-9 text-base md:text-sm"
              placeholder={t.hn_search}
              aria-label={t.hn_search}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim()) setVue("etabs");
              }}
            />
          </div>
          {canManage && (
            <button type="button" className="btn-primaire text-sm max-sm:flex-1" onClick={() => setAdding(true)}>
              <Icon path={UI_ICONS.plus} size={15} />
              {t.add_hosp}
            </button>
          )}
          <button type="button" onClick={() => setAffecteurOpen(true)} className="btn-secondaire cible-tactile text-[13px] max-sm:flex-1">
            <Icon path={UI_ICONS.target} size={15} strokeWidth={2} />
            <span className="tracking-wide">{t.af_launcher}</span>
          </button>
        </div>
      </div>

      {/* --- vue d'ensemble : synthèse et occupation du réseau ----------------- */}
      {vue === "apercu" && <HospinetIAPanel />}

      {/* --- établissements : filtres de catégorie puis cartes ----------------- */}
      {vue === "etabs" && (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {/* Les puces défilent sur une ligne au téléphone plutôt que de se
                replier sur quatre et de repousser la liste hors de l'écran. La
                marge négative reprend la marge de la page (12 px), pas plus. */}
            <div role="group" aria-label={s.hn_filters_label} className="-mx-3 flex min-w-0 gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
              <button type="button" className={choiceCls(kindFilter === "all")} aria-pressed={kindFilter === "all"} onClick={() => setKindFilter("all")}>
                {t.flt_all}
                <span className="font-normal tabular-nums">{nf(hospitals.length)}</span>
              </button>
              {HOSPITAL_KINDS.filter((k) => (counts[k.kind] ?? 0) > 0).map((k) => (
                <button key={k.kind} type="button" className={choiceCls(kindFilter === k.kind)} aria-pressed={kindFilter === k.kind} onClick={() => setKindFilter(k.kind)}>
                  <HealthGlyph kind={k.kind} size={16} />
                  {kindLabel(k.kind, s)}
                  <span className="font-normal tabular-nums">{nf(counts[k.kind] ?? 0)}</span>
                </button>
              ))}
            </div>
            <p className="ms-auto flex items-center gap-3 text-xs tabular-nums text-fg-2" aria-live="polite">
              {tpl(s.hn_shown, { n: nf(shown.length), total: nf(hospitals.length) })}
              {filtered && (
                <button type="button" className="cible-tactile inline-flex items-center font-medium text-accent hover:underline" onClick={() => { setKindFilter("all"); setQuery(""); }}>
                  {s.hn_reset_filters}
                </button>
              )}
            </p>
          </div>

          {/* Titre de niveau 2, hors écran : les cartes portent des titres de niveau 3. */}
          <h2 className="sr-only">{t.hn_facilities}</h2>
          {hospitals.length === 0 ? (
            <EmptyState carte label={domainLoaded ? s.hn_empty : s.hn_loading} />
          ) : shown.length === 0 ? (
            <EmptyState carte label={s.hn_none_match} />
          ) : (
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((h) => {
                const pct = occupancyPct(h);
                const level = pct === null ? null : occLevel(pct);
                const libres = Math.max(0, h.lits - h.occ - (h.reserved ?? 0));
                return (
                  <li
                    key={h.id}
                    className="carte group relative flex flex-col gap-3 p-4 transition-[border-color,box-shadow] duration-150 focus-within:border-sec/50 hover:border-sec/50 hover:shadow-raised"
                  >
                    <div className="flex items-start gap-3">
                      <HealthGlyph kind={hospKind(h)} size={26} />
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-sm font-semibold leading-snug text-fg">
                          {/* Le bouton du titre couvre toute la carte : un seul geste, une seule cible. */}
                          <button type="button" className="text-start outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[rgb(var(--focus))]" onClick={() => open(h.id)}>
                            <span dir="auto">{h.nom}</span>
                          </button>
                        </h3>
                        {/* Lieu et type viennent des données : leur direction suit leur écriture. */}
                        <p dir="auto" className="mt-0.5 truncate text-xs text-fg-2 [text-align:match-parent]">
                          {h.ville}
                          {h.region ? ` · ${h.region}` : ""}
                        </p>
                        <p dir="auto" className="truncate text-xs text-fg-3 [text-align:match-parent]">{hospitalTypeLabel(h, s)}</p>
                      </div>
                      <span className="shrink-0">
                        {level === null ? <Pill tone="gray" label={s.hn_state_unknown} /> : <Pill tone={LOAD_TONE[level]} label={m.hospinet[occLabelKey(pct!)]} />}
                      </span>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-baseline justify-between text-xs">
                        <span className="text-fg-2">{t.occupancy}</span>
                        <span className={`text-base font-semibold tabular-nums ${level === null ? "text-fg-3" : LOAD_TEXT[level]}`}>{pct === null ? "—" : pourcent(pct)}</span>
                      </div>
                      <ProgressBar value={pct ?? 0} fill={level === null ? "bg-surface-3" : LOAD_FILL[level]} height="h-2" />
                    </div>

                    <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3">
                      <div className="min-w-0">
                        <dt className="truncate text-xs text-fg-3">{s.hn_free_beds}</dt>
                        {/* Libres = armés − occupés − RÉSERVÉS : une EVASAN acceptée
                            mais pas encore arrivée tient déjà son lit (P2-b). */}
                        <dd className="text-sm font-semibold tabular-nums text-fg">
                          {pct === null ? "—" : nf(libres)}
                          {pct !== null && <span className="font-normal text-fg-3"> {tpl(s.hn_free_of, { t: nf(h.lits) })}</span>}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="truncate text-xs text-fg-3">{t.icu}</dt>
                        <dd className="text-sm font-semibold tabular-nums text-fg">
                          {pct === null ? "—" : nf(h.rea - h.reaOcc)}
                          {pct !== null && <span className="font-normal text-fg-3"> {tpl(s.hn_free_of, { t: nf(h.rea) })}</span>}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="truncate text-xs text-fg-3">{t.staff}</dt>
                        <dd className="text-sm font-semibold tabular-nums text-fg">{pct === null ? "—" : nf(h.staff)}</dd>
                      </div>
                    </dl>
                    {(h.reserved ?? 0) > 0 && (
                      <p className="-mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{tpl(s.hn_reserved, { n: nf(h.reserved ?? 0) })}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <AddHospitalModal open={adding} onClose={() => setAdding(false)} />
      <Modal open={affecteurOpen} onClose={() => setAffecteurOpen(false)} size="2xl" title={`${t.af_launcher} · ${t.nav_hosp}`}>
        <HospinetAffecteurIA />
      </Modal>

      {/* La fiche s'ouvre PAR-DESSUS la liste (ou le classement de l'affecteur) :
          on la referme et l'on retrouve sa recherche là où on l'avait laissée. */}
      <Modal open={!!hosp} onClose={fermer} size="xl" title={hosp?.nom ?? ""}>
        {hosp && renderRecord()}
      </Modal>
      {/* La liste nominative et le parc de l'établissement ouvert. */}
      {hosp && canReadRoster && <HolderRosterScope kind="hospital" id={hosp.id} />}
      {hosp && editing && <EditHospitalModal hospital={hosp} onClose={() => setEditing(false)} />}
      {hosp && deathOpen && (
        <HospitalDeathModal hospital={hosp} sites={morgues} records={registry} onClose={() => setDeathOpen(false)} onDone={() => setDeathOpen(false)} />
      )}
    </div>
  );

  /**
   * Fiche d'un établissement : état, chiffres déclarés, rubriques, morgue de
   * rattachement. Simple fonction de rendu, pas un composant : déclarée dans la
   * page, elle serait recréée à chaque rendu et remonterait toute la fiche.
   */
  function renderRecord() {
    if (!hosp) return null;
    const { beds } = hospitalDetail(hosp, wardsByHosp[hosp.id], t);
    const fieldCount = fieldHosps.filter((f) => f.hid === hosp.id).length;
    const aLui = (v: { holderKind: string; holderId: string } | null) => !!v && v.holderKind === "hospital" && v.holderId === hosp.id;
    const nbPersonnes = aLui(membres) ? membres!.members.length : undefined;
    const nbVehicules = aLui(vehicules) ? vehicules!.vehicles.length : undefined;
    const repli: Tab = canReadRoster ? "staff" : "beds";
    const ongletCourant: Tab =
      (tab === "eng" && !canReadEngagements) || ((tab === "staff" || tab === "veh") && !canReadRoster) ? repli : tab;
    const nbEngages = board ? holderEngagements(board.open, "hospital", hosp.id).length : undefined;
    const declare = isReported(hosp);
    const pct = occupancyPct(hosp);
    const level = pct === null ? null : occLevel(pct);
    const nr = <span className="text-sm font-medium text-fg-3">{t.hosp_not_reported}</span>;
    const stat = (label: string, value: ReactNode, sub?: string) => (
      <div className="rounded-xl border border-line bg-surface-2 p-3">
        <dt className={DT}>{label}</dt>
        <dd className="mt-1 text-xl font-semibold leading-tight tabular-nums text-fg">
          {value}
          {sub && <span className="text-sm font-normal text-fg-3"> {sub}</span>}
        </dd>
      </div>
    );

    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <HealthGlyph kind={hospKind(hosp)} size={30} />
          <p className="min-w-0 flex-1 basis-48 text-[13px] text-fg-2">
            <span dir="auto">{hospitalTypeLabel(hosp, s)}</span> · <span dir="auto">{hosp.ville}</span>
            {hosp.region ? (
              <>
                {" · "}
                <span dir="auto">{hosp.region}</span>
              </>
            ) : null}
          </p>
          {level === null ? <Pill tone="gray" label={s.hn_state_unknown} /> : <Pill tone={LOAD_TONE[level]} label={m.hospinet[occLabelKey(pct!)]} />}
        </div>

        {/* Gestes de gestion : seulement ceux que la matrice permet au compte. */}
        {(canEdit || canErase) && (
          <div role="group" aria-label={m.soins.record_actions} className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button type="button" className="btn-secondaire cible-tactile px-3 py-1.5 text-[13px]" onClick={() => setEditing(true)}>
                <Icon path={UI_ICONS.edit} size={14} />
                {m.soins.edit}
              </button>
            )}
            <EraseEntityButton kind="hospital" id={hosp.id} name={hosp.nom} onErased={fermer} className="ms-auto" />
          </div>
        )}

        <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {stat(t.beds_total, nf(hosp.lits))}
          {/* Sans déclaration, l'occupation n'est pas connue : « non renseigné ». */}
          {stat(t.beds_occ, declare ? nf(hosp.occ) : nr)}
          {stat(t.beds_free, declare ? nf(Math.max(0, hosp.lits - hosp.occ)) : nr)}
          {stat(t.icu, declare ? nf(hosp.rea - hosp.reaOcc) : nr, declare ? tpl(s.hn_free_of, { t: nf(hosp.rea) }) : undefined)}
        </dl>
        {declare && pct !== null && <Gauge label={t.occupancy} value={hosp.occ} total={hosp.lits} pct={pct} level={occLevel(pct)} height="h-2.5" />}

        {/* Le directeur et son état de connexion — seuls les établissements
            militaires ont un responsable désigné ; sans lui, rien n'est dit. */}
        <ResponsibleCard kind="hospital" entityId={hosp.id} hideIfNone afterContact={fermer} />

        <Segmented<Tab>
          label={s.hn_detail_tabs}
          value={ongletCourant}
          onChange={setTab}
          className="self-start"
          options={[
            ...(canReadRoster ? [{ value: "staff" as const, label: m.soins.tab_staff, count: nbPersonnes }] : []),
            { value: "beds" as const, label: t.beds, count: beds.length },
            ...(canReadRoster ? [{ value: "veh" as const, label: m.soins.tab_vehicles, count: nbVehicules }] : []),
            { value: "field" as const, label: t.field, count: fieldCount },
            ...(canReadEngagements ? [{ value: "eng" as const, label: m.soins.tab_engagements, count: nbEngages }] : []),
          ]}
        />

        {/* Personnel nominatif de l'établissement (ADR 0032) : l'effectif par
            catégorie, les équipes formables, puis la liste elle-même. */}
        {ongletCourant === "staff" && (
          <div className="flex flex-col gap-4">
            <StaffingSummary kind="hospital" />
            <MembersPanel />
          </div>
        )}

        {ongletCourant === "beds" &&
          (beds.length === 0 ? (
            <EmptyState label={t.wards_none} />
          ) : (
            <ul className="flex flex-col gap-3.5 rounded-xl border border-line bg-surface-2 p-4">
              {beds.map((b, i) => (
                <li key={i}>
                  <Gauge label={b.name} value={Number(b.occ)} total={Number(b.total)} pct={Math.round(b.pctNum)} level={occLevel(b.pctNum)} />
                </li>
              ))}
            </ul>
          ))}

        {/* Véhicules : la flotte immatriculée (état, engagement) et la flotte
            déclarée sur la fiche, qui ne se confondent pas. */}
        {ongletCourant === "veh" && (
          <div className="flex flex-col gap-4">
            <FleetSummary hospital={hosp} />
            <VehiclesPanel />
          </div>
        )}

        {/* Hôpitaux de campagne de l'établissement, tenus par le serveur
            (ADR 0027) : déploiement, occupation déclarée, repli. */}
        {ongletCourant === "field" && <FieldHospitalsPanel hospitalId={hosp.id} />}

        {/* Qui, de l'établissement, est parti sur un incident ; libérer. */}
        {ongletCourant === "eng" && <HolderEngagements kind="hospital" id={hosp.id} name={hosp.nom} />}

        {/* Décès en établissement : le corps part vers un site mortuaire,
            réception à confirmer là-bas — la traçabilité commence ici. */}
        {morgues.length > 0 && (
          <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[13px] font-semibold text-fg">
                <Icon path={NAV_ICONS.morgue} size={15} className="text-fg-3" />
                {m.morgue.hosp_block}
              </h3>
              <Link href={HREF.morgue} className="text-xs font-medium text-accent hover:underline">
                {m.morgue.open_service}
              </Link>
            </div>
            <ul className="flex flex-col gap-1 text-[13px] text-fg-2">
              {morguesRattachees.length > 0 ? (
                morguesRattachees.map((site) => (
                  <li key={site.id}>
                    <span dir="auto" className="text-fg">{site.nom}</span> · {site.level === "regional" ? m.morgue.level_regional : m.morgue.level_city} ·{" "}
                    <span className="tabular-nums">{tpl(s.hn_svc_free, { f: nf(Math.max(0, freePlaces(site, registry))), t: nf(site.capacity) })}</span>
                  </li>
                ))
              ) : morgueIndiquee ? (
                <li>
                  {m.morgue.hosp_none} — {m.morgue.hosp_nearest}{" "}
                  <span dir="auto" className="text-fg">{morgueIndiquee.nom}</span> (<span dir="auto">{morgueIndiquee.ville}</span>)
                </li>
              ) : (
                <li>{m.morgue.hosp_none}</li>
              )}
            </ul>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3">
              {canDeclare && (
                <button type="button" onClick={() => setDeathOpen(true)} className="btn-secondaire cible-tactile px-3 py-1.5 text-[13px]">
                  {m.morgue.h_death}
                </button>
              )}
              <p className="min-w-0 flex-1 basis-48 text-xs text-fg-2">
                {transfertsEnCours.length === 0
                  ? m.morgue.h_none
                  : transfertsEnCours.map((r) => `${r.reference} — ${m.morgue.h_pending} ${morgues.find((x) => x.id === r.mid)?.nom ?? r.mid}`).join(" · ")}
              </p>
            </div>
          </section>
        )}
      </div>
    );
  }
}
