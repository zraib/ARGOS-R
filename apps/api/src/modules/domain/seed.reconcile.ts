// ============================================================================
// ARGOS — ce qu'on fait des lignes SEMÉES par le code quand l'état est relu
//
// Une collection relue (instantané ou base) mêle deux sortes de lignes : celles
// que le code a semées (référentiel, démonstration) et celles d'un opérateur.
// Une ligne semée porte `seeded` tant que personne ne l'a modifiée ; le premier
// changement retire le marqueur, et la ligne devient celle de l'opérateur.
//
// Trois gestes, purs et testés séparément :
//   - `adoptSeeded`  : un instantané antérieur au marqueur ne le porte nulle
//                      part. Une ligne encore IDENTIQUE à une graine connue est
//                      cette graine — on lui rend son marqueur ;
//   - `refreshSeeds` : montée de version (ou démonstration coupée) — chaque
//                      graine intacte reprend la graine courante de même clé ;
//                      sur une montée, les graines nouvelles s'ajoutent, sauf
//                      celles que la station avait déjà reçues (et qu'un
//                      opérateur a donc retirées) ;
//   - `pruneSeeds`   : retire les graines intactes que le code ne sème plus
//                      (démonstration coupée, ou ligne disparue du jeu), sauf
//                      celles qu'on dit encore en service.
// Ce qu'un opérateur a créé ou modifié n'est jamais touché.
// ============================================================================

/** Une ligne qui peut porter le marqueur de graine. */
export interface Seedable {
  seeded?: boolean;
}

/** Ce que le code sème pour une collection, et comment reconnaître ses lignes. */
export interface SeedSpec<T extends Seedable> {
  /** Clé d'une ligne : son identifiant (hôpitaux de campagne : établissement et nom). */
  key: (row: T) => string;
  /** Les graines du code à cette version, selon `SEED_DEMO_DATA` — vides sans démonstration. */
  seeds: readonly T[];
  /**
   * Les graines telles que le code a pu les écrire, démonstration comprise :
   * une ligne sans marqueur qui leur est identique est encore cette graine.
   */
  known?: readonly T[];
  /** Champs ignorés pour reconnaître une graine (horodatages posés au semis, références corrigées depuis). */
  ignore?: readonly string[];
}

/** Forme canonique d'une valeur : clés triées, `undefined` omis. */
function canonical(value: unknown, ignore: ReadonlySet<string>, depth = 0): unknown {
  if (Array.isArray(value)) return value.map((v) => canonical(v, ignore, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v === undefined || (depth === 0 && ignore.has(k))) continue;
      out[k] = canonical(v, ignore, depth + 1);
    }
    return out;
  }
  return value;
}

/** Deux lignes disent-elles la même chose, hors marqueur et champs ignorés ? */
export function sameContent(a: unknown, b: unknown, ignore: readonly string[] = []): boolean {
  const skip = new Set([...ignore, "seeded"]);
  return JSON.stringify(canonical(a, skip)) === JSON.stringify(canonical(b, skip));
}

/**
 * Rend son marqueur à chaque ligne sans marqueur encore identique à une graine
 * connue de même clé. Rend le nombre de lignes reconnues.
 */
export function adoptSeeded<T extends Seedable>(rows: T[], spec: SeedSpec<T>): number {
  const known = new Map((spec.known ?? spec.seeds).map((s) => [spec.key(s), s]));
  let n = 0;
  for (const row of rows) {
    if (row.seeded) continue;
    const seed = known.get(spec.key(row));
    if (seed && sameContent(row, seed, spec.ignore)) {
      row.seeded = true;
      n++;
    }
  }
  return n;
}

/**
 * Chaque graine intacte reprend la graine courante de même clé ; une graine
 * intacte que le code ne sème plus reste en place (voir `pruneSeeds`).
 *
 * `addNew` (montée de version) : les graines courantes absentes s'ajoutent —
 * sauf celles dont la clé figure dans `priorKeys`, les graines que la station
 * avait déjà reçues : si elles manquent, c'est qu'un opérateur les a retirées.
 * `priorKeys` absent (instantané qui ne le dit pas) : toutes s'ajoutent.
 */
export function refreshSeeds<T extends Seedable>(
  rows: readonly T[],
  spec: SeedSpec<T>,
  opts: { addNew: boolean; priorKeys?: readonly string[] },
): T[] {
  const current = new Map(spec.seeds.map((s) => [spec.key(s), s]));
  const out = rows.map((r) => {
    const seed = r.seeded ? current.get(spec.key(r)) : undefined;
    return seed ? structuredClone(seed) : r;
  });
  if (opts.addNew) {
    const present = new Set(out.map(spec.key));
    const prior = opts.priorKeys ? new Set(opts.priorKeys) : undefined;
    for (const s of spec.seeds) {
      const k = spec.key(s);
      if (!present.has(k) && !prior?.has(k)) out.push(structuredClone(s));
    }
  }
  return out;
}

/**
 * Retire les graines intactes que le code ne sème plus. `inUse` garde celles
 * auxquelles une autre donnée se rattache encore (victime, poste, dossier…).
 */
export function pruneSeeds<T extends Seedable>(
  rows: readonly T[],
  spec: SeedSpec<T>,
  inUse: (row: T) => boolean = () => false,
): { rows: T[]; removed: T[] } {
  const current = new Set(spec.seeds.map(spec.key));
  const kept: T[] = [];
  const removed: T[] = [];
  for (const r of rows) {
    if (r.seeded && !current.has(spec.key(r)) && !inUse(r)) removed.push(r);
    else kept.push(r);
  }
  return { rows: kept, removed };
}

/** Le premier changement d'un opérateur fait de la ligne la sienne. */
export function touched(row: Seedable | undefined): void {
  if (row) delete row.seeded;
}
