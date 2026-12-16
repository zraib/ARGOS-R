"use client";

// ============================================================================
// IRIS — la fiche d'un abri (ADR 0032)
//
// Un abri se gère par ses chiffres (places, hébergés, ravitaillement), mais
// il tient par ses équipes : la fiche montre donc, sous la lecture
// opérationnelle, le personnel qui le fait tourner (liste nominative), ses
// véhicules et ce qui en est parti sur un incident. L'encadrement de la
// lecture vient de la liste nominative quand elle est tenue : qui est EN
// POSTE, pas qui est inscrit.
//
// Modifier : `shelters:update`, et un Responsable Abri seulement sur le sien.
// Effacer : `shelters:archive` ; le serveur refuse un abri occupé ou qui
// tient encore du monde, et dit pourquoi.
// ============================================================================

import { useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { hasPermission } from "@/lib/permissions";
import { useResponsibility } from "@/lib/responsibility";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useFormat } from "@/lib/i18n/useFormat";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { EraseEntityButton } from "@/components/registres/EraseEntity";
import { Champ, EtatAppro, useTypologie } from "@/components/opsnet/OpsnetParts";
import { shelterPosition } from "@/lib/ai/opsnetAffecteur";
import { EditShelterModal } from "@/components/entites/EditShelterModal";
import { ShelterReading } from "@/components/entites/ShelterReading";
import { HolderTabs } from "@/components/entites/HolderTabs";
import type { Shelter } from "@/lib/data/modules";

export function useCanEditShelter(shelterId: string): boolean {
  const permissions = useArgos((s) => s.permissions);
  const role = useArgos((s) => s.role);
  const { kind, entityId } = useResponsibility();
  if (!hasPermission(permissions, "shelters:update")) return false;
  return role !== "resp_shelter" || (kind === "shelter" && entityId === shelterId);
}

export function ShelterRecord({ shelter, onBack }: { shelter: Shelter; onBack: () => void }) {
  const t = useDict();
  const m = useModules();
  const e = m.entites;
  const { n } = useFormat();
  const cities = useArgos((s) => s.cities);
  const membres = useArgos((s) => s.holderMembers);
  const canEdit = useCanEditShelter(shelter.id);
  const typologie = useTypologie()(shelter);
  const [edition, setEdition] = useState(false);

  const liste = membres && membres.holderKind === "shelter" && membres.holderId === shelter.id ? membres.members : null;
  const recense = shelter.adults + shelter.children + shelter.elderly > 0;
  const ll = shelterPosition(shelter, cities);

  return (
    <div className="flex flex-col gap-4">
      <section className="carte flex flex-col gap-4 p-4" aria-labelledby="fiche-abri">
        <div className="flex flex-wrap items-start gap-3">
          <button
            type="button"
            aria-label={e.back_shelters}
            title={e.back_shelters}
            className="cible-tactile -ms-1.5 flex shrink-0 items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
            onClick={onBack}
          >
            <Icon path={UI_ICONS.arrowLeft} size={16} strokeWidth={2} className="rtl:rotate-180" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 id="fiche-abri" dir="auto" className="break-words text-lg font-semibold leading-tight tracking-tight text-fg [text-align:match-parent]">
              {shelter.nom}
            </h2>
            <p className="mt-0.5 break-words text-[13px] text-fg-2">
              <bdi>{shelter.ville}</bdi>
              {typologie && <span> · {typologie}</span>}
              <span className="text-fg-3"> · </span>
              <bdi className="font-mono text-xs">{shelter.id}</bdi>
            </p>
          </div>
          <span className="mt-1 shrink-0">
            <EtatAppro niveau={shelter.supplies} />
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2 empty:hidden max-sm:w-full">
            {canEdit && (
              <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setEdition(true)}>
                <Icon path={UI_ICONS.edit} size={14} />
                {e.edit}
              </button>
            )}
            <EraseEntityButton kind="shelter" id={shelter.id} name={shelter.nom} onErased={onBack} />
          </div>
        </div>

        <ShelterReading shelter={shelter} named={liste} />

        <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            {recense ? (
              <>
                <Champ label={t.ops_children} mono>{n(shelter.children)}</Champ>
                <Champ label={t.ops_adults} mono>{n(shelter.adults)}</Champ>
                <Champ label={t.ops_elderly} mono>{n(shelter.elderly)}</Champ>
              </>
            ) : (
              // Un recensement absent est DIT : trois zéros se liraient « aucun enfant ».
              <Champ label={t.ops_composition} className="col-span-2 sm:col-span-3">
                <span className="text-fg-3">{m.capacite.opsnet.census_missing}</span>
              </Champ>
            )}
            <Champ label={t.ops_staff} mono>{n(shelter.staff)}</Champ>
            {/* La position vient de la COMMUNE, pas de l'abri : le dire évite
                qu'un point sur une carte passe pour une adresse. */}
            <Champ label={t.ops_position} className="col-span-2">
              {ll ? (
                <>
                  {t.ops_pos_from_city} <span className="font-mono tabular-nums" dir="ltr">{ll[1].toFixed(3)}, {ll[0].toFixed(3)}</span>
                </>
              ) : (
                t.ops_pos_unresolved
              )}
            </Champ>
          </dl>
          <ResponsibleCard kind="shelter" entityId={shelter.id} />
        </div>
      </section>

      <HolderTabs kind="shelter" id={shelter.id} />

      {edition && <EditShelterModal shelter={shelter} onClose={() => setEdition(false)} />}
    </div>
  );
}
