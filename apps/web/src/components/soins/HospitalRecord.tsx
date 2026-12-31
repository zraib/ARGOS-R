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
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hospKind, hospitalTypeLabel, icuOccupancyPct } from "@/lib/hospitals";
import { HOSP_SATURATED, HOSP_TIGHT, assignableBeds, freeIcu, holderEngagements, hospitalLoad, hospitalOccupancy } from "@/lib/soins";
import { freePlaces, nearestSites, sitesOfHospital } from "@/lib/morgue";
import { api } from "@/lib/api";
import { HREF } from "@/lib/nav";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import type { Hospital, MortuaryRecord } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { ArcGauge, Dossier, DossierIdentity, FactList, Insignia, loadSignal, type Signal } from "@/components/console";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { EraseEntityButton, useCanErase } from "@/components/registres/EraseEntity";
import { MembersPanel, VehiclesPanel } from "@/components/roster/RosterPanels";
import { FieldHospitalsPanel } from "@/components/field-hospitals/FieldHospitalsPanel";
import { DeployMobileModal } from "@/components/morgue/DeployMobileModal";
import { HospitalDeathModal } from "@/components/morgue/HospitalDeathModal";
import { HolderRosterScope } from "@/components/soins/HolderRosterScope";
import { StaffingSummary } from "@/components/soins/StaffingSummary";
import { FleetSummary } from "@/components/soins/FleetSummary";
import { HolderEngagements, useCanReadEngagements } from "@/components/soins/HolderEngagements";
import { EditHospitalModal } from "@/components/soins/EditHospitalModal";
import { WardsPanel, useWards } from "@/components/soins/WardsPanel";
import { RecordTabs } from "@/components/poste/RecordTabs";
import { Arrivals, pendingArrivals, useArrivals } from "@/components/triage/Arrivals";
import { POSTE_TABS, arrivalTodos, hospitalTodos } from "@/lib/poste";
import { useCanEditEntity, useCanReadRoster } from "@/components/soins/rights";
import { HOSPITAL_KIND_ICONS, LOAD_SIGNAL } from "@/components/soins/hospinetConsole";
import { sideOfHospital } from "@/lib/sides";
import { useResponsibility } from "@/lib/responsibility";
import { useCan } from "@/lib/usePermissions";
import { ScreenLink } from "@/components/ui/ScreenLink";

