"use client";

// ============================================================================
// IRIS — la fiche d'un abri (ADR 0032)
//
// La même forme que la fiche d'une unité dans OPSnet : à gauche l'identité
// (insigne de la famille, nom, commune, saturation, cadran d'occupation et
// les faits qui comptent : capacité, places libres, ravitaillement,
// encadrement, type), puis le responsable ; à droite les volets. Le premier,
// « Situation », dit ce qu'il faut livrer et tenir aujourd'hui et qui est
// hébergé ; « Familles », qui est là famille par famille (ADR 0051) ; « Plan 2D et 3D » montre le site bâti d'après la fiche, ou
// composé à la main (ADR 0038 et 0054, `&volet=3d` l'ouvre directement) ; viennent ensuite le personnel nommé, les
// véhicules et ce qui est parti sur un incident (mêmes panneaux et mêmes droits
// que partout). Sur le poste du responsable (ADR 0043), « Aujourd'hui » passe
// devant et « Demandes » et « Comptes rendus » suivent.
//
// L'encadrement vient de la liste nominative quand elle est tenue : qui est
// EN POSTE, pas qui est inscrit.
//
// Modifier : `shelters:update`, et un Responsable Abri seulement sur le sien.
// Effacer : `shelters:archive` ; le serveur refuse un abri occupé ou qui
// tient encore du monde, et dit pourquoi.
// ============================================================================

import { useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hasPermission, mayRead } from "@/lib/permissions";
import { useReading } from "@/lib/useReading";
import { api } from "@/lib/api";
import { useResponsibility } from "@/lib/responsibility";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { EraseEntityButton } from "@/components/registres/EraseEntity";
import { useTypologie } from "@/components/opsnet/OpsnetParts";
import { ArcGauge, Dossier, DossierIdentity, FactList, Insignia, ServedOperation } from "@/components/console";
import { FAMILY_ICON, NIVEAU_SIGNAL, SUPPLY_SIGNAL } from "@/components/abris/signals";
import { ShelterModel } from "@/components/abris/maquette/ShelterModel";
import { EditShelterModal } from "@/components/entites/EditShelterModal";
import { FamiliesPanel } from "@/components/families/FamiliesPanel";
import { ShelterReading } from "@/components/entites/ShelterReading";
import { MembersPanel, VehiclesPanel, useHolderRoster } from "@/components/roster/RosterPanels";
import { EngagementsPanel, useHolderEngagements } from "@/components/entites/EngagementsPanel";
import { RecordTabs } from "@/components/poste/RecordTabs";
import { shelterTodos } from "@/lib/poste";
import { ROSTER_READ } from "@/lib/store/slices/roster";
import { shelterFamily, shelterReading } from "@/lib/entites";
import type { HolderKind } from "@/lib/roster";
import type { Shelter } from "@/lib/data/modules";
import { maintainsSide, sideOfShelter } from "@/lib/sides";

export function useCanEditShelter(shelterId: string): boolean {
  const permissions = useArgos((s) => s.permissions);
  const role = useArgos((s) => s.role);
  const side = useArgos((s) => sideOfShelter(s.shelters.find((x) => x.id === shelterId) ?? {}));
  const { kind, entityId } = useResponsibility();
  if (!hasPermission(permissions, "shelters:update")) return false;
  if (kind) return kind === "shelter" && entityId === shelterId;
  // Chaque côté tient ses abris (ADR 0044).
  return maintainsSide(role, side);
}

