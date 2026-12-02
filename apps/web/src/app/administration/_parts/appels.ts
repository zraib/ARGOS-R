// Appels au serveur depuis l'administration : une seule façon de savoir
// comment ils ont fini, une seule phrase pour dire qu'une écriture a échoué.
// Un écran n'applique un réglage qu'une fois son écriture confirmée.
import { tpl } from "@/lib/i18n/format";
import type { AdminDict } from "@/lib/i18n/areas/admin.fr";

/**
 * Ce que rend un appel du client d'API. Sur un refus (4xx, 5xx) il ne lève
 * rien : il le rapporte dans `error`. Seule une panne de liaison lève.
 */
interface Reponse<T> {
  data?: T;
  error?: unknown;
  response?: { status: number };
}

/**
 * Issue d'un appel. `code` est le code HTTP du refus, ou 0 quand le serveur
 * n'a pas répondu.
 */
export type Issue<T> = { ok: true; data: T | undefined } | { ok: false; code: number };

/** Lance un appel et rend son issue ; ne lève jamais. */
export async function issueDe<T>(appel: () => Promise<Reponse<T>>): Promise<Issue<T>> {
  try {
    const res = await appel();
    const code = res.response?.status;
    if (res.error !== undefined || (code !== undefined && code >= 400)) return { ok: false, code: code ?? 0 };
    return { ok: true, data: res.data };
  } catch {
    return { ok: false, code: 0 };
  }
}

/** La phrase d'une écriture échouée : ce qui s'est passé, puis ce qu'il reste à faire. */
export function messageEchec(a: Pick<AdminDict, "save_refused" | "save_unreachable">, code: number): string {
  return code > 0 ? tpl(a.save_refused, { code }) : a.save_unreachable;
}
