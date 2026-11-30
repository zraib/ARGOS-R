import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

// ============================================================================
// ARGOS — empreintes de mot de passe (scrypt, module natif de Node)
//
// Le registre des comptes gardait les mots de passe EN CLAIR, en mémoire et
// dans l'instantané `/data/iam.json` (donc dans chaque sauvegarde). Il garde
// désormais une empreinte scrypt salée : `scrypt$<N>$<sel>$<clé>` (base64).
// Aucune dépendance ajoutée — `node:crypto` suffit.
//
// Un mot de passe encore en clair (instantané écrit avant ce lot) reste
// accepté une fois, comparé en temps constant ; l'appelant le remplace alors
// par son empreinte. Le chargement du registre migre tout le reste.
// ============================================================================

const PREFIX = "scrypt";
/** Coût scrypt (N=2^14, r=8, p=1) : ~16 Mo de mémoire, quelques dizaines de ms. */
const N = 16_384;
const R = 8;
const P = 1;
const KEY_LENGTH = 32;
const SALT_BYTES = 16;

/** Empreinte salée d'un mot de passe, au format `scrypt$<N>$<sel>$<clé>`. */
export function hashPassword(plain: string): string {
  const salt = randomBytes(SALT_BYTES);
  const key = scryptSync(plain, salt, KEY_LENGTH, { N, r: R, p: P });
  return `${PREFIX}$${N}$${salt.toString("base64")}$${key.toString("base64")}`;
}

/** Vrai si la valeur stockée est déjà une empreinte (et non un mot de passe en clair hérité). */
export function isPasswordHash(stored: string | null | undefined): boolean {
  return typeof stored === "string" && stored.startsWith(`${PREFIX}$`);
}

/** Comparaison en temps constant de deux chaînes (longueurs différentes : faux). */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Vérifie un mot de passe contre la valeur stockée : une empreinte scrypt, ou
 * un mot de passe en clair hérité (comparé en temps constant). Une empreinte
 * illisible ne vérifie jamais rien.
 */
export function verifyPassword(plain: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  if (!isPasswordHash(stored)) return safeEqual(plain, stored);
  const [, cost, saltB64, keyB64] = stored.split("$");
  const n = Number(cost);
  if (!Number.isInteger(n) || n < 2 || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  if (expected.length === 0) return false;
  const actual = scryptSync(plain, Buffer.from(saltB64, "base64"), expected.length, { N: n, r: R, p: P });
  return timingSafeEqual(actual, expected);
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/**
 * Code provisoire `XXXX-XXXX` tiré par le générateur CRYPTOGRAPHIQUE.
 * `Math.random` n'est pas fait pour un secret : sa suite se prédit.
 */
export function generateTempCode(): string {
  const group = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  return `${group()}-${group()}`;
}
