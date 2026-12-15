// ============================================================================
// IRIS — formulaires ICS : types du contrat et lectures pures de l'écran
//
// Les formulaires viennent de `/ics` (ADR 0022) ; ce fichier ne fait que les
// compter, les filtrer et dire quels gestes un formulaire permet, sans état.
// Les règles qui comptent sont celles du serveur : l'écran ne propose que ce
// que le serveur acceptera.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

type Schemas = components["schemas"];
/** Les formulaires tels que `/ics` les sert. */
export type IcsBoardView = Schemas["IcsBoardView"];
export type IcsForm = Schemas["IcsFormView"];
export type IcsEvent = Schemas["IcsEvent"];
export type IcsKind = Schemas["IcsKind"];
export type IcsStatus = Schemas["IcsStatus"];

/** Les natures, dans l'ordre des numéros ICS. */
export const ICS_KINDS: readonly IcsKind[] = ["201", "202", "203", "204", "205", "206", "209", "214"];

/** Les rubriques de chaque nature, dans l'ordre du formulaire papier. Même table que le serveur (`ICS_SECTIONS`). */
export const ICS_SECTIONS = {
  "201": ["situation", "objectives", "actions", "organization", "resources"],
  "202": ["objectives", "emphasis", "weather", "safety"],
  "203": ["command", "general", "branches"],
  "204": ["division", "resources", "work", "instructions", "communications"],
  "205": ["channels", "instructions"],
  "206": ["aid", "transport", "hospitals", "procedures"],
  "209": ["summary", "casualties", "threats", "resources", "outlook"],
  "214": ["unit", "activities"],
} as const satisfies Record<IcsKind, readonly string[]>;

/** Une rubrique d'une nature donnée. */
export type IcsSection<K extends IcsKind = IcsKind> = (typeof ICS_SECTIONS)[K][number];

/** L'ordre dans lequel l'écran présente les états : ce qui attend une approbation d'abord. */
export const STATUS_ORDER: readonly IcsStatus[] = ["review", "draft", "approved"];

/**
 * Passages permis, dans l'ordre où l'écran propose les boutons : le geste
 * attendu d'abord. Même table que le serveur (`ICS_TRANSITIONS`).
 */
export const NEXT_STATUSES: Readonly<Record<IcsStatus, readonly IcsStatus[]>> = {
  draft: ["review"],
  review: ["approved", "draft"],
  approved: ["review"],
};

/** Bornes du serveur (`ICS_LIMITS`). */
export const ICS_LIMITS = { period: 80, section: 4000 } as const;

/** Les chiffres d'en-tête. */
export interface IcsSummary {
  total: number;
  approved: number;
  review: number;
  draft: number;
}

export function summarise(list: readonly IcsForm[]): IcsSummary {
  const n = (s: IcsStatus) => list.filter((f) => f.status === s).length;
  return { total: list.length, approved: n("approved"), review: n("review"), draft: n("draft") };
}

/** Texte sans accents ni casse, pour la recherche. */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export interface IcsFilter {
  status: "all" | IcsStatus;
  kind: "all" | IcsKind;
  incident: "all" | string;
  query: string;
}

export const NO_FILTER: IcsFilter = { status: "all", kind: "all", incident: "all", query: "" };

/** Un filtre est-il posé ? */
export function filtering(f: IcsFilter): boolean {
  return f.status !== "all" || f.kind !== "all" || f.incident !== "all" || f.query.trim() !== "";
}

/**
 * Les formulaires retenus par le filtre. La recherche porte sur l'identifiant,
 * l'incident, la période, le rédacteur, l'intitulé de la nature (`title`) et
 * le texte des rubriques.
 */
export function filterForms(list: readonly IcsForm[], f: IcsFilter, title: (kind: IcsKind) => string): IcsForm[] {
  const q = plain(f.query.trim());
  return list.filter(
    (x) =>
      (f.status === "all" || x.status === f.status) &&
      (f.kind === "all" || x.kind === f.kind) &&
      (f.incident === "all" || x.incidentId === f.incident) &&
      (!q ||
        plain(`${x.id} ICS ${x.kind} ${title(x.kind)} ${x.incidentId} ${x.period} ${x.byName} ${Object.values(x.sections).join(" ")}`).includes(q)),
  );
}

