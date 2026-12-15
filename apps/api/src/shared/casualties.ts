// ============================================================================
// Bilan humain : UNE règle de lecture, pour toute la plateforme
//
// Un bilan compte trois natures communes (décès, blessés, disparus) et deux
// propres au type d'incident : infectés (épidémie), contaminés (chimique,
// industriel, NRBC). Les bilans anciens, et le jeu de démonstration, rangent
// ces deux dernières dans `injured` : sur une épidémie, « 43 blessés » sans
// compteur d'infectés veut dire 43 INFECTÉS.
//
// Chaque écran appliquait sa propre version de cette lecture. La situation
// nationale comptait la même personne comme blessée ET infectée (un foyer de 45
// victimes en affichait 88), et le simulateur lisait zéro victime sur une
// épidémie déclarée avec son compteur d'infectés. Tout passe désormais par
// `tollOf` : une personne n'y est comptée qu'une fois.
//
// Copie fidèle côté poste : `apps/web/src/lib/casualties.ts`, avec les mêmes
// cas de test.
// ============================================================================

/** Les compteurs tels qu'ils sont saisis sur un incident. */
export interface DeclaredCasualties {
  dead?: number | null;
  injured?: number | null;
  missing?: number | null;
  infected?: number | null;
  contaminated?: number | null;
}

export type CasualtyKind = "trauma" | "epidemic" | "hazmat";

export function isEpidemicType(type: string | null | undefined): boolean {
  if (!type) return false;
  const t = String(type).toLowerCase();
  return (
    t === "epidemic" ||
    t.includes("epidemi") ||
    t.includes("epidem") ||
    t === "pandemic" ||
    t === "outbreak" ||
    t.includes("maladie") ||
    t.includes("chamber") === false && (t.includes("cholera") || t === "foyer")
  );
}

export function isHazmatType(type: string | null | undefined): boolean {
  if (!type) return false;
  const t = String(type).toLowerCase();
  if (["nrbc", "nrbcc", "nrb", "cbrn", "cbrnc", "chemical", "industrial", "chimique", "radiologique", "nucleaire", "biologique_risk", "toxic", "toxique"].includes(t)) return true;
  if (t.includes("nrbc") || t.includes("cbrn")) return true;
  if (t.includes("chim") && !t.includes("chirurg")) return true;
  if (t.includes("industriel") || t.includes("industrial")) return true;
  if (t.includes("radiol") || t.includes("nucle") || t.includes("toxique") || t.includes("toxic")) return true;
  if (t.includes("gaz") && (t.includes("tox") || t.includes("indust") || t.includes("cbrn") || t.includes("nrbc"))) return true;
  return false;
}

export function casualtyKind(type: string | null | undefined): CasualtyKind {
  if (isEpidemicType(type)) return "epidemic";
  if (isHazmatType(type)) return "hazmat";
  return "trauma";
}

/** Bilan lu : cinq natures disjointes et leur somme. */
export interface Toll {
  dead: number;
  injured: number;
  infected: number;
  contaminated: number;
  missing: number;
  total: number;
}

const EMPTY: Toll = { dead: 0, injured: 0, infected: 0, contaminated: 0, missing: 0, total: 0 };

/**
 * Lit le bilan d'un incident. Un compteur dédié, même à zéro, est pris tel
 * quel et les blessés restent des blessés ; sans lui, les « blessés » d'une
 * épidémie sont des infectés, ceux d'un incident chimique des contaminés.
 */
export function tollOf(type: string | null | undefined, c: DeclaredCasualties | null | undefined): Toll {
  if (!c) return { ...EMPTY };
  const n = (v: number | null | undefined) => Math.max(0, v ?? 0);
  const kind = casualtyKind(type);
  const alias = (kind === "epidemic" && c.infected == null) || (kind === "hazmat" && c.contaminated == null);
  const dead = n(c.dead);
  const missing = n(c.missing);
  const injured = alias ? 0 : n(c.injured);
  const infected = kind === "epidemic" && alias ? n(c.injured) : n(c.infected);
  const contaminated = kind === "hazmat" && alias ? n(c.injured) : n(c.contaminated);
  return { dead, injured, infected, contaminated, missing, total: dead + injured + infected + contaminated + missing };
}

export function addTolls(a: Toll, b: Toll): Toll {
  return {
    dead: a.dead + b.dead,
    injured: a.injured + b.injured,
    infected: a.infected + b.infected,
    contaminated: a.contaminated + b.contaminated,
    missing: a.missing + b.missing,
    total: a.total + b.total,
  };
}

/** Bilan consolidé d'une liste d'incidents (les archivés sont à écarter avant). */
export function sumTolls(incidents: { type: string; casualties?: DeclaredCasualties | null }[]): Toll {
  return incidents.reduce((s, i) => addTolls(s, tollOf(i.type, i.casualties)), { ...EMPTY });
}

/**
 * Le bilan en toutes lettres : « 2 décès, 43 infectés, 0 disparu ». Les décès et
 * les disparus sont toujours dits ; entre les deux, seules les natures
 * présentes (à défaut, « 0 blessé »).
 */
export function tollText(t: Toll, sep = ", "): string {
  const mot = (n: number, un: string) => `${n} ${un}${n > 1 ? "s" : ""}`;
  const milieu = [
    t.injured > 0 ? mot(t.injured, "blessé") : "",
    t.infected > 0 ? mot(t.infected, "infecté") : "",
    t.contaminated > 0 ? mot(t.contaminated, "contaminé") : "",
  ].filter(Boolean);
  return [`${t.dead} décès`, ...(milieu.length ? milieu : ["0 blessé"]), mot(t.missing, "disparu")].join(sep);
}
