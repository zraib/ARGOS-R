// ============================================================================
// IRIS — Copilot · Instantané opérationnel transmis au modèle à CHAQUE
// question, calculé en temps réel depuis le contexte (données du compte → AiContext).
//
// C'est la seule source d'agrégats (totaux, moyennes, répartitions) que le
// modèle a le droit d'utiliser : sans lui, il reprenait des chiffres de
// phrases anciennes de la Couche 1 plutôt que de lire les données. Tout est
// typé sur le domaine (pas de lecture « au cas où » de champs inexistants).
// ============================================================================

import { aggregateCasualties, filterActiveIncidents, freeBeds, freeIcuBeds, isReported } from "./sources";
import { outlookFacts } from "./intents/outlook";
import type { AiContext } from "./types";

interface CasualtyPerTypeLight {
  type: string;
  deces: number;
  blesses: number;
  infectes: number;
  contamines: number;
  disparus: number;
  total: number;
}

function countBy<T>(items: T[], key: (item: T) => string, limit: number): { nom: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const it of items) {
    const k = key(it).trim() || "—";
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([nom, count]) => ({ nom, count }));
}

/** L'instantané : incidents (bilan humain à 7 dimensions), hôpitaux, unités, équipements, ORSEC. */
export function buildOperationalSnapshot(ctx: AiContext): Record<string, unknown> {
  const incidents = ctx.incidents ?? [];
  const hospitals = ctx.hospitals ?? [];
  const units = ctx.units ?? [];
  const equipment = ctx.equipment ?? [];
  const ouverts = filterActiveIncidents(incidents);
  const critiques = ouverts.filter((i) => i.sev === "high");

  // Bilan humain — le MÊME agrégateur que le tableau de bord et la page
  // incidents : chaque dimension reste explicite (contaminés ≠ blessés).
  const agg = aggregateCasualties(incidents, 10);
  const t = agg.totals;
  const parType: CasualtyPerTypeLight[] = agg.byType.map((r) => ({
    type: r.type, deces: r.dead, blesses: r.injured, infectes: r.infected, contamines: r.contaminated,
    disparus: r.missing, total: r.total,
  }));

  // Hôpitaux : répartition par tension d'occupation. Un établissement sans
  // déclaration n'est pas un établissement vide : il est compté à part.
  let nonRenseignes = 0, confortables = 0, enTension = 0, satures = 0, sommeOcc = 0, echantillons = 0, litsTot = 0, reaTot = 0;
  for (const h of hospitals) {
    litsTot += h.lits;
    reaTot += h.rea;
    if (!isReported(h)) { nonRenseignes += 1; continue; }
    const pct = h.lits > 0 ? Math.round((h.occ / h.lits) * 100) : 0;
    if (pct > 0) { sommeOcc += pct; echantillons += 1; }
    if (pct >= 92) satures += 1;
    else if (pct >= 75) enTension += 1;
    else confortables += 1;
  }

  // Unités : statut tenu par le serveur, compté comme au tableau ORSEC :
  // une unité en alerte est donnée à part, ni disponible ni engagée.
  const disponibles = units.filter((u) => u.dispo === "ready").length;
  const enAlerte = units.filter((u) => u.dispo === "standby").length;
  const deployees = units.filter((u) => u.dispo === "deployed").length;
  const readiness = units.length ? Math.round(units.reduce((s, u) => s + u.readiness, 0) / units.length) : null;

  // Équipements : références sous le seuil ou hors service.
  const ruptures = equipment.filter((e) => e.stock < e.threshold || e.cond === "oos").length;

  const o = ctx.orsec;
  return {
    horodatage_utc: new Date().toISOString(),
    incidents: {
      total_catalogues: incidents.length,
      en_cours_ouverts: ouverts.length,
      // Même règle que le compteur « Critiques » des écrans.
      critiques_en_cours: critiques.length,
      fermes_archives: Math.max(0, incidents.length - ouverts.length),
      // Critiques région par région : sans ce compte, le modèle répartissait
      // lui-même le total.
      regions_impactees: countBy(ouverts, (i) => i.region, 12).map((r) => ({
        ...r,
        critiques: critiques.filter((i) => (i.region.trim() || "—") === r.nom).length,
      })),
      types_incidents: countBy(ouverts, (i) => i.type, 12),
      bilan_humain_global: {
        deces: t.dead, blesses: t.injured, infectes: t.infected, contamines: t.contaminated,
        disparus: t.missing,
        total_victimes_reference: t.total,
        semantique_par_categorie: {
          trauma_classique: { total: t.injured, label: "Blessés (traumatismes : incendies, inondations, accidents, séismes…)", presente: agg.flags.hasTrauma },
          epidemie_biologique: { total: t.infected, label: "Infectés (épidémies, foyers de maladie)", presente: agg.flags.hasEpidemic },
          nrbc_chimique_hazmat: { total: t.contaminated, label: "Contaminés (NRBC, chimique, industriel)", presente: agg.flags.hasNrb },
        },
      },
      bilan_humain_par_type_incident: parType,
    },
    hopitaux: {
      total_etablissements: hospitals.length,
      par_type: countBy(hospitals, (h) => h.kind ?? "—", 8),
      // Des nombres d'établissements : nommés par leurs seuils en pour cent, le
      // modèle les écrivait comme des pourcentages.
      nombre_etablissements_par_occupation: {
        confortables, en_tension: enTension, satures, non_renseignes: nonRenseignes,
        seuils: "confortable sous 75 % d'occupation, en tension de 75 à 91 %, saturé dès 92 %",
      },
      taux_occupation_moyen_pct: echantillons ? Math.round((sommeOcc / echantillons) * 10) / 10 : null,
      lits_total: litsTot,
      lits_rea_total: reaTot,
      lits_disponibles_total: hospitals.reduce((s, h) => s + (freeBeds(h) ?? 0), 0),
      lits_rea_disponibles_total: hospitals.reduce((s, h) => s + (freeIcuBeds(h) ?? 0), 0),
    },
    unites: {
      total_unites: units.length,
      par_ville: countBy(units, (u) => u.ville, 10),
      disponibles,
      en_alerte: enAlerte,
      deployees_ou_engagees: deployees,
      readiness_moyen_pct: readiness,
    },
    equipements: {
      total_references: equipment.length,
      par_categorie: countBy(equipment, (e) => e.cat, 10),
      references_en_rupture_ou_hs: ruptures,
    },
    orsec: o
      ? {
          niveau_alerte: o.planLevel,
          // `null` : le rôle ne lit pas le tableau ORSEC.
          plan_declenche: o.plan ? o.plan.active : null,
          plan_depuis: o.plan?.since ?? null,
          decisions_recentes: o.decisions.slice(-3).map((d) => `${d.time} · ${d.author} : ${d.decision}`),
          casualties: { deces: o.casualties.dead, blesses: o.casualties.injured, infectes: o.casualties.infected, contamines: o.casualties.contaminated, disparus: o.casualties.missing },
          moyens: { unites_engagees: o.units.engaged, unites_disponibles: o.units.available, personnels_engages: o.personnel.engaged, convois_en_route: o.convoys.enRoute },
          charge_hospitaliere_pct: o.hospitalLoad,
          abris_actifs: o.sheltersActive,
        }
      : null,
    // `null` : le compte ne lit pas la vigilance, ou ses sources tardent.
    vigilance_sept_jours: outlookFacts(ctx, false),
    intentions_possibles_depuis_catalogue: [
      "situation globale / synthèse multi-domaines",
      "liste / détail / statut / gravité / localisation des incidents",
      "bilan humain global ou par incident",
      "état des hôpitaux, lits disponibles, hôpitaux d'une ville, hôpital le plus proche",
      "posture des unités, potentiel mobilisable, classement des unités pour un incident",
      "analytique et KPI (tendance 7 j, temps de réponse, saturation, triage, utilisation des moyens)",
      "tendance 24 h / aujourd'hui vs hier / pics d'activité",
      "zones impactées / concentration critique",
      "inventaire des équipements / ruptures critiques",
      "vigilance sur sept jours : régions, aléas, manques",
      "ORSEC : niveau, plan déclenché ou non, moyens, victimes, décisions",
      "analyse croisée pour un incident (unités + hôpitaux + équipements)",
    ],
  };
}