/** Les incidents qui ont des formulaires, dans l'ordre de leur identifiant. */
export function incidentsOf(list: readonly IcsForm[]): string[] {
  return [...new Set(list.map((f) => f.incidentId))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** La période et les rubriques se modifient en brouillon et en révision ; un formulaire approuvé est figé. */
export function contentEditable(form: Pick<IcsForm, "status">): boolean {
  return form.status !== "approved";
}

/** Rubriques remplies sur le total : « 3/5 ». */
export function filled(form: Pick<IcsForm, "kind" | "sections">): { done: number; total: number } {
  const keys = ICS_SECTIONS[form.kind];
  return { done: keys.filter((k) => (form.sections[k] ?? "").trim() !== "").length, total: keys.length };
}

/** Ce qu'on saisit pour un formulaire, tel que l'écran le tient. */
export interface IcsDraft {
  period: string;
  sections: Record<string, string>;
}

export function draftOf(form: Pick<IcsForm, "kind" | "period" | "sections">): IcsDraft {
  return { period: form.period, sections: Object.fromEntries(ICS_SECTIONS[form.kind].map((k) => [k, form.sections[k] ?? ""])) };
}

/** Le texte tel que le serveur le garde : une ligne nettoyée, ou un texte aux retours à la ligne conservés. */
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const text = (s: string) =>
  s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** Tout tient dans les bornes du serveur. */
export function draftReady(d: IcsDraft): boolean {
  return squash(d.period).length <= ICS_LIMITS.period && Object.values(d.sections).every((v) => text(v).length <= ICS_LIMITS.section);
}

/**
 * Ce qui a changé par rapport au formulaire, prêt à envoyer (rien que les
 * rubriques modifiées) ; `null` si rien ne change une fois le texte nettoyé.
 */
export function changesOf(d: IcsDraft, form: Pick<IcsForm, "kind" | "period" | "sections">): { period?: string; sections?: Record<string, string> } | null {
  const out: { period?: string; sections?: Record<string, string> } = {};
  if (squash(d.period) !== form.period) out.period = squash(d.period);
  const sections: Record<string, string> = {};
  for (const k of ICS_SECTIONS[form.kind]) {
    const v = text(d.sections[k] ?? "");
    if (v !== (form.sections[k] ?? "")) sections[k] = v;
  }
  if (Object.keys(sections).length > 0) out.sections = sections;
  return out.period === undefined && out.sections === undefined ? null : out;
}

/** Le formulaire créé par un geste : celui que le tableau d'après a en plus. */
export function createdId(before: readonly IcsForm[], after: readonly IcsForm[]): string | null {
  const known = new Set(before.map((f) => f.id));
  const fresh = after.filter((f) => !known.has(f.id));
  if (fresh.length === 0) return null;
  const num = (id: string) => Number(/^FI-(\d+)$/.exec(id)?.[1] ?? 0);
  return fresh.reduce((a, b) => (num(b.id) > num(a.id) ? b : a)).id;
}

/** Une ligne de l'historique, telle que l'écran la dit. */
export interface IcsHistoryRow {
  event: IcsEvent;
  /** Ce que la ligne raconte : un approuvé repassé en révision est « rouvert », pas « soumis ». */
  what: "created" | "edited" | "reopened" | IcsStatus;
}

/** L'historique, le plus récent d'abord. */
export function historyRows(history: readonly IcsEvent[]): IcsHistoryRow[] {
  const rows: IcsHistoryRow[] = [];
  let previous: IcsStatus | null = null;
  for (const event of history) {
    if (event.kind === "created") {
      rows.push({ event, what: "created" });
      previous = event.status ?? "draft";
    } else if (event.kind === "edited") {
      rows.push({ event, what: "edited" });
    } else if (event.status) {
      rows.push({ event, what: event.status === "review" && previous === "approved" ? "reopened" : event.status });
      previous = event.status;
    }
  }
  return rows.reverse();
}
