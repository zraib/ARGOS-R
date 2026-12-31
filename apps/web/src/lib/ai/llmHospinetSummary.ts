// ============================================================================
// ARGOS — Synthèse IA du réseau Hospinet
//
// Périmètre strict : les chiffres viennent d'UNE couche déterministe TS
// (`aggregateHospitalsFacts`), le LLM ne fait QUE reformuler ces chiffres en
// texte naturel (paragraphe de 4 à 6 phrases). Aucune estimation, aucun
// diagnostic, aucune recommandation.
//
// Le modèle est joint par l'API (`/api/assistant/hospinet-summary`), qui pose
// elle-même la consigne. S'il ne répond pas → `generateSummaryFallback` rend un texte 100 %
// déterministe bâti à partir des mêmes faits, dans la langue de l'écran : ses
// phrases viennent du dictionnaire, ses nombres des formateurs reçus.
// ============================================================================

import type { FieldHospital, Hospital } from "@/lib/types";
import type { SanteDict } from "@/lib/i18n/areas/sante.fr";
import { tpl } from "@/lib/i18n/format";
import { hospKind, kindDef } from "@/lib/hospitals";
import { networkServices, type WardsByHospital } from "@/lib/wards";
import { AI_ENABLED } from "@/lib/ai/config";
import { runAssistantTask } from "@/lib/ai/client";

// ---------------------------------------------------------------------------
// COUCHE 1 — Agrégats déterministes (source unique de vérité)
// ---------------------------------------------------------------------------

export interface HospinetServiceRow {
  name: string;
  total: number;
  occ: number;
  free: number;
  pct: number;
}

export interface HospinetNetwork {
  reseau: "militaire" | "civil";
  hospitals: number;
  lits: number;
  occ: number;
  free: number;
  pct: number;
  rea: number;
  reaOcc: number;
  reaFree: number;
  reaPct: number;
  amb: number;
  heli: number;
  staff: number;
}

export interface HospinetKindBucket {
  kind: Hospital["kind"];
  /** Libellé français de référence (invite du modèle local) ; l'écran traduit par `kindLabel`. */
  label: string;
  color: string;
  count: number;
  lits: number;
  free: number;
  pct: number;
}

export interface HospinetFacts {
  generatedAt: number;
  totalHospitals: number;
  /**
   * Établissements qui ont DÉCLARÉ leur occupation (`reportedAt`). Lits,
   * occupation, réanimation, flotte, effectif, services et seuils ne sont
   * comptés que sur eux : les autres n'ont que des zéros sans signification.
   */
  reportedHospitals: number;
  totalFieldHospitals: number;
  lits: number;
  occ: number;
  free: number;
  pct: number;
  rea: number;
  reaOcc: number;
  reaFree: number;
  reaPct: number;
  amb: number;
  heli: number;
  staff: number;
  /** Hôpitaux dont occupation ≥ 92 % (hors hôpitaux de campagne). */
  saturated: number;
  /** Hôpitaux dont occupation 75–91 %. */
  tense: number;
  /** Hôpitaux dont occupation < 75 %. */
  relaxed: number;
  services: HospinetServiceRow[];
  networks: [HospinetNetwork, HospinetNetwork];
  kinds: HospinetKindBucket[];
  fieldHosps: { count: number; cap: number; occ: number; free: number; pct: number };
}

/** Agrège TOUS les faits exposés au LLM et aux graphiques. Purement TS.
 *  Les lits par service viennent des services déclarés des établissements
 *  (`/hospitals/:id/wards`) ; sans service déclaré, la liste est vide.
 */
