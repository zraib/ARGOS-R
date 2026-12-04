"use client";

// Les deux chiffres de chaque section, lus dans l'état déjà chargé : la
// fenêtre des sections ne lance aucune requête à elle seule.

import { useArgos, useModules } from "@/lib/store";
import { isActiveIncident, isPlumeCandidate } from "@/lib/derive";
import { areaDef, visibleGroups, type SectionKey } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { useFormat } from "@/lib/i18n/useFormat";

export interface SectionFigure {
  value: string;
  label: string;
  /** Le chiffre signale une tension (incidents critiques) : il passe au rouge. */
  alert?: boolean;
}

export function useSectionFigures(): Record<SectionKey, SectionFigure[]> {
  const sh = useModules().shell;
  const ctx = useNavContext();
  const { n } = useFormat();
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const quakes = useArgos((s) => s.quakes);

  const active = incidents.filter(isActiveIncident);
  const critical = active.filter((i) => i.sev === "high").length;
  const freeBeds = hospitals.reduce((sum, h) => sum + Math.max(0, h.lits - h.occ), 0);
  const maxMag = quakes.reduce((max, q) => Math.max(max, q.mag), 0);
  const simulators = visibleGroups(areaDef("simulation"), ctx).find((g) => g.key === "scenarios")?.items.length ?? 0;

  return {
    anticipation: [
      { value: n(quakes.length), label: sh.m_quakes },
      { value: maxMag > 0 ? maxMag.toFixed(1) : sh.m_none, label: sh.m_mag_max },
    ],
    capacite: [
      { value: n(units.filter((u) => u.dispo === "ready").length), label: sh.m_units_ready },
      { value: n(freeBeds), label: sh.m_beds_free_short },
    ],
    operations: [
      { value: n(active.length), label: sh.m_active_incidents },
      { value: n(critical), label: sh.m_critical, alert: critical > 0 },
    ],
    simulation: [
      { value: n(simulators), label: sh.m_simulators },
      { value: n(active.filter(isPlumeCandidate).length), label: sh.m_chem_incidents },
    ],
  };
}