export function HospitalRecord({ hospital: hosp, onBack }: { hospital: Hospital; onBack?: () => void }) {
  const t = useDict();
  const m = useModules();
  const s = m.sante;
  const so = m.soins;
  const net = so.net;
  const { n, pct, when } = useFormat();
  const fieldHosps = useArgos((st) => st.fieldHosps);
  const membres = useArgos((st) => st.holderMembers);
  const vehicules = useArgos((st) => st.holderVehicles);
  const board = useArgos((st) => st.engagementsBoard);
  const loadEngagements = useArgos((st) => st.loadEngagements);
  const morgues = useArgos((st) => st.morgues);
  // Lits par service : les services déclarés de l'établissement (`/hospitals/:id/wards`).
  const { wards, reload: reloadWards } = useWards(hosp.id);
  const incidents = useArgos((st) => st.incidents);

  const canEdit = useCanEditEntity("hospital", hosp.id);
  const canReadRoster = useCanReadRoster("hospital", hosp.id);
  const canErase = useCanErase("hospital");
  const canReadEngagements = useCanReadEngagements();
  // Les blessés annoncés : le directeur répond aux demandes de lit d'ici (ADR 0048).
  const canReadTriage = useCan("triage:view");
  const loadTriage = useArgos((st) => st.loadTriage);
  const arrivals = useArrivals("hospital", hosp.id);
  // Qui peut écrire sur Hospinet déclare un décès en établissement.
  const canDeclare = canEdit;

  // Le directeur déploie SA morgue mobile d'ici ; les cellules, depuis l'écran des morgues.
  const mine = useResponsibility();
  const mayDeployMorgue = useCan("morgue_deployment:create");
  const canDeployMorgue = mayDeployMorgue && mine.kind === "hospital" && mine.entityId === hosp.id;
  const reloadMorgues = useArgos((st) => st.reloadMorgues);
  const [deploying, setDeploying] = useState(false);

  const [editing, setEditing] = useState(false);
  const [deathOpen, setDeathOpen] = useState(false);
  const [registry, setRegistry] = useState<MortuaryRecord[]>([]);

  // Le registre des engagements, lu à l'ouverture : l'onglet dit combien de personnes et de véhicules sont partis.
  useEffect(() => {
    if (canReadEngagements) void loadEngagements();
  }, [hosp.id, canReadEngagements, loadEngagements]);

  useEffect(() => {
    if (canReadTriage) void loadTriage();
  }, [hosp.id, canReadTriage, loadTriage]);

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

  const deces = (
    <section className="carte flex flex-col gap-3 p-4" aria-labelledby="hn-morgue">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="hn-morgue" className="flex items-center gap-2 text-[13px] font-semibold text-fg">
          <Icon path={NAV_ICONS.morgue} size={15} className="text-fg-3" />
          {m.morgue.hosp_block}
        </h3>
        <ScreenLink href={HREF.morgue} className="cible-tactile inline-flex items-center text-xs font-medium text-accent hover:underline">
          {m.morgue.open_service}
        </ScreenLink>
      </div>
      <ul className="flex flex-col gap-1 text-[13px] text-fg-2">
        {morguesRattachees.length > 0 ? (
          morguesRattachees.map((site) => (
            <li key={site.id}>
              <span dir="auto" className="text-fg">
                {site.nom}
              </span>{" "}
              · {site.kind === "mobile" ? m.morgue.level_mobile : site.level === "regional" ? m.morgue.level_regional : m.morgue.level_city} ·{" "}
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
        {canDeployMorgue && (
          <button type="button" onClick={() => setDeploying(true)} className="btn-secondaire cible-tactile px-3 py-1.5 text-[13px]">
            {m.console.morgues.deploy_mobile}
          </button>
        )}
        <p className="min-w-0 flex-1 basis-48 text-xs text-fg-2">
          {transfertsEnCours.length === 0
            ? m.morgue.h_none
            : transfertsEnCours.map((r) => `${r.reference} — ${m.morgue.h_pending} ${morgues.find((x) => x.id === r.mid)?.nom ?? r.mid}`).join(" · ")}
        </p>
      </div>
    </section>
  );

  return (
    <>
      <Dossier
        back={onBack && { label: tpl(m.console.back_to, { name: t.nav_hosp }), onClick: onBack }}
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
              {onBack && <EraseEntityButton kind="hospital" id={hosp.id} name={hosp.nom} onErased={onBack} />}
            </>
          ) : undefined
        }
        identity={
          <DossierIdentity
            insignia={<Insignia size="lg" code={k.code} icon={HOSPITAL_KIND_ICONS[kind]} title={k.name} />}
            code={hosp.id}
            title={hosp.nom}
            place={lieu}
            side={sideOfHospital(hosp)}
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
            <ResponsibleCard kind="hospital" entityId={hosp.id} entityName={hosp.nom} mayDesignate={canEdit} hideIfNone />
          </DossierIdentity>
        }
      >
        <RecordTabs
          name={hosp.nom}
          label={s.hn_detail_tabs}
          first="staff"
          onEdit={() => setEditing(true)}
          served={incidents.filter((i) => !i.archived && i.responders?.hospitals?.includes(hosp.id)).map((i) => i.id)}
          todos={[...arrivalTodos(arrivals), ...hospitalTodos(hosp, wards ?? [], transfertsEnCours.length, Date.now())]}
          tabs={[
            // Blessés annoncés : demandes de lit à traiter, en route, arrivés.
            {
              value: POSTE_TABS.arrivals,
              label: m.evacuation.tab_arrivals,
              count: pendingArrivals(arrivals),
              show: canReadTriage,
              content: () => <Arrivals kind="hospital" id={hosp.id} free={libres} reserved={hosp.reserved ?? 0} />,
            },
            // Personnel nominatif (ADR 0032) : l'effectif par catégorie, les équipes formables, puis la liste elle-même.
            {
              value: "staff",
              label: so.tab_staff,
              count: nbPersonnes,
              show: canReadRoster,
              content: () => (
                <>
                  <div className="carte p-4">
                    <StaffingSummary kind="hospital" />
                  </div>
                  <MembersPanel />
                </>
              ),
            },
            { value: "beds", label: net.tab_beds, count: wards?.length, content: () => <WardsPanel hospital={hosp} wards={wards} reload={reloadWards} canEdit={canEdit} /> },
            // Véhicules : la flotte immatriculée (état, engagement) et la flotte déclarée sur la fiche, qui ne se confondent pas.
            {
              value: "veh",
              label: so.tab_vehicles,
              count: nbVehicules,
              show: canReadRoster,
              content: () => (
                <>
                  <div className="carte p-4">
                    <FleetSummary hospital={hosp} />
                  </div>
                  <VehiclesPanel />
                </>
              ),
            },
            // Hôpitaux de campagne de l'établissement, tenus par le serveur (ADR 0027) : déploiement, occupation déclarée, repli.
            { value: "field", label: t.field, count: fieldCount, content: () => <FieldHospitalsPanel hospitalId={hosp.id} /> },
            // Qui, de l'établissement, est parti sur un incident ; libérer.
            { value: "eng", label: so.tab_engagements, count: nbEngages, show: canReadEngagements, content: () => <HolderEngagements kind="hospital" id={hosp.id} name={hosp.nom} /> },
            // Décès en établissement : le corps part vers un site mortuaire, réception à confirmer là-bas — la traçabilité commence ici.
            { value: "morgue", label: net.tab_morgue, count: transfertsEnCours.length || undefined, show: morgues.length > 0, content: () => deces },
          ]}
        />
      </Dossier>

      {/* La liste nominative et le parc de l'établissement ouvert. */}
      {canReadRoster && <HolderRosterScope kind="hospital" id={hosp.id} />}
      {editing && <EditHospitalModal hospital={hosp} onClose={() => setEditing(false)} />}
      {deploying && <DeployMobileModal onClose={() => setDeploying(false)} onDone={() => { setDeploying(false); void reloadMorgues(); }} />}
      {deathOpen && <HospitalDeathModal hospital={hosp} sites={morgues} records={registry} onClose={() => setDeathOpen(false)} onDone={() => setDeathOpen(false)} />}
    </>
  );
}
