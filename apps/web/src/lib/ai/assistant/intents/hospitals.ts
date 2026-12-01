// ============================================================================
// ARGOS — assistant IA · Intentions « hôpitaux » : état, plus proches, accessibilité.
//
// Extrait de l'ancien `assistant.ts` (2 782 lignes) lors de la refactorisation :
// même code, découpé par responsabilité pour être lisible, testable et
// modifiable sans relire le tout. Voir `index.ts` pour la surface publique.
// ============================================================================

import { resolveTarget } from "../enrich";
import { parseCapability, parseEquipCategory, parseThreshold } from "./equipment";
import { DISPO_LABEL, INCIDENT_PLACE, UNIT_CODE, norm } from "../labels";
import { byOccupancyDesc, hospitalRow, incidentRow, occupancyText, rowFreeBeds, rowFreeIcu } from "../rows";
import type { AiAnswer, AiContext, AiHospitalRow, AiUnitResult } from "../types";
import { etaMinutes, UNIT_CAPS, CAP_LABELS } from "@/lib/reco";
import type { Hospital } from "@/lib/types";
import { exampleIncidentId, suggestionsForIncident, suggestionsGeneric, withValidIncident } from "./guard";

// --- Intentions : existentes (gardées) ------------------------------------

export function reachability(q: string, ctx: AiContext): AiAnswer {
  const target = resolveTarget(q, ctx.incidents);
  const threshold = parseThreshold(q);
  const cap = parseCapability(q);
  const equipCat = parseEquipCategory(q);

  if (!target) {
    return {
      intent: "reachability",
      layer1: "portée d'unités — lieu non résolu",
      text: `Je n'ai pas identifié le lieu ou l'opération visée. Précisez une zone (ex. « Al Haouz », « Ourika », « Al Hoceïma ») ou un identifiant (ex. « ${exampleIncidentId(ctx)} »).`,
    };
  }

  const equipUnitIds = equipCat
    ? new Set(ctx.equipment.filter((e) => e.cat === equipCat).map((e) => UNIT_CODE[e.unit]).filter(Boolean))
    : null;

  let rows: AiUnitResult[] = ctx.units.map((u) => {
    const caps = UNIT_CAPS[u.id] ?? [];
    return {
      id: u.id,
      nom: u.nom,
      ville: u.ville,
      etaMin: etaMinutes(u.ll, target.ll),
      caps: caps.map((c) => CAP_LABELS[c]),
      dispo: DISPO_LABEL[u.dispo] ?? u.dispo,
      within: true,
    };
  });

  if (cap || equipUnitIds) {
    rows = rows.filter((r) => {
      const capOk = cap ? (UNIT_CAPS[r.id] ?? []).includes(cap) : false;
      const equipOk = equipUnitIds ? equipUnitIds.has(r.id) : false;
      return capOk || equipOk;
    });
  }

  rows.sort((a, b) => a.etaMin - b.etaMin);
  if (threshold != null) rows.forEach((r) => (r.within = r.etaMin <= threshold));

  const capLabel = cap ? CAP_LABELS[cap] : equipCat ? `équipement « ${equipCat} »` : null;
  const placeName = INCIDENT_PLACE[target.id] ?? target.region;
  const layer1 = [
    `unités pour ${placeName} (${target.id})`,
    capLabel ? `capacité = ${capLabel}` : null,
    threshold != null ? `ETA ≤ ${threshold} min` : null,
  ].filter(Boolean).join(", ");

  const within = rows.filter((r) => r.within);
  let text: string;
  if (rows.length === 0) {
    text = `Aucune unité ne correspond à la capacité demandée${capLabel ? ` (${capLabel})` : ""}.`;
  } else if (threshold != null && within.length === 0) {
    const nearest = rows[0];
    text = `Aucune unité ne peut atteindre ${placeName} en moins de ${threshold} min. La plus proche est ${nearest.nom} (${nearest.ville}), ETA ~${nearest.etaMin} min.`;
  } else {
    const list = (threshold != null ? within : rows.slice(0, 4))
      .map((r) => `${r.nom} (${r.ville}) — ETA ~${r.etaMin} min`)
      .join(" ; ");
    text = `${threshold != null ? within.length : Math.min(4, rows.length)} unité(s) correspondent : ${list}.`;
  }

  return { intent: "reachability", layer1, text, units: rows };
}


