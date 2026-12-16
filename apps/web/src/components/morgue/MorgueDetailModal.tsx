"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Pill, type Tone } from "@/components/ui/Pill";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { levelOf, presentBodies, sortRegistry } from "@/lib/morgue";
import { personName, whenShort } from "@/lib/victims";
import { DT, DVI_TONES, Gauge, IconButton, MORGUE_SITE_TONES } from "@/components/responsibility/Shared";
import { IdentifyModal } from "@/components/morgue/IdentifyModal";
import { RecordDetailModal } from "@/components/morgue/RecordDetailModal";
import { TransferModal } from "@/components/morgue/TransferModal";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import type { MorgueSite, MorgueStatus, MortuaryRecord } from "@/lib/types";
import { HREF } from "@/lib/nav";
import { Segmented } from "@/components/ui/Segmented";
import { MembersPanel, VehiclesPanel } from "@/components/roster/RosterPanels";
import { HolderRosterScope } from "@/components/soins/HolderRosterScope";
import { EraseEntityButton, useCanErase } from "@/components/registres/EraseEntity";
import { StaffingSummary } from "@/components/soins/StaffingSummary";
import { FleetSummary } from "@/components/soins/FleetSummary";
import { HolderEngagements, useCanReadEngagements } from "@/components/soins/HolderEngagements";
import { EditMorgueModal } from "@/components/soins/EditMorgueModal";
import { useCanEditEntity, useCanReadRoster } from "@/components/soins/rights";
import { holderEngagements } from "@/lib/soins";

// ============================================================================
// La fiche complète d'une morgue : nom, identifiant, type (champ mortuaire,
// morgue temporaire, morgue hospitalière, camion réfrigéré), statut
// (opérationnel, non opérationnel, plein — à capacité atteinte), capacité
// totale, localisation (région, province, ville, position), rattachement ;
// puis ses corps, chacun avec sa fiche de présentation et l'heure du décès
// si elle est connue, sinon « non connue ». Les actions du site sont là :
// réceptionner, identifier, transférer, voir la chaîne de garde.
//
// Depuis l'ADR 0032, la fiche tient aussi le personnel nominatif du site
// (médecins légistes, techniciens d'identification, agents mortuaires,
// accompagnement des familles) avec les équipes d'identification formables,
// ses véhicules (fourgons, camions frigorifiques), ses engagements en cours
// sur des incidents, et les gestes de gestion : modifier la fiche, effacer
// le site (le serveur refuse tant qu'il tient des corps, des personnes ou
// des véhicules, et dit quoi).
// ============================================================================

type Onglet = "bodies" | "staff" | "veh" | "eng";

const MORGUE_STATUS_TONE: Record<MorgueStatus, Tone> = MORGUE_SITE_TONES;

/** Action d'une ligne : compacte au bureau, 44 px au doigt. */
const ROW_BTN = "cible-tactile px-2.5 py-1 text-xs";

