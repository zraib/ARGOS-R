// ========================================================================
// IRIS — conscience situationnelle, côté serveur
//
// Repris du poste (`lib/ai/situational/engine.ts`), qui la calculait dans
// chaque navigateur, avec un appel au modèle par poste. Le serveur la calcule
// UNE fois pour tous :
//   1) le moteur de règles (`computeSituationalAwarenessFallback`) rend
//      toujours une réponse, sans modèle ;
//   2) le modèle, quand il répond, la reformule (`situationPrompt`, puis
//      `parseSituation`, qui borne chaque champ et retombe sur les règles
//      pour tout ce qui manque).
// Fonctions PURES : l'appel est fait par `ForecastsService`.
// ========================================================================
import type { Hospital, Incident, Unit } from "@/modules/domain/domain.service";
import type { DashStats } from "@/modules/domain/domain.analytics";
import type { EquipItem } from "@/modules/domain/catalog.data";
import { clamp01, safeNum } from "@/modules/domain/risk.shared";
import type {
  CriticalFactor,
  GlobalAlertLevel,
  Hotspot,
  NextRisk,
  SaText,
  SaTextKey,
  SituationalAwareness,
  SituationalForecasts,
} from "@/modules/assistant/forecasts/situation.types";

/** Incident en cours : ni clos ni archivé (même règle que les écrans). */
function filterActiveIncidents<T extends { st?: string; archived?: boolean }>(list: T[]): T[] {
  return list.filter((i) => i.st !== "closed" && !i.archived);
}

// ---------- helpers (depuis shared.ts : clamp01 + safeNum) ------------------------
function numOr(v: unknown, d: number): number { return safeNum(v, d); }
function pickLL<T extends string>(v: unknown, list: readonly T[]): T | null {
  return typeof v === "string" && list.includes(v as T) ? (v as T) : null;
}
// ---------- ----------------------------------------------------------------

// ============================================================
// 1) FALLBACK DÉTERMINISTE (100% réel, zéro invention)
//
// Le moteur de règles ne rédige aucun texte : chaque libellé qu'il produit est
// une phrase du dictionnaire désignée par sa clé (`SaPhrase`), avec ses
// variables. L'écran l'écrit dans la langue de l'interface — et la réécrit
// quand l'opérateur change de langue, sans nouveau calcul.
// ============================================================
/** Le niveau se déduit toujours du score : « calme » et 85 sur 100 ne peuvent pas cohabiter. */
function niveauDuScore(score: number): GlobalAlertLevel {
  return score >= 75 ? "alerte_rouge" : score >= 45 ? "vigilance" : score >= 20 ? "surveillance" : "calme";
}

/** Au-delà, une estimation de saturation n'a plus de sens : l'écran écrit « pas avant 48 h ». */
const HORIZON_SATURATION_MIN = 48 * 60;

