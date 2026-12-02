"use client";

import { useArgos, useDict, useModules } from "@/lib/store";
import { Modal } from "@/components/ui/Modal";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { Champ, EtatAppro, EtatUnite, Mesure, etatSaturation, useTypologie } from "@/components/opsnet/OpsnetParts";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { shelterPosition } from "@/lib/ai/opsnetAffecteur";
import type { Shelter } from "@/lib/data/modules";
import type { Unit } from "@/lib/types";

// ============================================================================
// OPSnet — fiches d'une unité et d'un abri
//
// Ouvertes depuis OPSnet comme depuis l'écran des abris : la même fiche, avec
// le titulaire et de quoi lui parler. Écrites ici pour que les deux écrans
// n'en tiennent pas chacun une version.
// ============================================================================

export function UnitDetailModal({ unit, onClose }: { unit: Unit | null; onClose: () => void }) {
  const t = useDict();
  const { n, pct } = useFormat();
  const incidents = useArgos((s) => s.incidents);
  if (!unit) return null;

  return (
    <Modal open title={unit.nom} onClose={onClose} size="md">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <EtatUnite dispo={unit.dispo} />
          <span dir="auto" className="text-[13px] text-fg-2">{unit.ville}</span>
        </div>
        <Mesure label={t.ops_readiness} value={pct(unit.readiness)} pct={unit.readiness} etat={etatSaturation(100 - unit.readiness)} />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Champ label={t.ops_commander}>
            <span dir="auto">{unit.cmdt}</span>
          </Champ>
          <Champ label={t.ops_strength} mono>
            {n(unit.eff)}
          </Champ>
          <Champ label={t.lbl_city}>
            <span dir="auto">{unit.ville}</span>
          </Champ>
          <Champ label={t.ops_position} mono>
            {unit.ll[1].toFixed(4)}, {unit.ll[0].toFixed(4)}
          </Champ>
        </dl>
        {/* Le commandant, son état de connexion, et de quoi lui parler — en
            direct, ou sur le canal de l'opération où l'unité est engagée. */}
        <ResponsibleCard
          kind="unit"
          entityId={unit.id}
          incidentId={incidents.find((i) => i.responders?.units?.includes(unit.id))?.id}
          afterContact={onClose}
        />
      </div>
    </Modal>
  );
}

export function ShelterDetailModal({ shelter, onClose }: { shelter: Shelter | null; onClose: () => void }) {
  const t = useDict();
  const m = useModules();
  const { n, pct: pourcent } = useFormat();
  const cities = useArgos((s) => s.cities);
  const typologie = useTypologie();
  if (!shelter) return null;

  const pct = Math.round((100 * shelter.occupants) / Math.max(1, shelter.capacity));
  const recense = shelter.adults + shelter.children + shelter.elderly > 0;
  const ll = shelterPosition(shelter, cities);
  const nature = typologie(shelter);

  return (
    <Modal open title={shelter.nom} onClose={onClose} size="md">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <EtatAppro niveau={shelter.supplies} />
          <span className="text-[13px] text-fg-2">
            <span dir="auto">{shelter.ville}</span>
            {nature ? ` · ${nature}` : ""}
          </span>
        </div>
        <Mesure
          label={t.ops_occupancy}
          value={tpl(m.capacite.occupancy_line, { o: n(shelter.occupants), c: n(shelter.capacity), p: pourcent(pct) })}
          pct={pct}
          etat={etatSaturation(pct)}
        />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <Champ label={t.ops_capacity} mono>
            {n(shelter.capacity)}
          </Champ>
          <Champ label={t.ops_occupants} mono>
            {n(shelter.occupants)}
          </Champ>
          <Champ label={t.ops_staff} mono>
            {n(shelter.staff)}
          </Champ>
          {recense ? (
            <>
              <Champ label={t.ops_children} mono>
                {n(shelter.children)}
              </Champ>
              <Champ label={t.ops_adults} mono>
                {n(shelter.adults)}
              </Champ>
              <Champ label={t.ops_elderly} mono>
                {n(shelter.elderly)}
              </Champ>
            </>
          ) : (
            // Un recensement absent est DIT : trois zéros se liraient « aucun enfant ».
            <Champ label={t.ops_composition} className="col-span-2 sm:col-span-3">
              <span className="text-fg-3">{m.capacite.opsnet.census_missing}</span>
            </Champ>
          )}
          <Champ label={t.ops_needs} className="col-span-2 sm:col-span-3">
            <span dir="auto">{shelter.needs.trim() || "—"}</span>
          </Champ>
          {/* La position vient de la COMMUNE, pas de l'abri : le dire évite
              qu'un point sur une carte passe pour une adresse. */}
          <Champ label={t.ops_position} className="col-span-2 sm:col-span-3">
            {ll ? (
              <>
                {t.ops_pos_from_city} <span className="font-mono tabular-nums">{ll[1].toFixed(3)}, {ll[0].toFixed(3)}</span>
              </>
            ) : (
              t.ops_pos_unresolved
            )}
          </Champ>
        </dl>
        <ResponsibleCard kind="shelter" entityId={shelter.id} afterContact={onClose} />
      </div>
    </Modal>
  );
}