export function MorgueDetailModal({
  site, records, onClose, onChanged,
}: {
  site: MorgueSite;
  records: readonly MortuaryRecord[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const m = useModules();
  const router = useRouter();
  const role = useArgos((s) => s.role);
  const hospitals = useArgos((s) => s.hospitals);
  const morgues = useArgos((s) => s.morgues);
  const setMapCenter = useArgos((s) => s.setMapCenter);
  const showToast = useArgos((s) => s.showToast);
  const [detail, setDetail] = useState<MortuaryRecord | null>(null);
  const [identifying, setIdentifying] = useState<MortuaryRecord | null>(null);
  const [transferring, setTransferring] = useState<MortuaryRecord | null>(null);
  const [onglet, setOnglet] = useState<Onglet>("bodies");
  const [editing, setEditing] = useState(false);
  const canEdit = useCanEditEntity("morgue", site.id);
  const canErase = useCanErase("morgue");
  const canReadEngagements = useCanReadEngagements();
  const membres = useArgos((s) => s.holderMembers);
  const vehicules = useArgos((s) => s.holderVehicles);
  const board = useArgos((s) => s.engagementsBoard);
  const loadEngagements = useArgos((s) => s.loadEngagements);
  // La liste nominative et le parc du site, tant que la fiche est ouverte —
  // sauf pour le responsable d'un autre site, à qui le serveur les refuse.
  const canReadRoster = useCanReadRoster("morgue", site.id);
  useEffect(() => {
    if (canReadEngagements) void loadEngagements();
  }, [site.id, canReadEngagements, loadEngagements]);
  const aLui = (v: { holderKind: string; holderId: string } | null) => !!v && v.holderKind === "morgue" && v.holderId === site.id;
  const courant: Onglet =
    (onglet === "eng" && !canReadEngagements) || ((onglet === "staff" || onglet === "veh") && !canReadRoster) ? "bodies" : onglet;

  const canWrite = role === "superadmin" || role === "admin" || role === "resp_morgue";
  const corps = sortRegistry(records.filter((r) => r.mid === site.id));
  const presents = presentBodies(site, records);
  const pct = site.capacity > 0 ? Math.round((presents / site.capacity) * 100) : 0;
  const echelon = levelOf(site);
  const hosp = site.hospitalId ? hospitals.find((h) => h.id === site.hospitalId) : undefined;
  const statutLabel = m.resp.morgue_statut[site.statut] ?? site.statut;
  const typeLabel = site.type ? m.morgue.types[site.type] : echelon === "mobile" ? m.morgue.types.truck : m.morgue.types.temporary;

  const receptionner = async (r: MortuaryRecord) => {
    const res = await api.receiveBody(site.id, r.id);
    const code = res.response?.status;
    if (res.error || (code !== undefined && code >= 400)) {
      showToast(code === 409 ? `${m.morgue.err_conflict} ${(res.error as { message?: string } | undefined)?.message ?? ""}` : m.morgue.err_denied);
      return;
    }
    showToast(m.morgue.received);
    onChanged();
  };

  const champ = (label: string, value: string, mono = false) => (
    <div className="min-w-0">
      <dt className={DT}>{label}</dt>
      <dd className={`mt-0.5 break-words text-[13px] text-fg ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
  const fait = (label: string, value: string, mono = false) => (
    <div className="min-w-0">
      <dt className="text-fg-3">{label}</dt>
      <dd className={`break-words text-fg ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
  const levelLabel = echelon === "mobile" ? m.morgue.level_mobile : echelon === "regional" ? m.morgue.level_regional : m.morgue.level_city;

  return (
    <Modal open onClose={onClose} title={site.nom} size="xl">
      <div className="flex flex-col gap-4">
        {/* --- la fiche du site ----------------------------------------------- */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Pill tone={MORGUE_STATUS_TONE[site.statut]} label={statutLabel} />
          <span className="text-[13px] text-fg-2">
            {levelLabel} · <span className="font-mono text-xs text-fg-3">{site.id}</span>
          </span>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            {site.ll && (
              <button type="button" onClick={() => { setMapCenter(site.ll!, 12, site.nom); router.push(HREF.map); }} className={`btn-secondaire ${ROW_BTN}`}>
                <Icon path={NAV_ICONS.map} size={13} />
                {m.morgue.map}
              </button>
            )}
            {canEdit && (
              <button type="button" onClick={() => setEditing(true)} className={`btn-secondaire ${ROW_BTN}`}>
                <Icon path={UI_ICONS.edit} size={13} />
                {m.soins.edit}
              </button>
            )}
            {canErase && <EraseEntityButton kind="morgue" id={site.id} name={site.nom} onErased={() => { onClose(); onChanged(); }} />}
          </div>
        </div>

        <section aria-label={m.sante.mg_site_identity} className="rounded-xl border border-line bg-surface-2 p-3 sm:p-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
            {champ(m.morgue.f_type, typeLabel)}
            {champ(m.morgue.f_capacity, `${site.capacity} · ${presents} ${m.morgue.f_present}`)}
            {champ(m.resp.g_staff, String(site.staff))}
            {champ(m.morgue.f_location, [site.ville, site.province && site.province !== site.ville ? site.province : null, site.region].filter(Boolean).join(" · "))}
            {champ(m.morgue.f_position, site.ll ? `${site.ll[1].toFixed(4)}, ${site.ll[0].toFixed(4)}` : "—", true)}
            {champ(m.morgue.attached, hosp ? hosp.nom : m.morgue.not_attached)}
            {site.deployment && champ(m.morgue.d_site, `${site.deployment.site}${site.deployment.incidentId ? ` · ${site.deployment.incidentId}` : ""}`)}
            {site.code && champ(m.morgue.f_code, site.code, true)}
          </dl>
        </section>

        <div>
          <Gauge label={m.morgue.present} value={presents} total={site.capacity} pct={pct} height="h-2.5" />
          {site.statut === "full" && (
            <p role="status" className="mt-2 flex items-start gap-1.5 text-xs font-semibold text-red-700 dark:text-danger-400">
              <Icon path={UI_ICONS.alert} size={13} className="mt-px shrink-0" />
              {m.morgue.full_hint}
            </p>
          )}
        </div>

        {/* Qui tient le site — son responsable, en ligne ou non, joignable. Sans responsable affecté, la carte le dit. */}
        <ResponsibleCard kind="morgue" entityId={site.id} />

        {/* --- les volets de la fiche ------------------------------------------ */}
        <Segmented<Onglet>
          label={m.soins.record_tabs}
          value={courant}
          onChange={setOnglet}
          className="self-start"
          options={[
            { value: "bodies" as const, label: m.soins.tab_bodies, count: corps.length },
            ...(canReadRoster
              ? [
                  { value: "staff" as const, label: m.soins.tab_staff, count: aLui(membres) ? membres!.members.length : undefined },
                  { value: "veh" as const, label: m.soins.tab_vehicles, count: aLui(vehicules) ? vehicules!.vehicles.length : undefined },
                ]
              : []),
            ...(canReadEngagements
              ? [{ value: "eng" as const, label: m.soins.tab_engagements, count: board ? holderEngagements(board.open, "morgue", site.id).length : undefined }]
              : []),
          ]}
        />

        {courant === "staff" && (
          <div className="flex flex-col gap-4">
            <StaffingSummary kind="morgue" />
            <MembersPanel />
          </div>
        )}
        {courant === "veh" && (
          <div className="flex flex-col gap-4">
            <FleetSummary />
            <VehiclesPanel />
          </div>
        )}
        {courant === "eng" && <HolderEngagements kind="morgue" id={site.id} name={site.nom} />}

        {/* --- les corps : une fiche de présentation par dossier ------------------ */}
        {courant === "bodies" && (corps.length === 0 ? (
          <EmptyState label={m.morgue.no_record} />
        ) : (
          <ul className="flex flex-col gap-2">
            {corps.map((r) => {
              const connu = personName(r) ?? r.identifiedAs;
              return (
                <li key={r.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-line bg-surface-2 p-3">
                  <div className="min-w-0 flex-1 basis-64">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[13px] font-semibold text-fg">{r.reference}</span>
                      <Pill tone={DVI_TONES[r.status]} label={m.resp.dvi_status[r.status]} />
                      {r.pendingReceipt && <Pill tone="amber" label={m.morgue.pending_badge} />}
                    </div>
                    <p className={`mt-1 text-sm ${connu ? "font-semibold text-fg" : "text-fg-2"}`}>{connu ?? m.victims.unidentified}</p>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-4">
                      {fait(m.victims.death_at, whenShort(r.deathAt) ?? m.victims.time_unknown)}
                      {fait(m.resp.g_sex, m.resp.dvi_sex[r.sex ?? "unknown"])}
                      {fait(m.victims.f_age, r.age !== undefined ? `${r.age} ${m.victims.years}` : r.ageRange ?? m.victims.age_unknown)}
                      {fait(m.victims.f_cni, r.cni ?? "—", true)}
                      <div className="col-span-2 min-w-0">
                        <dt className="text-fg-3">{m.morgue.col_origin}</dt>
                        <dd className="break-words text-fg">
                          {r.origin ? (r.origin.kind === "hospital" ? `${m.morgue.origin_hospital} · ${r.origin.label}` : `${m.morgue.origin_field}${r.origin.label ? ` · ${r.origin.label}` : ""}`) : (r.foundAt ?? "—")}
                          {r.incidentId ? ` · ${r.incidentId}` : ""}
                        </dd>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <dt className="text-fg-3">{m.morgue.id_method}</dt>
                        <dd className="break-words text-fg">{r.idMethod ? `${m.morgue.id_methods[r.idMethod]} · ${whenShort(r.identifiedAt) ?? ""} · ${r.identifiedBy ?? ""}` : m.morgue.id_none}</dd>
                      </div>
                    </dl>
                    {r.note && <p className="mt-2 text-xs leading-relaxed text-fg-2">{r.note}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1">
                    <IconButton icon={UI_ICONS.info} label={`${m.morgue.detail} — ${r.reference}`} onClick={() => setDetail(r)} />
                    {canWrite && r.pendingReceipt && (
                      <button type="button" onClick={() => void receptionner(r)} className={`btn-secondaire ${ROW_BTN}`}>
                        <Icon path={UI_ICONS.check} size={13} />
                        {m.morgue.receive}
                      </button>
                    )}
                    {canWrite && !r.pendingReceipt && r.status !== "released" && (
                      <button type="button" onClick={() => setIdentifying(r)} className={`btn-secondaire ${ROW_BTN}`}>{m.morgue.identify}</button>
                    )}
                    {canWrite && !r.pendingReceipt && r.status !== "released" && (
                      <button type="button" onClick={() => setTransferring(r)} className={`btn-discret ${ROW_BTN}`}>{m.morgue.transfer}</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ))}
      </div>

      {canReadRoster && <HolderRosterScope kind="morgue" id={site.id} />}
      {editing && <EditMorgueModal site={site} onClose={() => setEditing(false)} onSaved={onChanged} />}
      {detail && <RecordDetailModal record={detail} sites={morgues} onClose={() => setDetail(null)} />}
      {identifying && <IdentifyModal record={identifying} onClose={() => setIdentifying(null)} onDone={() => { setIdentifying(null); onChanged(); }} />}
      {transferring && <TransferModal record={transferring} sites={morgues} records={records} onClose={() => setTransferring(null)} onDone={() => { setTransferring(null); onChanged(); }} />}
    </Modal>
  );
}
