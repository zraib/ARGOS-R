"use client";

// ============================================================================
// IRIS — la fiche d'une unité dans OPSnet (ADR 0026, 0032)
//
// Même forme que les fiches d'Hospinet et d'Abris (`Dossier`) : en haut le
// retour, le chemin (« FAR · U2 ») et les gestes de gestion ; à gauche la
// colonne d'identité, qui reste en vue ; à droite les volets.
//
// La colonne dit ce qu'est l'unité et ce qu'elle vaut maintenant : corps,
// posture, préparation (le cadran), effectif déclaré et effectif NOMMÉ (une
// unité de 400 dont on connaît 12 noms ne s'engage pas comme une unité de 400
// connus), commandement, ce qui en est parti sur un incident, capacités, et de
// quoi joindre son titulaire.
//
// Modifier : la matrice (`units:update`) et la portée (un Responsable Unité
// ne voit le bouton que sur la sienne). Effacer : `units:archive`, et le
// serveur refuse tant que l'unité tient quelque chose ; il dit quoi.
// ============================================================================

import { useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hasPermission, mayRead } from "@/lib/permissions";
import { useResponsibility } from "@/lib/responsibility";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { responsibleOf } from "@/lib/responsibles";
import { CapabilityList } from "@/components/units/CapabilityPicker";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { EraseEntityButton } from "@/components/registres/EraseEntity";
import { ArcGauge, DISPO_SIGNAL, Dossier, DossierIdentity, FactList, Insignia, readinessSignal, type Signal } from "@/components/console";
import { CORPS_ICONS, corpsOf } from "@/lib/corps";
import { dispoLabel } from "@/lib/helpers";
import { namedCoverage, parkReading } from "@/lib/entites";
import { EditUnitModal } from "@/components/entites/EditUnitModal";
import { EngagementsPanel, useHolderEngagements } from "@/components/entites/EngagementsPanel";
import { ParkPanel, usePark } from "@/components/entites/ParkPanel";
import { MembersPanel, VehiclesPanel, useHolderRoster } from "@/components/roster/RosterPanels";
import { UnitOrders } from "@/components/bons/UnitOrders";
import { useOrders, useReadsOrders } from "@/components/bons/useOrders";
import { isLate, orderActs } from "@/lib/workorders";
import { RecordTabs } from "@/components/poste/RecordTabs";
import { ROSTER_READ } from "@/lib/store/slices/roster";
import { unitTodos } from "@/lib/poste";
import { unitsOn } from "@/lib/engagements";
import { fleetOf } from "@/lib/soins";
import type { Unit } from "@/lib/types";
import { sideOfUnit } from "@/lib/sides";

/** Disponibilité d'une unité vers le signal de la console (le même que la liste d'OPSnet). */

/** Le compte peut-il modifier cette unité ? Le droit, et pour un responsable la sienne seulement. */
export function useCanEditUnit(unitId: string): boolean {
  const permissions = useArgos((s) => s.permissions);
  const { kind, entityId } = useResponsibility();
  if (!hasPermission(permissions, "units:update")) return false;
  return !kind || (kind === "unit" && entityId === unitId);
}

