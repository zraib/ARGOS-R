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
import { CapabilityList } from "@/components/units/CapabilityPicker";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { EraseEntityButton } from "@/components/registres/EraseEntity";
import { ArcGauge, Dossier, DossierIdentity, FactList, Insignia, readinessSignal, type Signal } from "@/components/console";
import { CORPS_ICONS, corpsOf } from "@/lib/corps";
import { dispoLabel } from "@/lib/helpers";
import { namedCoverage } from "@/lib/entites";
import { EditUnitModal } from "@/components/entites/EditUnitModal";
import { useHolderEngagements } from "@/components/entites/EngagementsPanel";
import { HolderTabs } from "@/components/entites/HolderTabs";
import type { Unit } from "@/lib/types";

/** Disponibilité d'une unité vers le signal de la console (le même que la liste d'OPSnet). */
export const DISPO_SIGNAL: Record<Unit["dispo"], Signal> = { ready: "ok", standby: "warn", deployed: "info" };

/** Le compte peut-il modifier cette unité ? Le droit, et pour un responsable la sienne seulement. */
export function useCanEditUnit(unitId: string): boolean {
  const permissions = useArgos((s) => s.permissions);
  const role = useArgos((s) => s.role);
  const { kind, entityId } = useResponsibility();
  if (!hasPermission(permissions, "units:update")) return false;
  return role !== "resp_unit" || (kind === "unit" && entityId === unitId);
}

export function UnitRecord({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const t = useDict();
  const m = useModules();
  const e = m.entites;
  const k = m.console;
  const { n, pct } = useFormat();
  const permissions = useArgos((s) => s.permissions);
  const incidents = useArgos((s) => s.incidents);
  const membres = useArgos((s) => s.holderMembers);
  const canEdit = useCanEditUnit(unit.id);
  const [edition, setEdition] = useState(false);
  const engagements = useHolderEngagements("unit", unit.id);

  const corps = corpsOf(unit);
  const libCorps = k.corps[corps];
  const liste = membres && membres.holderKind === "unit" && membres.holderId === unit.id ? membres : null;
  const nommes = liste?.members.length ?? null;
  const couverture = nommes === null ? null : namedCoverage(nommes, unit.eff);
  const engageSur = incidents.find((i) => !i.archived && i.responders?.units?.includes(unit.id));
  // Le compte des engagés n'a de sens que tiré du registre : une lecture partielle (fiches seules) se tait.
  const litRegistre = permissions !== null && mayRead(permissions, "dispatch:view");
  const engages = engagements.loading ? undefined : engagements.rows.length;
  const releves = engagements.rows.filter((r) => r.relief).length;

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
    { label: t.ops_commander, value: <span dir="auto">{unit.cmdt || "—"}</span> },
  ];
  if (litRegistre) {
    faits.push({ label: k.opsnet.stat_engaged, value: engages === undefined ? "…" : n(engages), signal: engages ? "info" : undefined });
    if (releves > 0) faits.push({ label: k.opsnet.m_relief, value: n(releves), signal: "warn" });
  }

  return (
    <>
      <Dossier
        back={{ label: tpl(k.back_to, { name: t.nav_opsnet }), onClick: onBack }}
        trail={<bdi dir="ltr">{corps === "none" ? unit.id : `${libCorps.short} · ${unit.id}`}</bdi>}
        actions={
          <>
            {canEdit && (
              <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setEdition(true)}>
                <Icon path={UI_ICONS.edit} size={14} />
                {e.edit}
              </button>
            )}
            <EraseEntityButton kind="unit" id={unit.id} name={unit.nom} onErased={onBack} />
          </>
        }
        identity={
          <DossierIdentity
            insignia={<Insignia size="lg" code={corps === "none" ? "—" : libCorps.short} icon={CORPS_ICONS[corps]} title={libCorps.long} />}
            code={unit.id}
            title={unit.nom}
            place={<bdi>{unit.ville}</bdi>}
            status={{ label: dispoLabel(unit.dispo, t), signal: DISPO_SIGNAL[unit.dispo] }}
            gauge={<ArcGauge value={unit.readiness} signal={readinessSignal(unit.readiness)} label={k.opsnet.card_readiness} display={pct(unit.readiness)} />}
          >
            <FactList facts={faits} />
            <div>
              <p className="surtitre mb-2">{m.capacite.units.capabilities}</p>
              <CapabilityList value={unit.capabilities} />
            </div>
            <ResponsibleCard kind="unit" entityId={unit.id} incidentId={engageSur?.id} entityName={unit.nom} />
          </DossierIdentity>
        }
      >
        <HolderTabs kind="unit" id={unit.id} />
      </Dossier>

      {edition && <EditUnitModal unit={unit} onClose={() => setEdition(false)} />}
    </>
  );
}
