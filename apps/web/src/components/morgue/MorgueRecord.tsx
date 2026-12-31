"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { levelOf, presentBodies, sortRegistry } from "@/lib/morgue";
import { BodiesPanel } from "@/components/morgue/BodiesPanel";
import { RecordTabs } from "@/components/poste/RecordTabs";
import { morgueTodos } from "@/lib/poste";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import type { MorgueSite, MortuaryRecord } from "@/lib/types";
import { HREF } from "@/lib/nav";
import { MembersPanel, VehiclesPanel } from "@/components/roster/RosterPanels";
import { HolderRosterScope } from "@/components/soins/HolderRosterScope";
import { EraseEntityButton, useCanErase } from "@/components/registres/EraseEntity";
import { StaffingSummary } from "@/components/soins/StaffingSummary";
import { FleetSummary } from "@/components/soins/FleetSummary";
import { HolderEngagements, useCanReadEngagements } from "@/components/soins/HolderEngagements";
import { EditMorgueModal } from "@/components/soins/EditMorgueModal";
import { useCanEditEntity, useCanReadRoster, useCanRecallMorgue } from "@/components/soins/rights";
import { holderEngagements } from "@/lib/soins";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ArcGauge, Dossier, DossierIdentity, FactList, Insignia } from "@/components/console";
import { MORGUE_LEVEL_ICONS, MORGUE_LOAD_SIGNAL, morgueLoad, morgueOccupancy } from "@/components/morgue/morgueConsole";
import { coordsLabel } from "@/components/console/PointPicker";
import { sideOfMorgue } from "@/lib/sides";

// ============================================================================
// La fiche complète d'une morgue, en pleine page comme celle d'une unité,
// d'un établissement ou d'un abri (ADR 0033, 0034) : nom, identifiant, type (champ mortuaire,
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