export function UnitRecord({ unit, onBack }: { unit: Unit; onBack?: () => void }) {
  const t = useDict();
  const m = useModules();
  const e = m.entites;
  const k = m.console;
  const { n, pct } = useFormat();
  const permissions = useArgos((s) => s.permissions);
  const incidents = useArgos((s) => s.incidents);
  const ordres = useArgos((s) => s.engagements);
  const membres = useArgos((s) => s.holderMembers);
  const canEdit = useCanEditUnit(unit.id);
  const held = responsibleOf(useArgos((s) => s.responsables), "unit", unit.id) !== undefined;
  const vehicules = useArgos((s) => s.holderVehicles);
  const [edition, setEdition] = useState(false);
  useHolderRoster("unit", unit.id);
  const engagements = useHolderEngagements("unit", unit.id);
  const lit = (permission: string) => permissions === null || mayRead(permissions, permission);
  const parc = usePark(unit.id, lit("equipment:view"));

  const corps = corpsOf(unit);
  const libCorps = k.corps[corps];
  const liste = membres && membres.holderKind === "unit" && membres.holderId === unit.id ? membres : null;
  const flotte = vehicules && vehicules.holderKind === "unit" && vehicules.holderId === unit.id ? vehicules.vehicles : null;
  const nommes = liste?.members.length ?? null;
  const couverture = nommes === null ? null : namedCoverage(nommes, unit.eff);
  const servies = incidents.filter((i) => !i.archived && unitsOn(i, ordres).includes(unit.id));
  const engageSur = servies[0];
  // Le compte des engagés n'a de sens que tiré du registre : une lecture partielle (fiches seules) se tait.
  const litRegistre = permissions !== null && mayRead(permissions, "assignments:view");
  const engages = engagements.loading ? undefined : engagements.rows.length;
  const releves = engagements.rows.filter((r) => r.relief).length;

  const litBons = useReadsOrders();
  const bons = useOrders({ unitId: unit.id });
  const bonsAFaire = (bons.data ?? []).filter((o) => orderActs(o, "unit").assign);

  const faits: { label: string; value: ReactNode; signal?: Signal }[] = [
    { label: k.corps_label, value: <span dir="auto">{libCorps.long}</span>, signal: corps === "none" ? "idle" : undefined },
    { label: t.ops_strength, value: n(unit.eff) },
    {
      label: e.named,
      signal: nommes === null ? "idle" : couverture !== null && couverture < 25 ? "warn" : undefined,
      value:
        nommes === null ? (
          e.named_unknown
        ) : (
          <>
            <span aria-hidden>
              {couverture === null ? n(nommes) : pct(couverture)}
              <span className="ms-1.5 text-xs font-normal text-fg-3">
                <bdi dir="ltr">{`${n(nommes)} / ${n(unit.eff)}`}</bdi>
              </span>
            </span>
            <span className="sr-only">{tpl(e.named_line, { n: n(nommes), d: n(unit.eff) })}</span>
          </>
        ),
    },
    // Tenue par un compte, son commandant est la carte sous ces faits : il ne s'écrit pas deux fois.
    ...(held ? [] : [{ label: t.ops_commander, value: <span dir="auto">{unit.cmdt || "—"}</span> }]),
  ];
  if (litRegistre) {
    faits.push({ label: k.opsnet.stat_engaged, value: engages === undefined ? "…" : n(engages), signal: engages ? "info" : undefined });
    if (releves > 0) faits.push({ label: k.opsnet.m_relief, value: n(releves), signal: "warn" });
  }

  return (
    <>
      <Dossier
        back={onBack && { label: tpl(k.back_to, { name: t.nav_opsnet }), onClick: onBack }}
        trail={<bdi dir="ltr">{corps === "none" ? unit.id : `${libCorps.short} · ${unit.id}`}</bdi>}
        actions={
          <>
            {canEdit && (
              <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setEdition(true)}>
                <Icon path={UI_ICONS.edit} size={14} />
                {e.edit}
              </button>
            )}
            {onBack && <EraseEntityButton kind="unit" id={unit.id} name={unit.nom} onErased={onBack} />}
          </>
        }
        identity={
          <DossierIdentity
            insignia={<Insignia size="lg" code={corps === "none" ? "—" : libCorps.short} icon={CORPS_ICONS[corps]} title={libCorps.long} />}
            code={unit.id}
            title={unit.nom}
            place={<bdi>{unit.ville}</bdi>}
            side={sideOfUnit(unit)}
            status={{ label: dispoLabel(unit.dispo, t), signal: DISPO_SIGNAL[unit.dispo] }}
            gauge={<ArcGauge value={unit.readiness} signal={readinessSignal(unit.readiness)} label={k.opsnet.card_readiness} display={pct(unit.readiness)} />}
          >
            <FactList facts={faits} />
            <div>
              <p className="surtitre mb-2">{m.capacite.units.capabilities}</p>
              <CapabilityList value={unit.capabilities} />
            </div>
            <ResponsibleCard kind="unit" entityId={unit.id} incidentId={engageSur?.id} entityName={unit.nom} mayDesignate={canEdit} />
          </DossierIdentity>
        }
      >
        <RecordTabs
          name={unit.nom}
          label={e.record_tabs}
          onEdit={() => setEdition(true)}
          served={servies.map((i) => i.id)}
          todos={unitTodos(unit, {
            named: nommes,
            vehiclesDown: flotte ? fleetOf(flotte).down : 0,
            stockLow: Array.isArray(parc) ? parkReading(parc).low : 0,
            reliefs: releves,
            orders: { open: bonsAFaire.length, late: bonsAFaire.filter((o) => isLate(o)).length },
          })}
          tabs={[
            { value: "pers", label: e.tab_staff, count: nommes ?? undefined, show: lit(ROSTER_READ.unit.members), content: () => <MembersPanel /> },
            { value: "veh", label: e.tab_vehicles, count: flotte?.length, show: lit(ROSTER_READ.unit.vehicles), content: () => <VehiclesPanel /> },
            { value: "equip", label: e.tab_equipment, count: Array.isArray(parc) ? parc.length : undefined, show: lit("equipment:view"), content: () => <ParkPanel park={parc} /> },
            { value: "orders", label: m.bons.tab, count: bons.data ? bonsAFaire.length : undefined, show: litBons, content: () => <UnitOrders unitId={unit.id} orders={bons} /> },
            { value: "eng", label: e.tab_engagements, count: engages, content: () => <EngagementsPanel kind="unit" id={unit.id} /> },
          ]}
        />
      </Dossier>

      {edition && <EditUnitModal unit={unit} onClose={() => setEdition(false)} />}
    </>
  );
}
