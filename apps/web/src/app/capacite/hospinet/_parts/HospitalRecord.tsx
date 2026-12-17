"use client";

// ============================================================================
// Hospinet — la fiche d'un établissement, en pleine page (ADR 0032)
//
// La même forme que la fiche d'une unité d'OPSnet : à gauche la colonne
// d'identité (catégorie, nom, lieu, état de charge, cadran d'occupation, les
// chiffres déclarés et le directeur), qui reste en vue ; à droite les volets
// qu'un directeur ou une cellule de crise ouvre l'un après l'autre :
// personnel nominatif et équipes formables, lits par service, véhicules,
// hôpitaux de campagne, engagements en cours, décès et morgue.
//
// Les gestes de gestion sont en haut, à côté du retour : modifier les
// chiffres déclarés (`hospinet:update`, et pour un responsable le sien
// seulement), effacer (le serveur refuse tant que l'établissement tient
// quelque chose, et dit quoi). Un responsable devant l'établissement d'un
// autre ne lit ni sa liste nominative ni son parc : ces volets disparaissent.
// ============================================================================

import { useEffect, useState } from "react";
import Link from "next/link";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hospitalDetail } from "@/lib/derive";
import { useHospitalWards } from "@/lib/useHospitalWards";
import { hospKind, hospitalTypeLabel, icuOccupancyPct } from "@/lib/hospitals";
import { HOSP_SATURATED, HOSP_TIGHT, assignableBeds, freeIcu, holderEngagements, hospitalLoad, hospitalOccupancy } from "@/lib/soins";
import { freePlaces, nearestSites, sitesOfHospital } from "@/lib/morgue";
import { api } from "@/lib/api";
import { HREF } from "@/lib/nav";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import type { Hospital, MortuaryRecord } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { ArcGauge, Dossier, DossierIdentity, FactList, Insignia, TickMeter, loadSignal, type Signal } from "@/components/console";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { EraseEntityButton, useCanErase } from "@/components/registres/EraseEntity";
import { MembersPanel, VehiclesPanel } from "@/components/roster/RosterPanels";
import { FieldHospitalsPanel } from "@/components/field-hospitals/FieldHospitalsPanel";
import { HospitalDeathModal } from "@/components/morgue/HospitalDeathModal";
import { HolderRosterScope } from "@/components/soins/HolderRosterScope";
import { StaffingSummary } from "@/components/soins/StaffingSummary";
import { FleetSummary } from "@/components/soins/FleetSummary";
import { HolderEngagements, useCanReadEngagements } from "@/components/soins/HolderEngagements";
import { EditHospitalModal } from "@/components/soins/EditHospitalModal";
import { useCanEditEntity, useCanReadRoster } from "@/components/soins/rights";
import { HOSPITAL_KIND_ICONS, LOAD_SIGNAL } from "@/components/soins/hospinetConsole";

export type HospitalTab = "staff" | "beds" | "veh" | "field" | "eng" | "morgue";

/** Identifiant de la région commutée par les onglets de la fiche. */
const VOLET = "hn-volet";