export function MorgueRecord({
  site, records, onBack, onChanged,
}: {
  site: MorgueSite;
  records: readonly MortuaryRecord[];
  /** Le retour à la liste ; absent sur le poste du responsable. */
  onBack?: () => void;
  onChanged: () => void;
}) {
  const m = useModules();
  const km = m.console.morgues;
  const { n, pct: pctLabel } = useFormat();
  const router = useRouter();
  const hospitals = useArgos((s) => s.hospitals);
  const setMapCenter = useArgos((s) => s.setMapCenter);
  const showToast = useArgos((s) => s.showToast);
  const [editing, setEditing] = useState(false);
  // Repli d'une morgue mobile : geste sans retour, confirmé dans une fenêtre.
  const [recalling, setRecalling] = useState(false);
  const canEdit = useCanEditEntity("morgue", site.id);
  const canRecall = useCanRecallMorgue(site);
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
  const corps = sortRegistry(records.filter((r) => r.mid === site.id));
  const presents = presentBodies(site, records);
  const echelon = levelOf(site);
  const charge = morgueLoad(site, presents);
  const signal = MORGUE_LOAD_SIGNAL[charge];
  const occ = morgueOccupancy(site, presents);
  const libres = Math.max(0, site.capacity - presents);
  const hosp = site.hospitalId ? hospitals.find((h) => h.id === site.hospitalId) : undefined;
  const statutLabel = m.resp.morgue_statut[site.statut] ?? site.statut;
  const typeLabel = site.type ? m.morgue.types[site.type] : echelon === "mobile" ? m.morgue.types.truck : m.morgue.types.temporary;

  const replier = async () => {
    setRecalling(false);
    const res = await api.recallMorgue(site.id);
    const code = res.response?.status;
    if (res.error || (code !== undefined && code >= 400)) {
      showToast(code === 409 ? `${m.morgue.err_conflict} ${(res.error as { message?: string } | undefined)?.message ?? ""}` : m.morgue.err_denied);
      return;
    }
    showToast(m.morgue.recalled);
    onChanged();
    onBack?.();
  };

  const levelLabel = echelon === "mobile" ? m.morgue.level_mobile : echelon === "regional" ? m.morgue.level_regional : m.morgue.level_city;

  const mission = site.deployment ? [site.deployment.site, site.deployment.incidentId].filter(Boolean).join(" · ") : null;

  return (
    <>
      <Dossier
        back={onBack && { label: tpl(m.console.back_to, { name: m.morgue.title }), onClick: onBack }}
        trail={`${km.code[echelon]} · ${site.id}`}
        actions={
          <>
            {site.ll && (
              <button type="button" onClick={() => { setMapCenter(site.ll!, 12, site.nom); router.push(HREF.map); }} className="btn-secondaire text-sm max-lg:min-h-[44px]">
                <Icon path={NAV_ICONS.map} size={14} />
                {m.morgue.map}
              </button>
            )}
            {canRecall && (
              <button type="button" onClick={() => setRecalling(true)} className="btn-secondaire text-sm max-lg:min-h-[44px]">
                {m.morgue.recall}
              </button>
            )}
            {canEdit && (
              <button type="button" onClick={() => setEditing(true)} className="btn-secondaire text-sm max-lg:min-h-[44px]">
                <Icon path={UI_ICONS.edit} size={14} />
                {m.soins.edit}
              </button>
            )}
            {canErase && onBack && <EraseEntityButton kind="morgue" id={site.id} name={site.nom} onErased={() => { onBack(); onChanged(); }} />}
          </>
        }
        identity={
          <DossierIdentity
            insignia={<Insignia size="lg" code={km.code[echelon]} icon={MORGUE_LEVEL_ICONS[echelon]} title={levelLabel} />}
            code={site.code ? `${site.id} · ${site.code}` : site.id}
            title={site.nom}
            place={
              <>
                <bdi>{site.ville}</bdi>
                {site.province && site.province !== site.ville && (
                  <>
                    {" · "}
                    <bdi>{site.province}</bdi>
                  </>
                )}
                {site.region && (
                  <>
                    {" · "}
                    <bdi>{site.region}</bdi>
                  </>
                )}
              </>
            }
            side={sideOfMorgue(site, hospitals)}
            status={{ label: `${km.load[charge]} · ${statutLabel}`, signal }}
            gauge={
              <ArcGauge
                value={site.capacity > 0 ? occ : null}
                signal={signal}
                label={km.gauge_label}
                display={site.capacity > 0 ? pctLabel(occ) : undefined}
                sub={tpl(km.gauge_sub, { p: n(presents), c: n(site.capacity) })}
              />
            }
          >
            <FactList
              facts={[
                { label: km.fact_type, value: typeLabel },
                { label: km.fact_capacity, value: n(site.capacity) },
                { label: km.fact_free, value: n(libres), signal: charge === "free" ? undefined : signal },
                { label: km.fact_staff, value: n(site.staff) },
                { label: km.fact_attached, value: <span dir="auto">{hosp ? hosp.nom : m.morgue.not_attached}</span>, signal: hosp ? undefined : "idle" },
                ...(mission ? [{ label: km.fact_mission, value: <span dir="auto">{mission}</span> }] : []),
                { label: km.fact_position, value: <bdi dir="ltr" className="font-mono text-xs">{site.ll ? coordsLabel(site.ll) : "—"}</bdi> },
              ]}
            />
            {site.statut === "full" && (
              <p role="status" className="flex items-start gap-1.5 text-xs font-semibold text-red-700 dark:text-danger-400">
                <Icon path={UI_ICONS.alert} size={13} className="mt-px shrink-0" />
                {m.morgue.full_hint}
              </p>
            )}
            {/* Qui tient le site — son responsable, en ligne ou non, joignable. */}
            <ResponsibleCard kind="morgue" entityId={site.id} entityName={site.nom} mayDesignate={canEdit} />
          </DossierIdentity>
        }
      >
        <RecordTabs
          name={site.nom}
          label={m.soins.record_tabs}
          first="bodies"
          onEdit={() => setEditing(true)}
          served={site.deployment?.incidentId ? [site.deployment.incidentId] : []}
          todos={morgueTodos(site, corps, echelon === "mobile")}
          tabs={[
            { value: "bodies", label: km.tab_bodies, count: corps.length, content: () => <BodiesPanel site={site} corps={corps} records={records} canWrite={canEdit} onChanged={onChanged} /> },
            {
              value: "pers",
              label: m.soins.tab_staff,
              count: aLui(membres) ? membres!.members.length : undefined,
              show: canReadRoster,
              content: () => (
                <>
                  <div className="carte p-4">
                    <StaffingSummary kind="morgue" />
                  </div>
                  <MembersPanel />
                </>
              ),
            },
            {
              value: "veh",
              label: m.soins.tab_vehicles,
              count: aLui(vehicules) ? vehicules!.vehicles.length : undefined,
              show: canReadRoster,
              content: () => (
                <>
                  <div className="carte p-4">
                    <FleetSummary />
                  </div>
                  <VehiclesPanel />
                </>
              ),
            },
            {
              value: "eng",
              label: m.soins.tab_engagements,
              count: board ? holderEngagements(board.open, "morgue", site.id).length : undefined,
              show: canReadEngagements,
              content: () => <HolderEngagements kind="morgue" id={site.id} name={site.nom} />,
            },
          ]}
        />
      </Dossier>

      {canReadRoster && <HolderRosterScope kind="morgue" id={site.id} />}
      <Modal open={recalling} onClose={() => setRecalling(false)} size="sm" title={m.morgue.recall}>
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed text-fg-2">
            <strong dir="auto" className="block font-semibold text-fg [text-align:match-parent]">{site.nom}</strong>
            {m.morgue.recall_confirm}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-discret cible-tactile text-sm" onClick={() => setRecalling(false)}>{m.resp.cancel}</button>
            <button type="button" className="btn-danger cible-tactile text-sm" onClick={() => void replier()}>
              {m.morgue.recall}
            </button>
          </div>
        </div>
      </Modal>
      {editing && <EditMorgueModal site={site} onClose={() => setEditing(false)} onSaved={onChanged} />}
    </>
  );
}
