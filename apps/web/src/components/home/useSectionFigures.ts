"use client";

// Les chiffres de chaque section, lus dans l'état déjà chargé : la fenêtre
// des sections ne lance aucune requête à elle seule.
//
// Un chiffre qu'on ne connaît pas encore (données ou droits du rôle pas
// encore lus) s'affiche « — », lu « aucune donnée » ; un flux coupé le dit en
// toutes lettres plutôt que d'afficher un zéro qui passerait pour un calme.
// Un chiffre que le rôle ne peut pas lire n'apparaît pas : un « 0 » laisserait
// croire que rien ne se passe.

import { useArgos, useModules } from "@/lib/store";
import { isActiveIncident, isSimulable } from "@/lib/derive";
import type { SectionKey } from "@/lib/nav";
import { useFormat } from "@/lib/i18n/useFormat";
import { ACT_LEVEL, regionsFrom } from "@/lib/anticipation/vigilance";
import { mayRead } from "@/lib/permissions";
import { DOMAIN_READS } from "@/lib/store/slices/domain";

export interface SectionFigure {
  label: string;
  /** Valeur affichée ; `null` : pas de chiffre, le libellé est un état (« Vigilance indisponible »). */
  value: string | null;
  /** Le chiffre est inconnu : « — » à l'écran, `m_none_sr` pour les lecteurs d'écran. */
  unknown?: boolean;
  /** Le chiffre signale une tension (incidents critiques) : il passe au rouge. */
  alert?: boolean;
}

export function useSectionFigures(): Record<SectionKey, SectionFigure[]> {
  const sh = useModules().shell;
  const { n } = useFormat();
  const permissions = useArgos((s) => s.permissions);
  // `mayRead(null, …)` dit oui tant que les droits sont inconnus : on attend
  // de les connaître avant d'afficher quoi que ce soit.
  const loaded = useArgos((s) => s.domainLoaded) && permissions !== null;
  const lisible = (perm: string) => permissions !== null && mayRead(permissions, perm);
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const watch = useArgos((s) => s.watch);
  const watchStatus = useArgos((s) => s.watchStatus);

  const inconnu = (label: string): SectionFigure => ({ label, value: sh.m_none, unknown: true });
  const chiffre = (perm: string, label: string, v: number, alert = false): SectionFigure[] =>
    !loaded ? [inconnu(label)] : lisible(perm) ? [{ label, value: n(v), alert: alert && v > 0 }] : [];

  const active = incidents.filter(isActiveIncident);
  const critical = active.filter((i) => i.sev === "high").length;
  const freeBeds = hospitals.reduce((sum, h) => sum + Math.max(0, h.lits - h.occ), 0);
  // Aucune source n'a rien donné : une vigilance à zéro passerait pour un calme.
  const mute = watch ? watch.regions.every((r) => r.level === null) : watchStatus === "error";

  const anticipation: SectionFigure[] =
    permissions !== null && !lisible("seismic:view")
      ? []
      : mute
        ? [{ label: sh.m_watch_down, value: null }]
        : watch === null
          ? [inconnu(sh.m_regions_high), inconnu(sh.m_gaps)]
          : [
              { label: sh.m_regions_high, value: n(regionsFrom(watch.regions, ACT_LEVEL).length), alert: regionsFrom(watch.regions, 4).length > 0 },
              { label: sh.m_gaps, value: n(watch.gaps.length) },
            ];

  return {
    anticipation,
    capacite: [
      ...chiffre(DOMAIN_READS.units, sh.m_units_ready, units.filter((u) => u.dispo === "ready").length),
      ...chiffre(DOMAIN_READS.hospitals, sh.m_beds_free_short, freeBeds),
    ],
    operations: [
      ...chiffre(DOMAIN_READS.incidents, sh.m_active_incidents, active.length),
      ...chiffre(DOMAIN_READS.incidents, sh.m_critical, critical, true),
    ],
    // Ce chiffre parle des modèles : un rôle qui n'en ouvre aucun, faute de lire le registre des scénarios (ADR 0110), ne le voit pas.
    simulation: permissions !== null && !lisible("scenarios:view") ? [] : chiffre(DOMAIN_READS.incidents, sh.m_simulable, active.filter(isSimulable).length),
  };
}