export function ShelterRecord({ shelter, onBack }: { shelter: Shelter; onBack?: () => void }) {
  const mo = useModules();
  const t = useDict();
  const e = mo.entites;
  const a = e.ab;
  const { n, pct } = useFormat();
  const permissions = useArgos((s) => s.permissions);
  const membres = useArgos((s) => s.holderMembers);
  const vehicules = useArgos((s) => s.holderVehicles);
  const canEdit = useCanEditShelter(shelter.id);
  const typologie = useTypologie()(shelter);
  const [edition, setEdition] = useState(false);

  // La fiche tient la liste nominative et le parc de l'abri ouverts tant qu'elle est affichée :
  // le volet Situation en a besoin (encadrement en poste), pas seulement le volet Personnel.
  useHolderRoster("shelter", shelter.id);
  const engagements = useHolderEngagements("shelter", shelter.id);
  const familles = useReading(shelter.id, (id) => api.getHouseholds(id), useArgos((s) => s.familiesTurn));
  const mien = <T extends { holderKind: HolderKind; holderId: string }>(v: T | null) =>
    v && v.holderKind === "shelter" && v.holderId === shelter.id ? v : null;
  const liste = mien(membres)?.members ?? null;
  const parc = mien(vehicules)?.vehicles ?? null;
  const lit = (permission: string) => permissions === null || mayRead(permissions, permission);

  const r = shelterReading(shelter, liste);
  const sat = NIVEAU_SIGNAL[r.occupancy];
  /** Ceux que le terrain envoie ici ont déjà leur place (ADR 0092). */
  const coming = familles.data?.expected.reduce((a, x) => a + x.awaited, 0) ?? 0;
  const famille = shelterFamily(shelter);
  const fam = a.family[famille];
  const supplyLabel = { ok: mo.shelters.sup_ok, low: mo.shelters.sup_low, critical: mo.shelters.sup_critical }[shelter.supplies];
  const ratio = shelter.occupants <= 0 ? e.staffing_empty : r.staffing.ratio === null ? e.staffing_none : tpl(e.staffing_ratio, { n: n(r.staffing.ratio) });
  const type =
    famille === "tentes"
      ? [mo.shelters.kind_tent, typologie].filter(Boolean).join(" · ")
      : famille === "dur"
        ? [mo.shelters.kind_hard, typologie].filter(Boolean).join(" · ")
        : famille === "hybride"
          ? [mo.shelters.kind_hybrid, typologie].filter(Boolean).join(" · ")
          : a.type_unknown;

  // L'opération servie (ADR 0036) : un lien vers son tableau de bord quand le poste la connaît.
  const so = mo.console.shelter_op;

  return (
    <>
      <Dossier
        back={onBack && { label: tpl(mo.console.back_to, { name: t.nav_shelters }), onClick: onBack }}
        trail={famille === "unknown" ? shelter.id : `${fam.code} · ${shelter.id}`}
        actions={
          <>
            {canEdit && (
              <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setEdition(true)}>
                <Icon path={UI_ICONS.edit} size={14} />
                {e.edit}
              </button>
            )}
            {onBack && <EraseEntityButton kind="shelter" id={shelter.id} name={shelter.nom} onErased={onBack} />}
          </>
        }
        identity={
          <DossierIdentity
            insignia={<Insignia size="lg" code={fam.code} icon={FAMILY_ICON[famille]} title={fam.long} />}
            code={shelter.id}
            title={shelter.nom}
            place={
              <>
                <bdi>{shelter.ville}</bdi>
                {shelter.province && (
                  <>
                    {" · "}
                    <bdi>{shelter.province}</bdi>
                  </>
                )}
              </>
            }
            side={sideOfShelter(shelter)}
            status={{ label: a.saturation[r.occupancy], signal: sat }}
            gauge={
              <ArcGauge
                value={shelter.capacity > 0 ? r.pct : null}
                signal={sat}
                label={a.gauge_label}
                display={shelter.capacity > 0 ? pct(r.pct) : undefined}
                sub={tpl(a.gauge_sub, { o: n(shelter.occupants), c: n(shelter.capacity) })}
              />
            }
          >
            <FactList
              facts={[
                { label: a.fact_capacity, value: n(shelter.capacity) },
                { label: a.fact_free, value: n(r.placesLeft), signal: r.occupancy === "ok" ? undefined : sat },
                ...(coming > 0 ? [{ label: mo.familles.register.held, value: n(coming), signal: "warn" as const }] : []),
                { label: a.fact_supplies, value: supplyLabel, signal: SUPPLY_SIGNAL[shelter.supplies] },
                { label: a.fact_staffing, value: `${ratio} · ${e.level[r.staffing.level]}`, signal: NIVEAU_SIGNAL[r.staffing.level] },
                { label: a.fact_type, value: <span dir="auto">{type}</span>, signal: famille === "unknown" ? "idle" : undefined },
                { label: so.label, value: <ServedOperation of={shelter} />, signal: shelter.incidentId || shelter.incidentElsewhere ? undefined : "idle" },
              ]}
            />
            <ResponsibleCard kind="shelter" entityId={shelter.id} entityName={shelter.nom} mayDesignate={canEdit} />
          </DossierIdentity>
        }
      >
        <RecordTabs
          name={shelter.nom}
          label={e.record_tabs}
          first="sit"
          onEdit={() => setEdition(true)}
          served={shelter.incidentId ? [shelter.incidentId] : []}
          todos={shelterTodos(shelter, familles.data?.announced.length, coming)}
          tabs={[
            { value: "sit", label: a.tab_situation, content: () => <ShelterReading shelter={shelter} named={liste} /> },
            { value: "fam", label: mo.familles.tab, count: familles.data?.families.filter((h) => !h.left).length, content: () => <FamiliesPanel shelter={shelter} reading={familles} /> },
            { value: "3d", label: mo.maquette.tab, content: () => <ShelterModel shelter={shelter} staff={r.staff} vehicles={parc?.length} mayCompose={canEdit} /> },
            { value: "pers", label: e.tab_staff, count: liste?.length, show: lit(ROSTER_READ.shelter.members), content: () => <MembersPanel /> },
            { value: "veh", label: e.tab_vehicles, count: parc?.length, show: lit(ROSTER_READ.shelter.vehicles), content: () => <VehiclesPanel /> },
            { value: "eng", label: e.tab_engagements, count: engagements.loading ? undefined : engagements.rows.length, content: () => <EngagementsPanel kind="shelter" id={shelter.id} /> },
          ]}
        />
      </Dossier>

      {edition && <EditShelterModal shelter={shelter} onClose={() => setEdition(false)} />}
    </>
  );
}
