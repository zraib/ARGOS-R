// ============================================================================
// IRIS — rapprocher deux noms écrits différemment (ADR 0051)
//
// Un proche dit « Mohammed Aït Brahim » au téléphone ; l'abri a noté « AIT
// BRAHIM Mohamed », l'hôpital « Md. Ait-Brahim ». Un nom marocain transcrit en
// lettres latines n'a pas une orthographe : la recherche compare donc ce qui
// s'entend, et dit à quel point deux noms se ressemblent. Elle propose ; c'est
// l'opérateur, avec la famille au téléphone, qui reconnaît.
//
// Domaine pur : ni NestJS, ni HTTP.
// ============================================================================

/** Du plus sûr au moins sûr : même nom et prénom, noms voisins, même famille seulement. */
export const CLOSENESS = ["exact", "near", "family"] as const;
export type Closeness = (typeof CLOSENESS)[number];

/** Particules qui s'écrivent collées ou séparées : elles se rattachent au mot qui suit. */
const JOINED = new Set(["ait", "nait", "ben", "bou", "abou", "abd", "ouled", "oulad", "sidi", "moulay"]);
/** L'article s'ajoute ou s'oublie : il ne compte pas. */
const ARTICLES = new Set(["el", "al", "l"]);
const TITLES = new Set(["m", "mme", "mlle", "mr", "si", "lalla", "hajj", "haj", "hajja"]);
/** Abréviations courantes à l'état civil et sur les listes. */
const SHORT: Record<string, string> = { md: "mohamed", mohd: "mohamed", med: "mohamed", abdl: "abdel" };

/** Ce qui s'entend d'un mot : lettres muettes, doubles et transcriptions voisines ramenées à une seule. */
export function soundOf(word: string): string {
  return word
    .replace(/ph/g, "f")
    .replace(/sch|ch|sh/g, "x")
    .replace(/kh/g, "h")
    .replace(/gh/g, "g")
    .replace(/ou|oo|w/g, "u")
    .replace(/[qk]|c(?![eiy])/g, "k")
    .replace(/c/g, "s")
    .replace(/dj/g, "j")
    .replace(/[yî]/g, "i")
    .replace(/z/g, "s")
    .replace(/(.)\1+/g, "$1")
    .replace(/(?<=..)[he]$/, "");
}

/** Les mots d'un nom, prêts à comparer. L'ordre ne compte pas : « nom prénom » ou « prénom nom ». */
export function nameWords(text: string | undefined): string[] {
  const raw = (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .split(/[^a-z]+/)
    .filter((w) => w && !TITLES.has(w))
    .map((w) => SHORT[w] ?? w);
  const out: string[] = [];
  let prefix = "";
  for (const w of raw) {
    if (ARTICLES.has(w)) continue;
    if (JOINED.has(w)) {
      prefix += w;
      continue;
    }
    out.push(soundOf(prefix + w));
    prefix = "";
  }
  if (prefix) out.push(soundOf(prefix));
  return [...new Set(out)];
}

/** Nombre de lettres à changer pour passer d'un mot à l'autre, plafonné. */
function distance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length];
}

/** 0 : le même mot ; 1 : un mot voisin ; `null` : un autre mot. */
function alike(a: string, b: string): 0 | 1 | null {
  const max = Math.min(a.length, b.length) >= 8 ? 2 : Math.min(a.length, b.length) >= 4 ? 1 : 0;
  const d = distance(a, b, max);
  return d === 0 ? 0 : d <= max ? 1 : null;
}

/** Chaque mot cherché se retrouve-t-il ? Le moins bon des rapprochements l'emporte. */
function covered(sought: readonly string[], known: readonly string[]): 0 | 1 | null {
  if (sought.length === 0) return null;
  let worst: 0 | 1 = 0;
  for (const s of sought) {
    const marks = known.map((k) => alike(s, k)).filter((m): m is 0 | 1 => m !== null);
    if (marks.length === 0) return null;
    if (Math.min(...marks) === 1) worst = 1;
  }
  return worst;
}

export interface NamePair {
  lastName?: string;
  firstName?: string;
}

/**
 * À quel point `known` peut être la personne cherchée. Sans prénom d'un côté
 * ou de l'autre, un même nom de famille ne vaut que « même famille ».
 */
export function closeness(sought: NamePair, known: string): Closeness | null {
  const words = nameWords(known);
  const last = covered(nameWords(sought.lastName), words);
  if (last === null) return null;
  const first = covered(nameWords(sought.firstName), words);
  if (first === null) return "family";
  return last === 0 && first === 0 ? "exact" : "near";
}