// Mots à retirer avant de chercher un nom de ville : les mots-outils de la
// question et le vocabulaire hospitalier. Les LIMITES DE MOTS sont
// indispensables : sans elles, l'alternative « a » (et « de », « du », « les »)
// mangeait les lettres à l'intérieur des noms — « casablanca » devenait
// « c s bl nc » et aucune ville n'était plus reconnue.
const MOTS_OUTILS = /\b(liste|etat|statut|bilan|situation|vue|apercu|panorama|tous|tout|ensemble|capacite|saturation|occupation|disponibilite|les|des|du|de|la|le|l|a|au|aux|pour|sur|dans|quelle|quel|quels|quelles|combien|y|il)\b/g;
const MOTS_SANTE = /\b(hopital|hopitaux|hospinet|hospi|etablissement|etablissements|sante|chu|chr|chp|clinique|cliniques|rea|lit|lits)\b/g;

/**
 * Extrait une ville d'une question « hôpitaux de X ». D'abord contre les villes
 * RÉELLEMENT présentes dans le catalogue des hôpitaux (exact, puis la plus
 * longue qui correspond — évite Fès ⊂ Safi), puis les villes de la plateforme
 * (unités / incidents) transmises via `extraCities`, enfin un seed minimal
 * SI le catalogue est vide.
 * Retourne `null` dès que rien d'exploitable ne reste : la question porte alors
 * sur le réseau entier.
 */