export function computeSituationalAwarenessFallback(input: {
  incidents: Incident[];
  hospitals: Hospital[];
  units: Unit[];
  dashStats: DashStats | null;
  equipment?: EquipItem[];
  now?: number;
}): SituationalAwareness {
  const { incidents, units, dashStats, equipment = [], now } = input;
  // Seuls les établissements qui ont DÉCLARÉ leur occupation comptent : les
  // autres ont des zéros qui ne disent rien (ni lits libres, ni saturation).
  const hospitals = input.hospitals.filter((h) => h.reportedAt);
  const time = now ?? Date.now();
  const openInc = filterActiveIncidents(incidents);
  const openHigh = openInc.filter((i) => i.sev === "high").length;
  const openMed = openInc.filter((i) => i.sev === "medium").length;
  const sev = dashStats?.severity ?? { high: openHigh, medium: openMed, low: Math.max(0, openInc.length - openHigh - openMed) };

  // scoreGlobal
  const severity = sev.high * 30 + sev.medium * 12 + sev.low * 3;
  const worstOccPct = hospitals.length
    ? Math.max(...hospitals.map((h) => (h.lits > 0 ? h.occ / h.lits : 0)))
    : 0;
  const hospitalSat = Math.round(worstOccPct * 22);
  const readinessAvg = units.length
    ? units.reduce((s, u) => s + (Number.isFinite(u.readiness) ? u.readiness / 100 : 0.5), 0) / units.length
    : 0.5;
  const readinessPen = Math.round((1 - clamp01(readinessAvg)) * 15);
  const scoreGlobal = Math.max(0, Math.min(100, severity + hospitalSat + readinessPen));

  const niveauGlobal = niveauDuScore(scoreGlobal);

  // ---------- PRÉDICTIONS EXCLUSIVES (ZÉRO redondance KPI dashboard) ----------
  // Base occupancy + capacity
  const litsTot = hospitals.reduce((s, h) => s + Math.max(0, h.lits), 0);
  const litsOcc = hospitals.reduce((s, h) => s + Math.max(0, h.occ), 0);
  const litsDispos = Math.max(0, litsTot - litsOcc);
  const litsOccPct = litsTot ? clamp01(litsOcc / litsTot) : 0;

  // Flux estimé (patients par jour) depuis évolution / incidents ouverts et gravité
  const evoBase = dashStats?.evolution ?? [];
  const flux24h = evoBase.length >= 2
    ? Math.max(0, evoBase.slice(-2).reduce((a, b) => a + (b.opened ?? 0), 0) * 3) // ≈ 3 patients / incident ouvert moyen
    : Math.max(5, openInc.length * 4);
  const fluxParMinute = flux24h / (24 * 60);

  // --- #1) TTG (temps avant saturation globale en minutes) ---
  const occParMinute = fluxParMinute * 0.55; // ≈ 55% flux → admissions lits
  const ttgMinutes = occParMinute > 0 && litsDispos > 0
    ? Math.max(1, Math.round(litsDispos / occParMinute))
    : litsOccPct >= 0.95 ? 0 : 9999;
  const ttgStable = ttgMinutes >= 9999 || litsOccPct < 0.5;

  // --- #2) Hôpital qui atteindra le premier 95 % ---
  // Les admissions attendues du réseau se répartissent entre les régions selon
  // leurs incidents actifs, puis entre les hôpitaux d'une région selon leurs
  // lits. Le délai repose donc sur le même flux que « Flux 6 h » et « Temps
  // avant saturation » : les trois chiffres ne peuvent plus se contredire.
  const litsParRegion = new Map<string, number>();
  for (const h of hospitals) litsParRegion.set(h.region ?? "", (litsParRegion.get(h.region ?? "") ?? 0) + Math.max(0, h.lits));
  const incidentsParRegion = new Map<string, number>();
  for (const i of openInc) incidentsParRegion.set(i.region?.trim() ?? "", (incidentsParRegion.get(i.region?.trim() ?? "") ?? 0) + 1);
  const nextSat: SituationalForecasts["nextSat"] | undefined = hospitals
    .filter((h) => h.lits > 0)
    .map((h) => {
      const occ = h.occ / h.lits;
      // Région non renseignée : rien ne relie l'hôpital aux incidents.
      const partRegion = h.region ? (incidentsParRegion.get(h.region) ?? 0) / Math.max(1, openInc.length) : 0;
      const admissionsParMinute = occParMinute * partRegion * (h.lits / Math.max(1, litsParRegion.get(h.region ?? "") ?? 0));
      const alreadySat = occ >= 0.95;
      const minutesUntilSat = alreadySat
        ? 0
        : admissionsParMinute > 0
          ? Math.min(HORIZON_SATURATION_MIN, Math.ceil((0.95 * h.lits - h.occ) / admissionsParMinute))
          : HORIZON_SATURATION_MIN;
      return { id: h.id, nom: h.nom, ville: h.ville, occ, occPctNow: clamp01(occ), minutesUntilSat, alreadySat };
    })
    .sort((a, b) => a.minutesUntilSat - b.minutesUntilSat || b.occ - a.occ)
    .map(({ occ: _occ, ...reste }) => reste)[0];

  // --- #3) Besoin HMC prédictif 6h ---
  const flux6hRaw = Math.round(flux24h / 4); // 25% flux 24h sur 6h
  const admissions6h = Math.round(flux6hRaw * 0.55);
  const manque6h = Math.max(0, admissions6h - litsDispos * 0.35); // utilise 35% des dispos dans 6h
  const litsParHMC = 30; // taille moyenne HMC Maroc
  const besoinNbre = manque6h > 0 ? Math.max(1, Math.ceil(manque6h / litsParHMC)) : 0;
  const besoinHMC: SituationalForecasts["besoinHMC"] = besoinNbre > 0
    ? { nombre: besoinNbre, litsParHMC, litsTotal: besoinNbre * litsParHMC }
    : { nombre: 0, litsParHMC, litsTotal: 0 };

  // --- #4) Redirection possible ---
  const redirCandidates = hospitals.filter((h) => h.lits > 0 && (h.occ / h.lits) <= 0.7 && (h.lits - h.occ) >= 5);
  const redirection: SituationalForecasts["redirection"] = {
    nHopitaux: redirCandidates.length,
    litsRedirigeables: redirCandidates.reduce((s, h) => s + (h.lits - h.occ), 0),
  };

  // --- #5) Flux 6h prédit ---
  const s1 = evoBase.length >= 2 ? evoBase.slice(-2).reduce((a, b) => a + (b.opened ?? 0), 0) : 0;
  const s2 = evoBase.length >= 4 ? evoBase.slice(-4, -2).reduce((a, b) => a + (b.opened ?? 0), 0) : 0;
  const ratio = s2 > 0 ? s1 / s2 : 1;
  const tendanceFlux: SituationalForecasts["flux6h"]["tendance"] =
    ratio >= 1.2 ? "↗ en hausse" : ratio <= 0.8 ? "↘ en baisse" : "↗ stable";
  const flux6h: SituationalForecasts["flux6h"] = {
    total: Math.max(0, flux6hRaw),
    tendance: tendanceFlux,
  };

  // --- #6) Stock critique (basé sur l'inventaire réel catalog.equipment) ---
  type EquipRupture = { id: string; desig: string; cat: string; cond: EquipItem["cond"]; delta: number; ratio: number };
  const rupturesReelles: EquipRupture[] = equipment
    .map((e) => {
      const delta = Number.isFinite(e.threshold) && Number.isFinite(e.stock) ? e.stock - e.threshold : 0;
      const ratio = e.threshold > 0 ? e.stock / e.threshold : (e.stock > 0 ? 1 : 0);
      const estRupture = (Number.isFinite(e.stock) && Number.isFinite(e.threshold) && e.stock < e.threshold) || e.cond === "oos";
      return estRupture ? { id: e.id, desig: e.desig, cat: e.cat, cond: e.cond, delta, ratio } : null;
    })
    .filter(Boolean) as EquipRupture[];
  const nRuptures = rupturesReelles.length;
  const oosCount = rupturesReelles.filter((r) => r.cond === "oos").length;
  const stockNiveauBase: SituationalForecasts["stockCritique"]["niveau"] =
    nRuptures >= 6 || oosCount >= 2 ? "alerte" :
    nRuptures >= 3 || oosCount >= 1 ? "attention" :
    nRuptures >= 1 ? "attention" : "ok";
  const stockBySeverity = rupturesReelles
    .slice()
    .sort((a, b) => {
      const aBad = a.cond === "oos" ? 0 : 1;
      const bBad = b.cond === "oos" ? 0 : 1;
      if (aBad !== bBad) return aBad - bBad;
      if (a.ratio !== b.ratio) return a.ratio - b.ratio;
      return a.delta - b.delta;
    })
    .slice(0, 4);
  // La désignation est une donnée ; l'état qui la suit est une phrase du dictionnaire.
  const stockRuptures: SaText[] = stockBySeverity.map((r) =>
    r.cond === "oos" ? { key: "stock_oos", vars: { nom: r.desig } }
    : r.cond === "repair" ? { key: "stock_repair", vars: { nom: r.desig } }
    : r.desig,
  );
  const stockCtxFlag = (nextSat?.alreadySat || (nextSat?.minutesUntilSat ?? 9999) < 30 || openHigh >= 2);
  const stockNiveau: SituationalForecasts["stockCritique"]["niveau"] =
    stockNiveauBase === "alerte" ? "alerte" :
    stockCtxFlag && (stockNiveauBase === "attention" || stockNiveauBase === "ok" && nRuptures >= 1) ? "attention" :
    stockNiveauBase;
  const stockCritique: SituationalForecasts["stockCritique"] = {
    niveau: stockNiveau,
    ruptures: stockRuptures,
    meta: rupturesReelles.length
      ? { nRuptures, nHorsService: oosCount, nSousSeuil: Math.max(0, nRuptures - oosCount) }
      : undefined,
  };

  const predictions: SituationalForecasts = {
    computedAt: time,
    ttgMinutes: ttgStable ? 9999 : Math.min(ttgMinutes, 60 * 72),
    ttgStable,
    nextSat,
    besoinHMC,
    redirection,
    flux6h,
    stockCritique,
  };
  // ---------- FIN PRÉDICTIONS EXCLUSIVES ----------

  // Points chauds (régions × concentration)
  const byRegion = new Map<string, Incident[]>();
  for (const i of openInc) {
    // Un incident sans région range sous la clé vide : l'écran écrit « non précisée ».
    const r = i.region?.trim() ?? "";
    if (!byRegion.has(r)) byRegion.set(r, []);
    byRegion.get(r)!.push(i);
  }
  // Poids d'une région : ses incidents, pondérés par leur gravité. `poids` est
  // sa PART du total national (toutes régions) : l'ensemble fait 100 %.
  const pese = (list: Incident[]) => list.reduce((s, i) => s + (i.sev === "high" ? 1 : i.sev === "medium" ? 0.4 : 0.1), 0);
  const poidsTotal = pese(openInc);
  const pointsChauds: Hotspot[] = [...byRegion.entries()]
    .map(([region, list]) => {
      const top1 = list.find((i) => i.sev === "high") ?? list.find((i) => i.sev === "medium") ?? list[0];
      return {
        id: `hs-${encodeURIComponent(region)}-${time}`,
        label: region,
        region,
        typeInc: top1.type,
        sev: top1.sev,
        ll: top1.ll,
        poids: poidsTotal > 0 ? pese(list) / poidsTotal : 0,
        nIncidents: list.length,
      };
    })
    .sort((a, b) => b.poids - a.poids)
    .slice(0, 5);
  /** Intensité de la région la plus exposée, de 0 à 1 : quatre incidents critiques la saturent. */
  const intensiteMax = pointsChauds[0] ? clamp01((pointsChauds[0].poids * poidsTotal) / 4) : 0;

  // Facteurs critiques
  const facteursCritiques: CriticalFactor[] = [];
  if (worstOccPct >= 0.8) {
    const worstH = hospitals.reduce<Hospital | null>((acc, h) => {
      const occ = h.lits > 0 ? h.occ / h.lits : 0;
      const a = acc && acc.lits > 0 ? acc.occ / acc.lits : 0;
      return occ > a ? h : acc;
    }, null);
    facteursCritiques.push({
      id: `fc-hs-sat-${time}`,
      label: !worstH
        ? { key: "fac_hospital_load_high" }
        : worstH.ville?.trim()
          ? { key: "fac_hospital_load", vars: { nom: worstH.nom, ville: worstH.ville.trim() } }
          : { key: "fac_hospital_load_no_city", vars: { nom: worstH.nom } },
      type: "saturation",
      impact: "haut",
      value: Math.round(worstOccPct * 100),
      unit: "pct",
      linkedHospitalIds: worstH ? [worstH.id] : undefined,
    });
  } else if (worstOccPct >= 0.65) {
    facteursCritiques.push({
      id: `fc-hs-ten-${time}`,
      label: { key: "fac_hospital_tension" },
      type: "saturation",
      impact: "moyen",
      value: Math.round(worstOccPct * 100),
      unit: "pct",
    });
  }
  if (openHigh >= 2) {
    facteursCritiques.push({
      id: `fc-inc-h-${time}`,
      label: { key: "fac_critical_many" },
      type: "evenement",
      impact: "haut",
      value: openHigh,
    });
  } else if (openHigh === 1) {
    facteursCritiques.push({
      id: `fc-inc-h-${time}`,
      label: { key: "fac_critical_one" },
      type: "evenement",
      impact: "moyen",
    });
  }
  if (readinessAvg < 0.5 && units.length > 0) {
    facteursCritiques.push({
      id: `fc-read-${time}`,
      label: { key: "fac_readiness_low" },
      type: "capacite",
      impact: readinessAvg < 0.3 ? "haut" : "moyen",
      value: Math.round(readinessAvg * 100),
      unit: "pct",
    });
  }
  // Deux comptes plutôt qu'un pourcentage : « +550 % » pour 13 incidents après
  // 2 affole sans rien apprendre.
  if (evoBase.length >= 4 && (s1 > s2 * 1.2 || s1 < s2 * 0.85)) {
    const hausse = s1 > s2;
    facteursCritiques.push({
      id: `fc-evo-${time}`,
      label: { key: hausse ? "fac_worsening" : "fac_improving", vars: { n: s2 } },
      type: "evenement",
      impact: hausse ? "haut" : "faible",
      value: s1,
    });
  }
  if (facteursCritiques.length === 0) {
    facteursCritiques.push({ id: `fc-neutre-${time}`, label: { key: "fac_none" }, type: "evenement", impact: "faible" });
  }

  // Risques imminents : un par horizon, le plus probable.
  const risques: NextRisk[] = [];
  // Saturation : à l'horizon que donne le délai estimé, jamais « dans 2 h » pour
  // un hôpital qui n'y arrivera pas avant deux jours.
  const horizonSat = !nextSat ? null : nextSat.minutesUntilSat <= 120 ? "2h" : nextSat.minutesUntilSat <= 360 ? "6h" : nextSat.minutesUntilSat <= 1440 ? "24h" : null;
  if (nextSat && horizonSat) {
    risques.push({
      horizon: horizonSat,
      type: { key: "risk_hospital_sat" },
      niveau: nextSat.alreadySat ? "critique" : "eleve",
      probabilitePct: Math.round(45 + nextSat.occPctNow * 40),
      zone: nextSat.ville || { key: "zone_hospital_network" },
    });
  }
  const earth = openInc.find((i) => i.type === "earthquake" && i.sev === "high");
  if (earth) {
    risques.push({
      horizon: "6h",
      type: { key: "risk_aftershocks" },
      niveau: openHigh >= 2 ? "critique" : "eleve",
      probabilitePct: 68,
      zone: earth.region || { key: "zone_epicentre" },
    });
  }
  if (pointsChauds[0] && intensiteMax >= 0.55) {
    risques.push({
      horizon: "24h",
      type: { key: "risk_hot_zone" },
      niveau: pointsChauds[0].sev === "high" ? "eleve" : "modere",
      probabilitePct: Math.round(50 + intensiteMax * 35),
      zone: pointsChauds[0].region || { key: "zone_unknown" },
    });
  }
  const risquesProchaines: NextRisk[] = (["2h", "6h", "24h"] as const).map(
    (horizon) =>
      risques.filter((r) => r.horizon === horizon).sort((a, b) => b.probabilitePct - a.probabilitePct)[0] ?? {
        horizon, type: { key: "risk_stable" }, niveau: "faible", probabilitePct: 20, zone: { key: "zone_national" },
      },
  );

  // Synthèse courte : la phrase du niveau. Le niveau lui-même est écrit
  // au-dessus par l'écran, la phrase ne le répète pas. En alerte rouge elle ne
  // cite que ce qui est connu : pas de taux d'occupation sans établissement
  // déclaré, pas de zone prioritaire sans région saisie.
  const pireOccupationPct = Math.round(worstOccPct * 100);
  const zonePrioritaire = pointsChauds[0]?.region || null;
  const synthese: SaText =
    niveauGlobal === "alerte_rouge"
      ? hospitals.length && zonePrioritaire
        ? { key: "syn_red", vars: { n: openHigh, p: pireOccupationPct, lieu: zonePrioritaire } }
        : zonePrioritaire
          ? { key: "syn_red_no_hospital", vars: { n: openHigh, lieu: zonePrioritaire } }
          : hospitals.length
            ? { key: "syn_red_no_zone", vars: { n: openHigh, p: pireOccupationPct } }
            : { key: "syn_red_bare", vars: { n: openHigh } }
      : niveauGlobal === "vigilance"
        ? { key: "syn_vigilance", vars: { total: openInc.length, n: openHigh } }
        : niveauGlobal === "surveillance"
          ? { key: "syn_surveillance", vars: { total: openInc.length } }
          : { key: "syn_calm", vars: { total: openInc.length } };

  return {
    niveauGlobal,
    scoreGlobal,
    synthese,
    totalIncidents: openInc.length,
    pointsChauds,
    facteursCritiques: facteursCritiques.slice(0, 6),
    predictions,
    risquesProchaines,
    generatedAt: time,
    fromAI: false,
    ...({ _debugLitsTot: litsTot, _debugLitsOcc: litsOcc } as const),
  };
}

