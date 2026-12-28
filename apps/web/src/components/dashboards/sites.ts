"use client";

// ============================================================================
// IRIS — les sites d'un registre, prêts à poser sur un croquis
//
// La taille dit la capacité, la couleur l'état : la même règle pour un
// hôpital, un abri, une morgue ou une unité, sur l'accueil de la section comme
// sur le tableau de bord du registre.
// ============================================================================

import { useMemo } from "react";
import { useDict, useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import type { SitePoint } from "@/components/charts/SiteMap";
import type { Signal } from "@/components/console/signal";
import { SIGNAL_STROKE } from "@/components/dashboards/parts";
import { LOAD_SIGNAL } from "@/components/soins/hospinetConsole";
import { NIVEAU_SIGNAL } from "@/components/abris/signals";
import { MORGUE_LOAD_SIGNAL, morgueLoad } from "@/components/morgue/morgueConsole";
import { DISPO_SIGNAL } from "@/components/entites/UnitRecord";
import { dispoLabel } from "@/lib/helpers";
import { assignableBeds, freeIcu, hospitalLoad } from "@/lib/soins";
import { shelterReading } from "@/lib/entites";
import { presentBodies } from "@/lib/morgue";
import { openMorgues } from "@/lib/dashboards/synthese";
import type { Shelter } from "@/lib/data/modules";
import type { Hospital, MorgueSite, MortuaryRecord, Unit } from "@/lib/types";

/** Un site et son état, écrit : la légende et le tableau le reprennent. */
export interface DashSite extends SitePoint {
  signal: Signal;
  state: string;
}

const site = (s: Omit<DashSite, "color">): DashSite => ({ ...s, color: SIGNAL_STROKE[s.signal] });

export function useHospitalSites(hospitals: readonly Hospital[]): DashSite[] {
  const net = useModules().soins.net;
  const { n } = useFormat();
  return useMemo(
    () =>
      hospitals
        .filter((h) => h.ll)
        .map((h) => {
          const load = hospitalLoad(h);
          const [beds, icu] = [assignableBeds(h), freeIcu(h)];
          return site({
            id: h.id,
            label: h.nom,
            ll: h.ll,
            size: h.lits,
            signal: LOAD_SIGNAL[load],
            state: net.load[load],
            facts: [
              ...(beds === null ? [] : [{ label: net.stat_free_beds, value: n(beds) }]),
              ...(icu === null || h.rea === 0 ? [] : [{ label: net.stat_icu_free, value: n(icu) }]),
            ],
          });
        }),
    [hospitals, net, n],
  );
}

export function useShelterSites(shelters: readonly Shelter[]): DashSite[] {
  const a = useModules().entites.ab;
  const { n } = useFormat();
  return useMemo(
    () =>
      shelters.flatMap((s) => {
        if (!s.ll) return [];
        const r = shelterReading(s);
        return [
          site({
            id: s.id,
            label: s.nom,
            ll: s.ll,
            size: s.capacity,
            signal: NIVEAU_SIGNAL[r.occupancy],
            state: a.saturation[r.occupancy],
            facts: [
              { label: a.m_sheltered, value: n(s.occupants) },
              { label: a.stat_free, value: n(r.placesLeft) },
            ],
          }),
        ];
      }),
    [shelters, a, n],
  );
}

export function useMorgueSites(morgues: readonly MorgueSite[], records: readonly MortuaryRecord[]): DashSite[] {
  const km = useModules().console.morgues;
  const { n } = useFormat();
  return useMemo(
    () =>
      openMorgues(morgues).flatMap((s) => {
        const ll = s.deployment?.ll ?? s.ll;
        if (!ll) return [];
        const present = presentBodies(s, records);
        const load = morgueLoad(s, present);
        return [
          site({
            id: s.id,
            label: s.nom,
            ll,
            size: s.capacity,
            signal: MORGUE_LOAD_SIGNAL[load],
            state: km.load[load],
            facts: [
              { label: km.present, value: n(present) },
              { label: km.free, value: n(Math.max(0, s.capacity - present)) },
            ],
          }),
        ];
      }),
    [morgues, records, km, n],
  );
}

export function useUnitSites(units: readonly Unit[]): DashSite[] {
  const t = useDict();
  const o = useModules().console.opsnet;
  const { n, pct } = useFormat();
  return useMemo(
    () =>
      units
        .filter((u) => u.ll)
        .map((u) => site({
          id: u.id,
          label: u.nom,
          ll: u.ll,
          size: u.eff,
          signal: DISPO_SIGNAL[u.dispo],
          state: dispoLabel(u.dispo, t),
          facts: [
            { label: o.stat_eff, value: n(u.eff) },
            { label: o.card_readiness, value: pct(u.readiness) },
          ],
        })),
    [units, t, o, n, pct],
  );
}