export function extractHospitalCityFromQuery(q: string, hospitals: Hospital[], extraCities: string[] = []): { villeNorm: string; villeDisplay: string } | null {
  const stripped = norm(q)
    .replace(/[?!.,;:'"()]/g, " ")
    .replace(MOTS_SANTE, " ")
    .replace(MOTS_OUTILS, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Sous trois caractères, on ne devine pas une ville.
  if (stripped.length < 3) return null;
  const compact = stripped.replace(/[\s-]/g, "");

  let best: { villeNorm: string; villeDisplay: string; score: number } | null = null;
  const vues = new Set<string>();
  for (const h of hospitals) {
    const vRaw = (h.ville || "").trim();
    if (!vRaw) continue;
    const v = norm(vRaw);
    if (!v || vues.has(v)) continue;
    vues.add(v);
    const vCompact = v.replace(/[\s-]/g, "");
    let score = 0;
    if (stripped === v || stripped === v.replace(/-/g, " ")) score = 1000 + v.length;
    else if (compact === vCompact) score = 950 + v.length;
    else if (new RegExp(`(^| )${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`).test(stripped)) score = 800 + v.length;
    else if (v.includes(stripped)) score = 700 + stripped.length;
    else if (vCompact.includes(compact) || compact.includes(vCompact)) score = 300 + v.length;
    if (score > 0 && (!best || score > best.score)) best = { villeNorm: v, villeDisplay: vRaw, score };
  }
  // 2) Villes de la plateforme (unités / incidents) transmises par le routeur —
  //    évite de faire dépendre uniquement du catalogue hôpitaux.
  for (const raw of extraCities) {
    const vRaw = (raw || "").trim();
    if (!vRaw) continue;
    const v = norm(vRaw);
    if (!v || vues.has(v)) continue;
    vues.add(v);
    const vCompact = v.replace(/[\s-]/g, "");
    let score = 0;
    if (stripped === v || stripped === v.replace(/-/g, " ")) score = 980 + v.length;
    else if (compact === vCompact) score = 930 + v.length;
    else if (new RegExp(`(^| )${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`).test(stripped)) score = 780 + v.length;
    else if (v.includes(stripped)) score = 680 + stripped.length;
    else if (vCompact.includes(compact) || compact.includes(vCompact)) score = 280 + v.length;
    if (score > 0 && (!best || score > best.score)) best = { villeNorm: v, villeDisplay: vRaw, score };
  }
  if (best) return { villeNorm: best.villeNorm, villeDisplay: best.villeDisplay };

  // Repli : seed minimal (seulement si catalogue ET extraCities vides).
  const SEED: [RegExp, string][] = [
    [/(^| )casa(blanca)?( |$)/, "Casablanca"], [/(^| )rabat( |$)/, "Rabat"], [/(^| )marrakech( |$)/, "Marrakech"],
    [/(^| )fe[sz]( |$)/, "Fès"], [/(^| )tanger( |$)/, "Tanger"], [/(^| )agadir( |$)/, "Agadir"], [/(^| )meknes( |$)/, "Meknès"],
    [/(^| )oujda( |$)/, "Oujda"], [/(^| )tetouan( |$)/, "Tétouan"], [/(^| )safi( |$)/, "Safi"], [/(^| )kenitra( |$)/, "Kénitra"],
    [/(^| )nador( |$)/, "Nador"], [/(^| )beni ?mellal( |$)/, "Béni Mellal"], [/(^| )errachidia( |$)/, "Errachidia"],
    [/(^| )ouarzazate( |$)/, "Ouarzazate"], [/(^| )temara( |$)/, "Témara"], [/(^| )mohammedia( |$)/, "Mohammedia"],
    [/(^| )taza( |$)/, "Taza"], [/(^| )settat( |$)/, "Settat"], [/(^| )taroudant( |$)/, "Taroudant"],
    [/(^| )al ?hoceima( |$)/, "Al Hoceïma"], [/(^| )sale( |$)/, "Salé"], [/(^| )guercif( |$)/, "Guercif"],
    [/(^| )berkane( |$)/, "Berkane"], [/(^| )tiznit( |$)/, "Tiznit"], [/(^| )essaouira( |$)/, "Essaouira"],
    [/(^| )chefchaouen( |$)/, "Chefchaouen"], [/(^| )larache( |$)/, "Larache"], [/(^| )laayoune( |$)/, "Laâyoune"],
    [/(^| )dakhla( |$)/, "Dakhla"],
  ];
  for (const [re, name] of SEED) if (re.test(stripped)) return { villeNorm: norm(name), villeDisplay: name };
  return null;
}


/**
 * Agrégats d'un ensemble d'établissements, comptés sur ceux qui ont DÉCLARÉ
 * leur occupation : un établissement sans déclaration n'a ni lits libres ni
 * taux, il ne fait pas baisser une moyenne et n'ajoute pas de lits « libres ».
 */
function agregat(rows: AiHospitalRow[]) {
  const declares = rows.filter((h) => h.occPct !== null);
  const moyenne = (arr: AiHospitalRow[], k: "occPct" | "icuPct") => {
    const d = arr.filter((h) => h[k] !== null);
    return d.length ? Math.round(d.reduce((a, h) => a + (h[k] ?? 0), 0) / d.length) : null;
  };
  const litsDeclares = declares.reduce((s, h) => s + h.lits, 0);
  const litsDispo = declares.reduce((s, h) => s + (rowFreeBeds(h) ?? 0), 0);
  return {
    declares: declares.length,
    nonDeclares: rows.length - declares.length,
    litsTot: rows.reduce((s, h) => s + h.lits, 0),
    reaTot: rows.reduce((s, h) => s + h.rea, 0),
    litsDispo,
    marge: litsDeclares ? Math.round((litsDispo * 100) / litsDeclares) : 0,
    reaDispo: declares.reduce((s, h) => s + (rowFreeIcu(h) ?? 0), 0),
    saturated: declares.filter((h) => (h.occPct ?? 0) >= 90 || (h.icuPct ?? 0) >= 95),
    avg: (arr: AiHospitalRow[]) => moyenne(arr, "occPct"),
    avgRea: (arr: AiHospitalRow[]) => moyenne(arr, "icuPct"),
  };
}

/** « 72% » ou « non renseignée ». */
const pctOuNR = (v: number | null) => (v === null ? "non renseignée" : `${v}%`);

/** Lits disponibles, en texte : seulement ceux que les établissements ont déclarés. */
function dispoTexte(a: ReturnType<typeof agregat>): string {
  if (a.declares === 0) return "occupation non renseignée (aucun établissement n'a déclaré)";
  const nr = a.nonDeclares ? ` · ${a.nonDeclares} établissement(s) non renseigné(s)` : "";
  return `**${a.litsDispo.toLocaleString("fr-FR")} lits disponibles déclarés** par ${a.declares} établissement(s) (${a.marge}% marge) · REA libres **${a.reaDispo}**${nr}`;
}

export function hospitalsStatus(q: string, ctx: AiContext): AiAnswer {
  // Une ville dans la question → seulement ses établissements.
  const hospitals = ctx.hospitals ?? [];
  const cityMatch = extractHospitalCityFromQuery(q, hospitals);
  if (cityMatch) return hospitalsByCity(q, ctx, cityMatch);
  const mil = hospitals.filter((h) => h.kind === "mil");
  const civ = hospitals.filter((h) => h.kind?.startsWith("civ"));
  const rows = [...mil, ...civ].map((h) => hospitalRow(h));
  rows.sort(byOccupancyDesc);
  const milRows = mil.map((h) => hospitalRow(h));
  const civRows = civ.map((h) => hospitalRow(h));
  const ag = agregat(rows);
  const { saturated, litsTot, litsDispo, reaTot, reaDispo, avg, avgRea } = ag;
  const lines = [
    `ÉTAT DU RÉSEAU HOSPITALIER · ${hospitals.length} établissements · ${litsTot.toLocaleString("fr-FR")} lits au total · REA totale : ${reaTot} · ${dispoTexte(ag)}`,
    `Militaire (${mil.length}) : occ. moyenne ${pctOuNR(avg(milRows))} · REA moyenne ${pctOuNR(avgRea(milRows))}`,
    civ.length ? `Civil (${civ.length}) : occ. moyenne ${pctOuNR(avg(civRows))} · REA moyenne ${pctOuNR(avgRea(civRows))}` : "",
    saturated.length ? `Établissements sous tension (≥90% occupation lits ou ≥95% REA) : ${saturated.length}` : ag.declares ? "Aucun établissement sous tension." : "",
    ...saturated.map((h) => `  ⚠ ${h.nom} (${h.ville}) · ${occupancyText(h)}`),
    rows.length ? `TOP 8 — taux lits disponibles (du PLUS saturé au MOINS saturé, non renseignés en dernier) — chaque établissement transmis dans JSON pour réponse détaillée :` : "",
    ...rows.slice(0, 8).map((h) => `  • ${h.nom} (${h.ville}) · ${occupancyText(h)}`),
  ].filter(Boolean);
  return {
    intent: "hospitals_status",
    layer1: "état réseau hospitalier : militaire + civil, occupation / REA, établissements sous tension",
    text: lines.join("\n"),
    hospitals: rows.slice(0, Math.max(50, rows.length)),
    stats: {
      totalHospitals: hospitals.length,
      totalLits: litsTot,
      litsDisponibles: ag.declares ? litsDispo : undefined,
      occMoyennePct: avg(rows) ?? undefined,
      totalRea: reaTot,
      reaDisponibles: ag.declares ? reaDispo : undefined,
      etablissementsSousTension: saturated.length,
      etablissementsNonRenseignes: ag.nonDeclares,
    },
    suggestions: suggestionsGeneric({
      national: ["Hôpitaux de Marrakech", "Hôpitaux les plus proches d'Al Haouz"],
      primary: { label: "Posture globale hôpitaux", query: "Posture globale hôpitaux ?" },
    }),
    analytics: ctx.analytics ?? null,
  };
}

/**
 * « Hôpitaux de Marrakech », « CHU de Casablanca », « liste hôpitaux de Fès » :
 * SEULEMENT les établissements de la ville demandée (ville normalisée exacte,
 * repli sous-chaîne si aucun exact). Jamais la liste entière.
 */
export function hospitalsByCity(q: string, ctx: AiContext, cityOverride?: { villeNorm: string; villeDisplay: string }): AiAnswer {
  const hospitals = ctx.hospitals ?? [];
  const city = cityOverride ?? extractHospitalCityFromQuery(q, hospitals);
  if (!city) return hospitalsStatus("", ctx);
  const { villeNorm, villeDisplay } = city;
  const exact = hospitals.filter((h) => norm(h.ville || "") === villeNorm);
  let rows = exact.map((h) => hospitalRow(h));
  if (!rows.length) {
    const fuzzy = hospitals.filter((h) => norm(h.ville || "").includes(villeNorm) || villeNorm.includes(norm(h.ville || "")));
    rows = fuzzy.map((h) => hospitalRow(h));
  }
  rows.sort(byOccupancyDesc);

  const ag = agregat(rows);
  const { saturated, litsTot, litsDispo, reaTot, reaDispo, avg, avgRea } = ag;
  const mil = rows.filter((h) => h.kind === "mil");
  const civ = rows.filter((h) => h.kind?.startsWith("civ"));

  const lines: string[] = [];
  if (!rows.length) {
    lines.push(`❌ Aucun établissement hospitalier répertorié à **${villeDisplay}** dans le catalogue IRIS à l'instant T.`);
    lines.push("Les hôpitaux sont classés par ville officielle (champ ville normalisé). Vérifie éventuellement une ville voisine.");
  } else {
    lines.push(`HÔPITAUX DE **${villeDisplay}** · ${rows.length} établissement(s) · ${litsTot.toLocaleString("fr-FR")} lits au total · REA totale : ${reaTot} · ${dispoTexte(ag)}`);
    if (mil.length) lines.push(`Militaire (${mil.length}) : occ. moyenne ${pctOuNR(avg(mil))} · REA moyenne ${pctOuNR(avgRea(mil))}`);
    if (civ.length) lines.push(`Civil (${civ.length}) : occ. moyenne ${pctOuNR(avg(civ))} · REA moyenne ${pctOuNR(avgRea(civ))}`);
    if (saturated.length) {
      lines.push(`Établissements sous tension (≥90% occupation lits ou ≥95% REA) : ${saturated.length}`);
      lines.push(...saturated.map((h) => `  ⚠ ${h.nom} · ${occupancyText(h)}`));
    } else if (ag.declares) {
      lines.push("Aucun établissement sous tension dans cette ville.");
    }
    lines.push(`ÉTABLISSEMENTS DE **${villeDisplay.toUpperCase()}** (du PLUS saturé au MOINS saturé, non renseignés en dernier — chaque établissement transmis dans JSON pour réponse détaillée) :`);
    lines.push(...rows.map((h) => `  • ${h.nom} · Type : ${h.kind === "mil" ? "Militaire" : h.kind?.startsWith("civ") ? "Civil" : h.kind || "—"} · ${occupancyText(h)}`));
  }
  return {
    intent: "hospitals_by_city",
    layer1: `hôpitaux de ${villeDisplay} : établissements ciblés, occupation lits/REA, sous-tension locale`,
    text: lines.join("\n"),
    hospitals: rows.slice(0, Math.max(50, rows.length)),
    stats: rows.length ? {
      totalHospitals: rows.length,
      totalLits: litsTot,
      litsDisponibles: ag.declares ? litsDispo : undefined,
      occMoyennePct: avg(rows) ?? undefined,
      totalRea: reaTot,
      reaDisponibles: ag.declares ? reaDispo : undefined,
      etablissementsSousTension: saturated.length,
      etablissementsNonRenseignes: ag.nonDeclares,
    } : undefined,
    suggestions: [`Situation globale hôpitaux ${villeDisplay}`, "État du réseau hospitalier national", "Hôpitaux les plus proches d'un incident"],
    analytics: ctx.analytics ?? null,
  };
}


export function hospitalsNearest(q: string, ctx: AiContext): AiAnswer {
  return withValidIncident(q, ctx, "hospitals_nearest", (target) => {
    const hospitals = ctx.hospitals ?? [];
    const rows = hospitals.map((h) => hospitalRow(h, target.ll)).sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    const place = INCIDENT_PLACE[target.id] ?? target.region;
    const top6 = rows.slice(0, 6);
    return {
      intent: "hospitals_nearest",
      layer1: `hôpitaux les plus proches de ${place} (${target.id}), distance/ETA + occupation`,
      text: [
        `HÔPITAUX LES PLUS PROCHES de ${place} — ${target.id} · ${target.titre}`,
        ...top6.map((h) => `  • ${h.nom} (${h.ville}${h.kind ? ` · ${h.kind}` : ""}) — ${h.distanceKm} km · ETA ${h.etaMin} min · ${occupancyText(h)}`),
      ].join("\n"),
      hospitals: top6,
      incidents: [incidentRow(target)],
      suggestions: suggestionsForIncident(target, ["Situation globale"]),
    };
  });
}