// ============================================================
// 2) INFERENCE LLM + sanitize (fallback garanti si LLM échoue)
// ============================================================


function buildCtx(inp: { incidents: Incident[]; hospitals: Hospital[]; units: Unit[]; dashStats: DashStats | null; now?: number }) {
  const incs = inp.incidents.slice(0, 20).map((i) => ({
    id: i.id, titre: i.titre.slice(0, 70), type: i.type, sev: i.sev, st: i.st, region: i.region,
    adresse: i.adresse?.slice(0, 50) ?? null, ll: i.ll, time: i.createdAt ?? i.time,
    casualties: i.casualties ?? null, subN: i.subIncidents?.length ?? 0,
  }));
  const hos = inp.hospitals.filter((h) => h.reportedAt).slice(0, 16).map((h) => ({
    id: h.id, nom: h.nom, ville: h.ville, kind: h.kind, lits: h.lits, occ: h.occ,
    satPct: h.lits ? Math.round((100 * h.occ) / h.lits) : 0, rea: h.rea ?? 0, reaOcc: h.reaOcc ?? 0, staff: h.staff ?? 0, ll: h.ll,
  }));
  const uns = inp.units.slice(0, 12).map((u) => ({
    id: u.id, nom: u.nom, ville: u.ville, dispo: u.dispo, readiness: u.readiness, staff: u.eff ?? 0,
  }));
  const ds = inp.dashStats
    ? { severity: inp.dashStats.severity, status: inp.dashStats.status, casualties: inp.dashStats.casualties ?? null,
        evolution: inp.dashStats.evolution?.slice(-12) ?? null, units: inp.dashStats.units ?? null }
    : null;
  return JSON.stringify({ incidents: incs, hospitals: hos, units: uns, dashStats: ds, now: new Date(inp.now ?? Date.now()).toISOString() });
}