export function aggregateHospitalsFacts(allHospitals: Hospital[], fieldHosps: FieldHospital[], wardsByHosp: WardsByHospital = {}): HospinetFacts {
  const totalHospitals = allHospitals.length;
  const hospitals = allHospitals.filter((h) => h.reportedAt);
  const totalFieldHospitals = fieldHosps.length;
  let lits = 0, occ = 0, rea = 0, reaOcc = 0, amb = 0, heli = 0, staff = 0;
  let saturated = 0, tense = 0, relaxed = 0;

  const nets: Record<"militaire" | "civil", HospinetNetwork> = {
    militaire: { reseau: "militaire", hospitals: 0, lits: 0, occ: 0, free: 0, pct: 0, rea: 0, reaOcc: 0, reaFree: 0, reaPct: 0, amb: 0, heli: 0, staff: 0 },
    civil:     { reseau: "civil",     hospitals: 0, lits: 0, occ: 0, free: 0, pct: 0, rea: 0, reaOcc: 0, reaFree: 0, reaPct: 0, amb: 0, heli: 0, staff: 0 },
  };

  const kindsMap = new Map<string, HospinetKindBucket>();

  for (const h of hospitals) {
    lits += h.lits; occ += h.occ; rea += h.rea; reaOcc += h.reaOcc; amb += h.amb; heli += h.heli; staff += h.staff;
    const ratio = h.lits > 0 ? h.occ / h.lits : 0;
    const pct = Math.round(ratio * 100);
    if (pct >= 92) saturated++; else if (pct >= 75) tense++; else relaxed++;

    const kd = kindDef(hospKind(h));
    const net = nets[kd.reseau];
    net.hospitals++; net.lits += h.lits; net.occ += h.occ;
    net.rea += h.rea; net.reaOcc += h.reaOcc; net.amb += h.amb; net.heli += h.heli; net.staff += h.staff;

    const k = kd.kind;
    if (!kindsMap.has(k)) {
      kindsMap.set(k, { kind: h.kind ?? k, label: kd.label, color: kd.color, count: 0, lits: 0, free: 0, pct: 0 });
    }
    const b = kindsMap.get(k)!;
    b.count++; b.lits += h.lits; b.free += Math.max(0, h.lits - h.occ);
  }
  for (const b of kindsMap.values()) {
    b.pct = b.lits > 0 ? Math.round(((b.lits - b.free) / b.lits) * 100) : 0;
  }
  const kinds = Array.from(kindsMap.values()).sort((a, b) => b.lits - a.lits);

  for (const n of Object.values(nets)) {
    n.free = Math.max(0, n.lits - n.occ);
    n.pct = n.lits > 0 ? Math.round((n.occ / n.lits) * 100) : 0;
    n.reaFree = Math.max(0, n.rea - n.reaOcc);
    n.reaPct = n.rea > 0 ? Math.round((n.reaOcc / n.rea) * 100) : 0;
  }

  const globalRatio = lits > 0 ? occ / lits : 0;
  const pct = Math.round(globalRatio * 100);
  const free = Math.max(0, lits - occ);
  const reaFree = Math.max(0, rea - reaOcc);
  const reaPct = rea > 0 ? Math.round((reaOcc / rea) * 100) : 0;

  const services: HospinetServiceRow[] = networkServices(hospitals, wardsByHosp).map(({ name, total, occ, free, pct }) => ({ name, total, occ, free, pct }));

  let fhCap = 0, fhOcc = 0;
  for (const f of fieldHosps) { fhCap += f.cap; fhOcc += f.occ; }
  const fieldHospitalsAgg = {
    count: totalFieldHospitals,
    cap: fhCap,
    occ: fhOcc,
    free: Math.max(0, fhCap - fhOcc),
    pct: fhCap > 0 ? Math.round((fhOcc / fhCap) * 100) : 0,
  };

  return {
    generatedAt: Date.now(),
    totalHospitals, reportedHospitals: hospitals.length, totalFieldHospitals,
    lits, occ, free, pct,
    rea, reaOcc, reaFree, reaPct,
    amb, heli, staff,
    saturated, tense, relaxed,
    services,
    networks: [nets.militaire, nets.civil],
    kinds,
    fieldHosps: fieldHospitalsAgg,
  };
}

// ---------------------------------------------------------------------------
// Synthèse calculée, 100 % déterministe (modèle local indisponible)
// ---------------------------------------------------------------------------

/**
 * Ce qu'il faut pour écrire la synthèse calculée dans la langue de l'écran :
 * les gabarits du dictionnaire, le nom des trois paliers d'occupation et les
 * formateurs de nombres. Tout est reçu en argument : ce module ne lit ni le
 * magasin ni la langue courante, et se teste sans eux.
 */
