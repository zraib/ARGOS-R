// ========================================================================
// Conscience situationnelle — écriture des textes du moteur
//
// Le moteur de règles rend des phrases désignées par leur clé (`SaPhrase`) ;
// le modèle rend du texte libre. Ces fonctions PURES en font la chaîne à
// afficher, à partir des gabarits d'une langue et de ses formats de nombres :
// elles ne lisent ni le magasin ni la langue courante, l'écran les leur passe.
// ========================================================================
import { tpl } from "@/lib/i18n/format";
import type { CriticalFactor, SaText, SaTextKey } from "./types";

/** Gabarits des phrases du moteur dans une langue (`anticipation.pred.sa`). */
export type SaLabels = Record<SaTextKey, string>;

/** Mise en forme des nombres dans la langue de l'écran (`useFormat()` la fournit). */
export interface SaFormat {
  n: (v: number, opts?: Intl.NumberFormatOptions) => string;
  /** Pourcentage à partir de points : 85 → « 85 % ». */
  pct: (points: number) => string;
}

/**
 * Texte à afficher : le texte libre tel quel, ou la phrase du dictionnaire
 * remplie de ses variables — les comptes au format de la langue, `p` en
 * pourcentage, les noms tels que saisis.
 */
export function saText(text: SaText, labels: SaLabels, fmt: SaFormat): string {
  if (typeof text === "string") return text;
  const gabarit = labels[text.key];
  if (!gabarit) return "";
  const { n, total, p, ...noms } = text.vars ?? {};
  const vars: Record<string, string> = {};
  if (n !== undefined) vars.n = fmt.n(n);
  if (total !== undefined) vars.total = fmt.n(total);
  if (p !== undefined) vars.p = fmt.pct(p);
  for (const [k, v] of Object.entries(noms)) if (v !== undefined) vars[k] = v;
  return tpl(gabarit, vars);
}

/**
 * Chiffre d'un facteur critique : un pourcentage, une variation signée
 * (« +35 % ») ou un compte, au format de la langue ; un texte du modèle reste
 * tel quel. `null` quand le facteur n'a pas de chiffre.
 */
export function saFactorValue(f: Pick<CriticalFactor, "value" | "unit">, fmt: SaFormat): string | null {
  if (f.value === undefined || f.value === null) return null;
  if (typeof f.value !== "number" || !Number.isFinite(f.value)) return String(f.value);
  if (f.unit === "pct") return fmt.pct(f.value);
  if (f.unit === "delta_pct") {
    return fmt.n(f.value / 100, { style: "percent", signDisplay: "always", maximumFractionDigits: 0 });
  }
  return fmt.n(f.value);
}
