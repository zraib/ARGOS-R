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

/**
 * Le dossier d'une opération, comme un PC le tient : le plan que les unités
 * exécutent, puis ce qui suit l'opération et se remet à d'autres.
 */
export const ICS_GROUPS = {
  plan: ["202", "203", "204", "205", "206"],
  record: ["201", "209", "214"],
} as const satisfies Record<string, readonly IcsKind[]>;

/** Bornes du serveur (`ICS_LIMITS`). */
export const ICS_LIMITS = { period: 80, section: 4000, note: 400 } as const;

/** De qui parle un 204 ou un 214 : la première ligne de sa première rubrique. Les autres natures parlent de toute l'opération. */
export function subjectOf(form: Pick<IcsForm, "kind" | "sections">): string {
  if (form.kind !== "204" && form.kind !== "214") return "";
  return (form.sections[ICS_SECTIONS[form.kind][0]] ?? "").split("\n")[0].trim();
}

/** Le formulaire dit quelque chose : le nom de la zone ou du poste, seul, ne suffit pas (`written` du serveur). */
export const hasContent = (kind: IcsKind, sections: Readonly<Record<string, string>>): boolean =>
  ICS_SECTIONS[kind].slice(kind === "204" || kind === "214" ? 1 : 0).some((k) => sections[k]?.trim());

/** Les formulaires d'une nature, le plus récent d'abord. */
export const ofKind = (forms: readonly IcsForm[], kind: IcsKind): IcsForm[] => forms.filter((f) => f.kind === kind).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Ce qui fait foi : le dernier approuvé de chaque nature, et de chaque zone ou poste quand la nature en parle. */
export function inForce(forms: readonly IcsForm[], kinds: readonly IcsKind[] = ICS_KINDS): IcsForm[] {
  return kinds.flatMap((kind) => {
    const seen = new Set<string>();
    return ofKind(forms, kind).filter((f) => f.status === "approved" && !seen.has(subjectOf(f)) && seen.add(subjectOf(f)));
  });
}

/** Le dernier changement d'état, quand c'est un renvoi motivé. */
export function returnedBy(form: Pick<IcsForm, "status" | "history">): IcsEvent | undefined {
  const last = form.status === "draft" ? [...form.history].reverse().find((e) => e.status) : undefined;
  return last?.note ? last : undefined;
}

/** Qui a soumis le formulaire en révision (`submitterOf` du serveur). */
export function submittedBy(form: Pick<IcsForm, "status" | "history">): IcsEvent | undefined {
  return form.status === "review" ? [...form.history].reverse().find((e) => e.status === "review") : undefined;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Ce qui attend CE compte : ce qu'il peut approuver, et ce qu'on lui a renvoyé. */
export function waitingFor(forms: readonly IcsForm[], me: string): { approve: IcsForm[]; back: IcsForm[] } {
  return {
    approve: forms.filter((f) => f.next.includes("approved")),
    back: forms.filter((f) => {
      if (!returnedBy(f)) return false;
      const sent = [...f.history].reverse().find((e) => e.status === "review");
      return same(f.by, me) || (!!sent && same(sent.by, me));
    }),
  };
}

/** La période et les rubriques se modifient en brouillon et en révision ; un formulaire approuvé est figé. */
export function contentEditable(form: Pick<IcsForm, "status">): boolean {
  return form.status !== "approved";
}

/** Ce qu'on saisit pour un formulaire, tel que l'écran le tient. */
export interface IcsDraft {
  period: string;
  sections: Record<string, string>;
}

export function draftOf(form: Pick<IcsForm, "kind" | "period" | "sections">): IcsDraft {
  return { period: form.period, sections: Object.fromEntries(ICS_SECTIONS[form.kind].map((k) => [k, form.sections[k] ?? ""])) };
}

/** Une ligne par fait, telle qu'écrite : un numéro tapé devant reste. */
export const linesIn = (v: string | undefined): string[] => (v ?? "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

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