function extractJson(text: string): unknown | null {
  const t = text.trim(); if (!t) return null;
  if (t.startsWith("{")) { try { return JSON.parse(t); } catch { /* next */ } }
  const m = t.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
  if (m?.[1]) { try { return JSON.parse(m[1].trim()); } catch { /* last */ } }
  const o = t.indexOf("{"); const c = t.lastIndexOf("}");
  if (o >= 0 && c > o) { try { return JSON.parse(t.slice(o, c + 1)); } catch { /* noop */ } }
  return null;
}

/**
 * Libellé du modèle. Il rend parfois un identifiant (« surcharge_hospitaliere »)
 * au lieu d'une phrase : on prend la phrase du dictionnaire qui dit la même
 * chose, sinon les mots de l'identifiant.
 */
function libelle(brut: unknown, max: number, hopital: SaTextKey): SaText | null {
  const t = typeof brut === "string" ? brut.trim().slice(0, max) : "";
  if (!t) return null;
  if (/\s/.test(t) || !t.includes("_")) return t;
  if (/h[oô]s?pital|hospit/i.test(t)) return { key: hopital };
  if (/r[eé]plique/i.test(t)) return { key: "risk_aftershocks" };
  const mots = t.replace(/_+/g, " ").trim().toLowerCase();
  return mots.charAt(0).toUpperCase() + mots.slice(1);
}

