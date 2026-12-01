import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { DEFAULT_DEV_SECRET } from "@/config/configuration";

// ============================================================================
// ARGOS — codes provisoires scellés au repos
//
// Un code provisoire ouvre un compte jusqu'à sa première connexion. Il était
// gardé EN CLAIR dans le registre, donc dans la base et dans chaque
// sauvegarde : quiconque lisait une sauvegarde pouvait ouvrir tous les comptes
// pas encore activés. Il ne peut pas être une empreinte comme un mot de passe :
// l'administrateur doit pouvoir le relire pour le remettre (« Afficher le
// code », « Copier »). Il est donc CHIFFRÉ (AES-256-GCM) avec une clé dérivée
// du secret de la station (`AUTH_DEV_SECRET`), qui vit dans son `.env` et
// jamais dans la base ni dans ses sauvegardes.
//
// Format : `sealed$v1$<iv>$<tag>$<chiffré>` (base64). Un code encore en clair
// (registre écrit avant ce lot) reste lu tel quel ; le chargement du registre
// le scelle. Si le secret change, les codes scellés ne s'ouvrent plus : le
// compte n'est pas ouvert par erreur, l'administrateur régénère son code.
// ============================================================================

const PREFIX = "sealed$v1$";

let cached: { secret: string; key: Buffer } | null = null;

function key(): Buffer {
  const secret = process.env.AUTH_DEV_SECRET || DEFAULT_DEV_SECRET;
  if (cached?.secret !== secret) {
    cached = { secret, key: Buffer.from(hkdfSync("sha256", secret, "argos", "codes provisoires v1", 32)) };
  }
  return cached.key;
}

/** Vrai si la valeur stockée est déjà scellée. */
export function isSealedCode(stored: string | null | undefined): boolean {
  return typeof stored === "string" && stored.startsWith(PREFIX);
}

/** Scelle un code provisoire pour le stocker. */
export function sealCode(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `${PREFIX}${iv.toString("base64")}$${cipher.getAuthTag().toString("base64")}$${data.toString("base64")}`;
}

/**
 * Le code en clair : ouvert s'il est scellé, tel quel s'il est hérité en clair.
 * `null` s'il est absent ou s'il ne s'ouvre pas (secret changé, valeur abîmée).
 */
export function openCode(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (!isSealedCode(stored)) return stored;
  const [iv, tag, data] = stored.slice(PREFIX.length).split("$");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