export function HospitalRecord({ hospital: hosp, onBack, initialTab }: { hospital: Hospital; onBack: () => void; initialTab?: HospitalTab }) {
  const t = useDict();
  const m = useModules();
  const s = m.sante;
  const so = m.soins;
  const net = so.net;
  const { n, pct, when } = useFormat();
  const role = useArgos((st) => st.role);
  const fieldHosps = useArgos((st) => st.fieldHosps);
  const membres = useArgos((st) => st.holderMembers);
  const vehicules = useArgos((st) => st.holderVehicles);
  const board = useArgos((st) => st.engagementsBoard);
  const loadEngagements = useArgos((st) => st.loadEngagements);
  const morgues = useArgos((st) => st.morgues);
  // Lits par service : services déclarés de chaque établissement (`/hospitals/:id/wards`).
  const wardsByHosp = useHospitalWards();

  const canEdit = useCanEditEntity("hospital", hosp.id);
  const canReadRoster = useCanReadRoster("hospital", hosp.id);
  const canErase = useCanErase("hospital");
  const canReadEngagements = useCanReadEngagements();
  // Qui peut écrire sur Hospinet déclare un décès en établissement.
  const canDeclare = role === "superadmin" || role === "admin" || role === "greencell" || role === "resp_hospital";

  const [tab, setTab] = useState<HospitalTab>(initialTab ?? "staff");
  const [editing, setEditing] = useState(false);
  const [deathOpen, setDeathOpen] = useState(false);
  const [registry, setRegistry] = useState<MortuaryRecord[]>([]);

  // Le registre des engagements, lu à l'ouverture : l'onglet dit combien de personnes et de véhicules sont partis.
  useEffect(() => {
    if (canReadEngagements) void loadEngagements();
  }, [hosp.id, canReadEngagements, loadEngagements]);

  // Décès en établissement → site mortuaire : les transferts annoncés par cet
  // établissement s'affichent jusqu'à leur réception (registre du service morgue).
  const nbSites = morgues.length;
  useEffect(() => {
    if (nbSites === 0) return;
    let vivant = true;
    void api.getMortuaryRegistry().then((res) => {
      if (vivant && Array.isArray(res.data)) setRegistry(res.data);
    });
    return () => {
      vivant = false;
    };
  }, [hosp.id, nbSites, deathOpen]);

  const kind = hospKind(hosp);
  const k = net.kinds[kind];
  const load = hospitalLoad(hosp);
  const signal = LOAD_SIGNAL[load];
  const occ = hospitalOccupancy(hosp);
  const declare = occ !== null;
  const libres = assignableBeds(hosp);
  const reaLibres = freeIcu(hosp);
  const reaPct = icuOccupancyPct(hosp);
  const reaSignal: Signal | undefined = reaPct !== null && reaPct >= HOSP_TIGHT ? loadSignal(reaPct, HOSP_SATURATED, HOSP_TIGHT) : undefined;
  const nr = <span className="font-normal text-fg-3">{t.hosp_not_reported}</span>;

  const { beds } = hospitalDetail(hosp, wardsByHosp[hosp.id], t);
  const fieldCount = fieldHosps.filter((f) => f.hid === hosp.id).length;
  const aLui = (v: { holderKind: string; holderId: string } | null) => !!v && v.holderKind === "hospital" && v.holderId === hosp.id;
  const nbPersonnes = aLui(membres) ? membres!.members.length : undefined;
  const nbVehicules = aLui(vehicules) ? vehicules!.vehicles.length : undefined;
  const engagesIci = board ? holderEngagements(board.open, "hospital", hosp.id) : undefined;
  const nbEngages = engagesIci?.length;
  const nbReleves = engagesIci?.filter((x) => x.relief).length ?? 0;

  const transfertsEnCours = registry.filter((r) => r.origin?.kind === "hospital" && r.origin.id === hosp.id && r.pendingReceipt);
  // La morgue suit la logique de l'hôpital : celle(s) rattachée(s) à l'établissement, sinon la plus indiquée de sa région.
  const morguesRattachees = sitesOfHospital(hosp.id, morgues);
  const morgueIndiquee = morguesRattachees.length === 0 ? nearestSites(hosp.ll, morgues, registry, { region: hosp.region })[0]?.site : undefined;

  const volets: SegmentedOption<HospitalTab>[] = [
    ...(canReadRoster ? [{ value: "staff" as const, label: so.tab_staff, count: nbPersonnes }] : []),
    { value: "beds" as const, label: t.beds, count: beds.length },
    ...(canReadRoster ? [{ value: "veh" as const, label: so.tab_vehicles, count: nbVehicules }] : []),
    { value: "field" as const, label: t.field, count: fieldCount },
    ...(canReadEngagements ? [{ value: "eng" as const, label: so.tab_engagements, count: nbEngages }] : []),
    ...(morgues.length > 0 ? [{ value: "morgue" as const, label: net.tab_morgue, count: transfertsEnCours.length || undefined }] : []),
  ];
  // Un onglet que le compte ne lit pas retombe sur le premier qu'il lit.
  const courant: HospitalTab = volets.some((o) => o.value === tab) ? tab : volets[0].value;

  const lieu = (
    <>
      <bdi>{hosp.ville}</bdi>
      {hosp.region && (
        <>
          <span className="text-fg-3"> · </span>
          <bdi>{hosp.region}</bdi>
        </>
      )}
    </>
  );

  return (
    <>
      <Dossier
        back={{ label: tpl(m.console.back_to, { name: t.nav_hosp }), onClick: onBack }}
        trail={
          <bdi dir="ltr">
            {k.code} · {hosp.id}
          </bdi>
        }
        actions={
          canEdit || canErase ? (
            <>
              {canEdit && (
                <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setEditing(true)}>
                  <Icon path={UI_ICONS.edit} size={14} />
                  {so.edit}
                </button>
              )}
              <EraseEntityButton kind="hospital" id={hosp.id} name={hosp.nom} onErased={onBack} />
            </>
          ) : undefined
        }
        identity={
          <DossierIdentity
            insignia={<Insignia size="lg" code={k.code} icon={HOSPITAL_KIND_ICONS[kind]} title={k.name} />}
            code={hosp.id}
            title={hosp.nom}
            place={lieu}
            status={{ label: net.load[load], signal }}
            gauge={
              <ArcGauge
                value={occ}
                signal={signal}
                label={net.gauge}
                display={occ === null ? undefined : pct(occ)}
                sub={declare ? tpl(net.gauge_sub, { occ: n(hosp.occ), beds: n(hosp.lits) }) : net.gauge_unknown}
              />
            }
          >
            <FactList
              facts={[
                { label: net.f_category, value: <bdi>{hospitalTypeLabel(hosp, s)}</bdi> },
                { label: net.f_beds, value: n(hosp.lits) },
                { label: net.f_free, value: libres === null ? nr : n(libres), signal: libres !== null && load === "saturated" ? "crit" : undefined },
                ...((hosp.reserved ?? 0) > 0 ? [{ label: net.f_reserved, value: n(hosp.reserved ?? 0), signal: "info" as const }] : []),
                {
                  label: net.f_icu,
                  value: reaLibres === null ? nr : tpl(net.x_of_y, { x: n(reaLibres), y: n(hosp.rea) }),
                  signal: reaSignal,
                },
                { label: net.f_staff, value: declare ? n(hosp.staff) : nr },
                { label: net.f_amb, value: n(hosp.amb) },
                { label: net.f_heli, value: n(hosp.heli) },
                ...(canReadEngagements
                  ? [{ label: m.console.opsnet.stat_engaged, value: nbEngages === undefined ? "…" : n(nbEngages), signal: nbEngages ? ("info" as const) : undefined }]
                  : []),
                ...(canReadEngagements && nbReleves > 0 ? [{ label: m.console.opsnet.m_relief, value: n(nbReleves), signal: "warn" as const }] : []),
                ...(hosp.reportedAt ? [{ label: net.f_reported, value: when(hosp.reportedAt) }] : []),
              ]}
            />
            {/* Le directeur et son état de connexion — seuls les établissements
                militaires ont un responsable désigné ; sans lui, rien n'est dit. */}
            <ResponsibleCard kind="hospital" entityId={hosp.id} entityName={hosp.nom} hideIfNone />
          </DossierIdentity>
        }
      >
        <Segmented<HospitalTab> options={volets} value={courant} onChange={setTab} label={s.hn_detail_tabs} controls={VOLET} className="self-start" />

        <div id={VOLET} role="tabpanel" aria-labelledby={`${VOLET}-${courant}`} className="flex min-w-0 flex-col gap-4">
          {/* Personnel nominatif (ADR 0032) : l'effectif par catégorie, les
              équipes formables, puis la liste elle-même. */}
          {courant === "staff" && (
            <>
              <div className="carte p-4">
                <StaffingSummary kind="hospital" />
              </div>
              <MembersPanel />
            </>
          )}

          {courant === "beds" &&
            (beds.length === 0 ? (
              <EmptyState carte label={t.wards_none} />
            ) : (
              <section className="carte flex flex-col gap-1 p-4" aria-labelledby="hn-lits">
                <h3 id="hn-lits" className="surtitre">
                  {net.tab_beds}
                </h3>
                <p className="mb-2 text-xs text-fg-2">{tpl(net.beds_hint, { s: pct(HOSP_SATURATED), t: pct(HOSP_TIGHT) })}</p>
                <ul className="flex flex-col divide-y divide-line">
                  {beds.map((b, i) => {
                    const sig = loadSignal(b.pctNum, HOSP_SATURATED, HOSP_TIGHT);
                    return (
                      <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-2.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
                        <span dir="auto" className="truncate text-[13px] font-medium text-fg [text-align:match-parent]">
                          {b.name}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-fg-2 sm:order-last">
                          {n(Number(b.occ))}/{n(Number(b.total))}
                        </span>
                        <TickMeter value={b.pctNum} signal={sig} label={b.name} display={pct(Math.round(b.pctNum))} size="sm" ticks={30} className="col-span-2 sm:col-span-1" />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

          {/* Véhicules : la flotte immatriculée (état, engagement) et la flotte
              déclarée sur la fiche, qui ne se confondent pas. */}
          {courant === "veh" && (
            <>
              <div className="carte p-4">
                <FleetSummary hospital={hosp} />
              </div>
              <VehiclesPanel />
            </>
          )}

          {/* Hôpitaux de campagne de l'établissement, tenus par le serveur
              (ADR 0027) : déploiement, occupation déclarée, repli. */}
          {courant === "field" && <FieldHospitalsPanel hospitalId={hosp.id} />}

          {/* Qui, de l'établissement, est parti sur un incident ; libérer. */}
          {courant === "eng" && <HolderEngagements kind="hospital" id={hosp.id} name={hosp.nom} />}

          {/* Décès en établissement : le corps part vers un site mortuaire,
              réception à confirmer là-bas — la traçabilité commence ici. */}
          {courant === "morgue" && (
            <section className="carte flex flex-col gap-3 p-4" aria-labelledby="hn-morgue">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="hn-morgue" className="flex items-center gap-2 text-[13px] font-semibold text-fg">
                  <Icon path={NAV_ICONS.morgue} size={15} className="text-fg-3" />
                  {m.morgue.hosp_block}
                </h3>
                <Link href={HREF.morgue} className="cible-tactile inline-flex items-center text-xs font-medium text-accent hover:underline">
                  {m.morgue.open_service}
                </Link>
              </div>
              <ul className="flex flex-col gap-1 text-[13px] text-fg-2">
                {morguesRattachees.length > 0 ? (
                  morguesRattachees.map((site) => (
                    <li key={site.id}>
                      <span dir="auto" className="text-fg">
                        {site.nom}
                      </span>{" "}
                      · {site.level === "regional" ? m.morgue.level_regional : m.morgue.level_city} ·{" "}
                      <span className="tabular-nums">{tpl(s.hn_svc_free, { f: n(Math.max(0, freePlaces(site, registry))), t: n(site.capacity) })}</span>
                    </li>
                  ))
                ) : morgueIndiquee ? (
                  <li>
                    {m.morgue.hosp_none} — {m.morgue.hosp_nearest}{" "}
                    <span dir="auto" className="text-fg">
                      {morgueIndiquee.nom}
                    </span>{" "}
                    (<span dir="auto">{morgueIndiquee.ville}</span>)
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
      </Dossier>

      {/* La liste nominative et le parc de l'établissement ouvert. */}
      {canReadRoster && <HolderRosterScope kind="hospital" id={hosp.id} />}
      {editing && <EditHospitalModal hospital={hosp} onClose={() => setEditing(false)} />}
      {deathOpen && <HospitalDeathModal hospital={hosp} sites={morgues} records={registry} onClose={() => setDeathOpen(false)} onDone={() => setDeathOpen(false)} />}
    </>
  );
}
