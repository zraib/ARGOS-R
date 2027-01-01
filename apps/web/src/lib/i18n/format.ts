import type { Lang } from "@/lib/types";

// Remplit un gabarit de dictionnaire : « {n} lits · {p} % » + { n: 12, p: 40 }.
// Les clés absentes restent telles quelles, pour être VUES plutôt que masquées.
export function tpl(s: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(String(v)), s);
}

/** « Libellé : valeur » avec la ponctuation de la langue du dictionnaire reçu. */
export function labelValue(t: { label_value: string }, label: string, value: string | number): string {
  return tpl(t.label_value, { l: label, v: value });
}

// ── Nombres, pourcentages, dates : une seule convention par langue ──────────
// Le magasin tient ce module au courant de la langue de l'interface
// (lib/store.ts) : le code hors React — libellés de carte, dérivations —
// formate comme les écrans sans recevoir la langue en argument.

const LOCALES: Record<Lang, string> = { fr: "fr-FR", en: "en-GB", ar: "ar-MA" };

let langueInterface: Lang = "fr";

/** Appelé par le magasin à chaque changement de langue. */
export function setFormatLang(lang: Lang): void {
  langueInterface = lang;
}

/** Locale BCP 47 d'une langue de l'interface (chiffres latins en arabe, comme au Maroc). */
export function localeOf(lang: Lang = langueInterface): string {
  return LOCALES[lang];
}

type Instant = Date | number | string;

function instant(v: Instant): Date | null {
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** « 6 972 » en français, « 6,972 » en anglais, « 6.972 » en arabe. */
export function formatNumber(v: number, opts?: Intl.NumberFormatOptions, lang?: Lang): string {
  return v.toLocaleString(localeOf(lang), opts);
}

/** Pourcentage à partir de points (85 → « 85 % » en français, « 85% » en anglais). */
export function formatPercent(points: number, decimales = 0, lang?: Lang): string {
  return (points / 100).toLocaleString(localeOf(lang), {
    style: "percent",
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
}

/** « 2 déc. 2026 ». Une date illisible rend « — », jamais « Invalid Date ». */
export function formatDate(v: Instant, lang?: Lang): string {
  return instant(v)?.toLocaleDateString(localeOf(lang), { dateStyle: "medium" }) ?? "—";
}

/** « 2 décembre 2026 », pour un en-tête ou un document. */
export function formatDateLong(v: Instant, lang?: Lang): string {
  return instant(v)?.toLocaleDateString(localeOf(lang), { day: "numeric", month: "long", year: "numeric" }) ?? "—";
}

/** « 14:05 », sur vingt-quatre heures dans les trois langues. */
export function formatTime(v: Instant, lang?: Lang): string {
  return instant(v)?.toLocaleTimeString(localeOf(lang), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) ?? "—";
}

/** « 2 déc. 2026, 14:05 ». */
export function formatDateTime(v: Instant, lang?: Lang): string {
  return (
    instant(v)?.toLocaleString(localeOf(lang), { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" }) ?? "—"
  );
}

/** « 2 déc., 14:05 » : jour et heure sans l'année, pour un fil daté du jour. */
export function formatDayTime(v: Instant, lang?: Lang): string {
  return (
    instant(v)?.toLocaleString(localeOf(lang), {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }) ?? "—"
  );
}

/** « 13 déc. » : le jour sans l'année. */
export function formatDayShort(v: Instant, lang?: Lang): string {
  return instant(v)?.toLocaleDateString(localeOf(lang), { day: "numeric", month: "short" }) ?? "—";
}

/** « sam. 2 » : un jour de la semaine qui vient. */
export function formatWeekday(v: Instant, lang?: Lang): string {
  return instant(v)?.toLocaleDateString(localeOf(lang), { weekday: "short", day: "numeric" }) ?? "—";
}

/** « samedi 2 janvier » : le même jour, dans une phrase. */
export function formatWeekdayLong(v: Instant, lang?: Lang): string {
  return instant(v)?.toLocaleDateString(localeOf(lang), { weekday: "long", day: "numeric", month: "long" }) ?? "—";
}

/** « janv. » : un mois sous une colonne. */
export function formatMonth(v: Instant, lang?: Lang): string {
  return instant(v)?.toLocaleDateString(localeOf(lang), { month: "short" }) ?? "—";
}

/** « janvier 2027 » : le même mois, dans une phrase. */
export function formatMonthLong(v: Instant, lang?: Lang): string {
  return instant(v)?.toLocaleDateString(localeOf(lang), { month: "long", year: "numeric" }) ?? "—";
}

/** Le même jour que `now`, à l'heure du poste. */
export function isToday(v: Instant, now: Instant = new Date()): boolean {
  const d = instant(v);
  return d !== null && d.toDateString() === instant(now)?.toDateString();
}

/** « 14:05 » aujourd'hui, « 13 déc., 14:05 » un autre jour, avec l'année si ce n'est pas la même. */
export function formatWhen(v: Instant, lang?: Lang, now: Instant = new Date()): string {
  const d = instant(v);
  if (!d) return "—";
  if (isToday(d, now)) return formatTime(d, lang);
  return d.getFullYear() === instant(now)?.getFullYear() ? formatDayTime(d, lang) : formatDateTime(d, lang);
}