/**
 * Partage des rôles : les CHIFFRES (points chauds, anticipations) viennent du
 * moteur de règles, qui les compte sur les données. Le modèle apporte le score,
 * la synthèse, les facteurs et les risques. Il répétait une région, donnait des
 * parts qui dépassaient 100 % et demandait 50 hôpitaux de campagne pour 100
 * lits : ces champs ne lui sont plus demandés, ni lus s'il les envoie.
 */
function sanitizeSA(raw: unknown, fallback: SituationalAwareness): SituationalAwareness {
  if (!raw || typeof raw !== "object") return fallback;
  const r = raw as Record<string, unknown>;
  const scoreGlobal = Math.max(0, Math.min(100, Math.round(numOr(r.scoreGlobal, fallback.scoreGlobal))));
  // Une synthèse rédigée par le modèle est un texte libre, borné ; sinon la phrase du moteur de règles.
  const synthese: SaText = (typeof r.synthese === "string" ? r.synthese.slice(0, 200) : "") || fallback.synthese;

  const facteursCritiques: CriticalFactor[] = Array.isArray(r.facteursCritiques)
    ? (r.facteursCritiques as unknown[]).flatMap((f, idx): CriticalFactor[] => {
        const o = f && typeof f === "object" ? (f as Record<string, unknown>) : null;
        const label = libelle(o?.label, 120, "fac_hospital_tension");
        if (!o || !label) return [];
        const value = typeof o.value === "number" ? o.value : typeof o.value === "string" ? o.value.replace(/_+/g, " ").slice(0, 24) : undefined;
        return [{
          id: `fc-${idx}-${Date.now()}`,
          label,
          type: pickLL(o.type, ["capacite", "saturation", "blocage", "evenement", "materiel"] as const) ?? "evenement",
          impact: pickLL(o.impact, ["haut", "moyen", "faible"] as const) ?? "moyen",
          value,
        }];
      })
    : [];

  const HORIZONS = ["2h", "6h", "24h"] as const;
  const risques: NextRisk[] = Array.isArray(r.risquesProchaines)
    ? (r.risquesProchaines as unknown[]).flatMap((nr, i): NextRisk[] => {
        const o = nr && typeof nr === "object" ? (nr as Record<string, unknown>) : null;
        if (!o) return [];
        return [{
          horizon: pickLL(o.horizon, HORIZONS) ?? HORIZONS[i % 3],
          type: libelle(o.type, 80, "risk_hospital_sat") ?? { key: "risk_generic" },
          niveau: pickLL(o.niveau, ["faible", "modere", "eleve", "critique"] as const) ?? "modere",
          probabilitePct: Math.max(0, Math.min(100, Math.round(numOr(o.probabilitePct, 40)))),
          zone: (typeof o.zone === "string" && o.zone.trim().slice(0, 80)) || { key: "zone_national" },
        }];
      })
    : [];

  return {
    ...fallback,
    niveauGlobal: niveauDuScore(scoreGlobal),
    scoreGlobal,
    synthese,
    facteursCritiques: facteursCritiques.length ? facteursCritiques.slice(0, 6) : fallback.facteursCritiques,
    // Un risque par horizon ; un horizon que le modèle oublie garde celui du moteur de règles.
    risquesProchaines: HORIZONS.flatMap((h) => risques.find((x) => x.horizon === h) ?? fallback.risquesProchaines.find((x) => x.horizon === h) ?? []),
    generatedAt: Date.now(),
    fromAI: true,
  };
}

/** Message envoyé au modèle : le contexte réel, puis la consigne. */
export function situationPrompt(input: { incidents: Incident[]; hospitals: Hospital[]; units: Unit[]; dashStats: DashStats | null; now?: number }): string {
  return `## CONTEXTE RÉEL IRIS (100% réel)\n${buildCtx(input)}\n\n## CONSIGNE\nRetourne UNIQUEMENT l'objet JSON SituationalAwareness valide.`;
}

/**
 * Lit la réponse du modèle et la borne champ par champ ; tout ce qui manque
 * ou sort du schéma reprend la valeur du moteur de règles. `null` si la
 * réponse n'est pas un objet JSON : l'appelant garde alors les règles seules.
 */
export function parseSituation(text: string, fallback: SituationalAwareness, model: string): SituationalAwareness | null {
  const raw = extractJson(text);
  if (!raw || typeof raw !== "object") return null;
  // Un objet sans aucun des champs attendus (« {} ») n'est pas une analyse :
  // l'écran afficherait le moteur de règles sous le nom du modèle.
  if (!Object.keys(raw).some((k) => k in fallback)) return null;
  return { ...sanitizeSA(raw, fallback), modelName: model };
}