export interface SummaryWording {
  /** Gabarits de phrases (`areas/sante.*`, clé `ia_sum`). */
  t: SanteDict["ia_sum"];
  /** Nom des paliers, le même que sur les pastilles d'occupation. */
  etat: Record<"ok" | "tight" | "critical", string>;
  /** Nombre entier avec les séparateurs de la langue. */
  n: (v: number) => string;
  /** Pourcentage à partir de points : 85 → « 85 % ». */
  pct: (points: number) => string;
  /** Nom d'un service dans la langue de l'écran. */
  service: (nom: string) => string;
}

/** Palier d'occupation : saturé à 92 %, tendu dès 75 % — les seuils des écrans. */
function occupancyLevel(pct: number): "ok" | "tight" | "critical" {
  if (pct >= 92) return "critical";
  if (pct >= 75) return "tight";
  return "ok";
}

export function generateSummaryFallback(f: HospinetFacts, w: SummaryWording): string {
  const { t, n, pct } = w;
  const network = tpl(t.network, { h: n(f.totalHospitals), c: n(f.totalFieldHospitals) });
  if (f.reportedHospitals === 0) return `${network} ${t.none}`;

  const parts: string[] = [];
  if (f.reportedHospitals < f.totalHospitals) {
    parts.push(tpl(t.partial, { n: n(f.reportedHospitals), total: n(f.totalHospitals) }));
  }
  parts.push(network);
  parts.push(tpl(t.beds, { lits: n(f.lits), free: n(f.free), p: pct(100 - f.pct), reaFree: n(f.reaFree), rea: n(f.rea) }));
  parts.push(tpl(t.state, { etat: w.etat[occupancyLevel(f.pct)], p: pct(f.pct) }));
  parts.push(tpl(t.levels, { s: n(f.saturated), t: n(f.tense), r: n(f.relaxed) }));
  const [mil, civ] = f.networks;
  parts.push(tpl(t.net_mil, { h: n(mil.hospitals), lits: n(mil.lits), p: pct(100 - mil.pct) }));
  parts.push(tpl(t.net_civ, { h: n(civ.hospitals), lits: n(civ.lits), p: pct(100 - civ.pct) }));
  if (f.fieldHosps.count > 0) {
    parts.push(
      tpl(t.field, { n: n(f.fieldHosps.count), free: n(f.fieldHosps.free), cap: n(f.fieldHosps.cap), p: pct(100 - f.fieldHosps.pct) }),
    );
  }
  const busy = f.services.filter((sv) => sv.pct >= 80).map((sv) => tpl(t.busy_item, { nom: w.service(sv.name), p: pct(sv.pct) }));
  if (busy.length) parts.push(tpl(t.busy, { liste: busy.join(t.sep) }));
  parts.push(tpl(t.fleet, { amb: n(f.amb), heli: n(f.heli), staff: n(f.staff) }));
  return parts.join(" ");
}

// ---------------------------------------------------------------------------
// Prompt LLM (reformulation SEULEMENT — aucune donnée hors facts)
// ---------------------------------------------------------------------------

// La consigne du modèle (reformuler les chiffres, sans rien ajouter) est
// tenue par le serveur : `HOSPINET_SUMMARY_PROMPT` dans le module assistant de l'API.

function factsToUserPrompt(f: HospinetFacts): string {
  const svcs = f.services.length
    ? f.services.map((s) => `- ${s.name} : ${s.total} lits, ${s.occ} occupés, ${s.free} libres (${s.pct} %)`).join("\n")
    : "  aucun service déclaré";
  const nets = f.networks.map((n) =>
    `- ${n.reseau === "militaire" ? "Militaire" : "Civil"} : ${n.hospitals} hôp., ${n.lits} lits, ${n.occ} occ., ${n.free} libres (${n.pct} %), REA ${n.reaFree}/${n.rea} (${n.reaPct} %), amb ${n.amb}, heli ${n.heli}, staff ${n.staff}`
  ).join("\n");
  const kinds = f.kinds.map((k) =>
    `- ${k.label} : ${k.count} établissements, ${k.lits} lits, ${k.free} libres (${k.pct} %)`
  ).join("\n");
  return [
    "<FACTS>",
    `date_facts_epoch_ms : ${f.generatedAt}`,
    `total_hopitaux_permanents : ${f.totalHospitals}`,
    `hopitaux_ayant_declare_leur_occupation : ${f.reportedHospitals} (lits, occupation, REA, flotte et effectif ne portent QUE sur eux ; les autres sont non renseignés)`,
    `total_hopitaux_campagne : ${f.totalFieldHospitals}`,
    `lits_total : ${f.lits}`,
    `lits_occupes : ${f.occ}`,
    `lits_libres : ${f.free}`,
    `occupation_pct : ${f.pct}`,
    `rea_total : ${f.rea}`,
    `rea_occupes : ${f.reaOcc}`,
    `rea_libres : ${f.reaFree}`,
    `rea_pct : ${f.reaPct}`,
    `ambulances : ${f.amb}`,
    `helicopteres : ${f.heli}`,
    `personnels_medicaux : ${f.staff}`,
    "seuils_deterministes :",
    `  satures_pct_ge_92 : ${f.saturated} hopitaux`,
    `  tendus_pct_75_91 : ${f.tense} hopitaux`,
    `  confort_pct_lt_75 : ${f.relaxed} hopitaux`,
    "services_par_service :",
    svcs,
    "reseau :",
    nets,
    "categorie_etablissement :",
    kinds,
    "hopitaux_campagne :",
    `  count : ${f.fieldHosps.count}`,
    `  capacite : ${f.fieldHosps.cap}`,
    `  occupe : ${f.fieldHosps.occ}`,
    `  libre : ${f.fieldHosps.free}`,
    `  occupation_pct : ${f.fieldHosps.pct}`,
    "</FACTS>",
    "",
    "Rédige 4 à 6 phrases courtes (40–80 mots chacune) en respectant [I1]..[I5] (AUCUNE donnée hors <FACTS>, AUCUNE préconisation, AUCUNE prédiction). Sortie " + "```text … ```" + " uniquement.",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Extraction + post-traitement anti-dérive
// ---------------------------------------------------------------------------

const FORBIDDEN_LEXICON: RegExp[] = [
  /il faut|recommande|pr[eé]voir|planifier|alerter|coordonner|d[eé]ployer|d[eé]ploiement|renfort|soutien|intervention|op[ée]ration (?:en cours|d[eé]clench[eé]e)/i,
  /victime|bless[eé]|d[ée]c[eè]s|[ée]vacuation|triage|orsec|s[ée]isme|incendie|inondation|attentat|accident|catastrophe|sinistre/i,
  /risque|menace|pr[eé]diction|pr[eé]vision|(?:va|devrais?|pourrais?|prochainement|dans [0-9]+h|demain|hier|avant-hier|depuis|depuis lundi|hausse|baisse|évolut(?:ion|if))/i,
];

/** Vérifie que `text` ne contient pas d'éléments interdits (actions, données
 *  hors contexte, événements non fournis). Renvoie `true` si c'est clean. */
export function sanitizeHospinetSummary(text: string, f: HospinetFacts): boolean {
  if (!text) return false;
  const norm = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (const re of FORBIDDEN_LEXICON) if (re.test(norm)) return false;

  // Détection sommaire : le texte doit citer AU MOINS 2 chiffres tirés de facts
  // (occup %, lits libres, saturated, etc.) — évite un rendu vide de sens.
  const mustHit = new Set<number>([
    f.pct, f.free, f.reaFree, f.saturated, f.tense, f.totalHospitals, f.reaPct, f.lits,
  ]);
  const numericTokens = text.match(/\b\d{1,6}\b/g) ?? [];
  let hits = 0;
  for (const t of numericTokens) {
    if (mustHit.has(parseInt(t, 10))) hits++;
  }
  return hits >= 2;
}

export function extractTextBlock(raw: string): string {
  const fence = raw.match(/```text\s*\n([\s\S]*?)\n```/i);
  if (fence && fence[1] && fence[1].trim()) return fence[1].trim();
  const loose = raw.match(/```([\s\S]*?)```/);
  if (loose && loose[1] && loose[1].trim() && !/^\s*json\b/i.test(loose[1])) return loose[1].trim();
  return raw.trim().replace(/^```+|```+$/g, "").trim();
}

// ---------------------------------------------------------------------------
// API publique
// ---------------------------------------------------------------------------

export interface HospinetSummaryResult {
  text: string;
  /** true si le texte provient du fallback (LLM down ou refus de conformité). */
  fallback: boolean;
  /** Erreur éventuelle (debug). Vide quand ok. */
  error?: string;
  /** La demande a été annulée par l'écran (faits remplacés, page quittée) : rien à afficher. */
  aborted?: boolean;
}

/**
 * Ce qui change la synthèse : les faits, sans l'heure de leur calcul. Deux
 * jeux de faits de même clé donnent la même synthèse ; l'écran ne redemande
 * le modèle que quand la clé change.
 */
export function summaryKey(f: HospinetFacts): string {
  const { generatedAt: _at, ...rest } = f;
  return JSON.stringify(rest);
}

/**
 * Attentes avant de réessayer quand le serveur répond « deux demandes déjà en
 * cours pour ce compte » (429) : une question au Copilot ou un autre onglet
 * occupe la place, elle se libère vite. Au-delà, le calcul direct reste.
 */
export const BUSY_RETRY_MS: readonly number[] = [1_500, 4_000];

/** Attend `ms`, ou moins si `signal` s'interrompt. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });
}

/** Options d'une demande de synthèse. */
export interface SummaryOptions {
  /** Interrompt la demande en cours (le serveur libère aussitôt la place du compte). */
  signal?: AbortSignal;
  /** Attentes entre deux essais quand le compte est occupé (tests : `[]` ou `[0]`). */
  busyRetryMs?: readonly number[];
}

/**
 * Génère le paragraphe de synthèse à partir de faits déjà agrégés.
 * D'abord par le modèle si l'API répond ; sinon `generateSummaryFallback`,
 * écrit avec la formulation reçue (`wording`).
 * Toujours au moins une chaîne non vide (garantie).
 */
export async function summarizeHospinetFacts(facts: HospinetFacts, wording: SummaryWording, opts: SummaryOptions = {}): Promise<HospinetSummaryResult> {
  const fallbackText = generateSummaryFallback(facts, wording);

  if (!AI_ENABLED) {
    return { text: fallbackText, fallback: true, error: "IA désactivée (feature flag)" };
  }

  const retries = opts.busyRetryMs ?? BUSY_RETRY_MS;
  const prompt = factsToUserPrompt(facts);
  try {
    for (let attempt = 0; ; attempt++) {
      const res = await runAssistantTask("hospinet-summary", prompt, opts.signal);
      if (opts.signal?.aborted) return { text: fallbackText, fallback: true, error: "annulé", aborted: true };
      if (res.busy && attempt < retries.length) {
        await pause(retries[attempt], opts.signal);
        if (opts.signal?.aborted) return { text: fallbackText, fallback: true, error: "annulé", aborted: true };
        continue;
      }
      if (!res.ok || !res.text) {
        return { text: fallbackText, fallback: true, error: res.error ?? "LLM sans réponse" };
      }
      const extracted = extractTextBlock(res.text);
      if (!sanitizeHospinetSummary(extracted, facts)) {
        return { text: fallbackText, fallback: true, error: "Sanction anti-dérive : lexique interdit ou peu de chiffres conformes" };
      }
      return { text: extracted, fallback: false };
    }
  } catch (e) {
    return {
      text: fallbackText,
      fallback: true,
      error: e instanceof Error ? e.message : "runtime",
    };
  }
}

/**
 * Génère le paragraphe de synthèse du réseau Hospinet (agrège puis rédige).
 */
export async function generateHospinetSummary(
  hospitals: Hospital[],
  fieldHosps: FieldHospital[],
  wardsByHosp: WardsByHospital,
  wording: SummaryWording,
  opts: SummaryOptions = {},
): Promise<HospinetSummaryResult> {
  return summarizeHospinetFacts(aggregateHospitalsFacts(hospitals, fieldHosps, wardsByHosp), wording, opts);
}
