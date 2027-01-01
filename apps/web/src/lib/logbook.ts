// ============================================================================
// lib/logbook.ts — le journal d'une opération (ADR 0090)
//
// Deux sources, une seule histoire : la main courante, écrite par ceux qui
// conduisent, et le fil que la plateforme tient d'elle-même. Elles se lisent
// ensemble, à l'heure des faits, jour par jour. Calculs PURS.
// ============================================================================

import type { LogEntryBody } from "@/lib/api-client";
import type { components } from "@/lib/api-client/openapi";
import type { FeedItem } from "@/lib/types";
import { fromLocalInput, toLocalInput } from "@/lib/victims";

type Schemas = components["schemas"];
export type LogEntryView = Schemas["LogEntryView"];
export type LogbookView = Schemas["LogbookView"];
export type LogAudience = LogEntryView["audience"];

export const LOG_LIMITS = { text: 800, source: 80, reason: 200 } as const;
/** Une montre de poste avance parfois d'une minute ou deux : le serveur l'admet. */
const AHEAD_MS = 2 * 60_000;
/** Inscrite plus tard que cela après les faits, la ligne dit aussi l'heure de sa saisie. */
const LATE_MS = 10 * 60_000;

export const JOURNAL_FILTERS = ["all", "log", "auto"] as const;
export type JournalFilter = (typeof JOURNAL_FILTERS)[number];

export type JournalLine = { key: string; at: string | null } & ({ kind: "log"; entry: LogEntryView } | { kind: "auto"; item: FeedItem });

/** Les deux sources, de la plus récente à la plus ancienne. Ce qui n'a pas de date ferme la liste. */
export function journalOf(entries: readonly LogEntryView[], feed: readonly FeedItem[], filter: JournalFilter = "all"): JournalLine[] {
  const lines: JournalLine[] = [
    ...(filter === "auto" ? [] : entries.map((entry): JournalLine => ({ key: entry.id, at: entry.at, kind: "log", entry }))),
    ...(filter === "log" ? [] : feed.map((item, k): JournalLine => ({ key: `auto-${item.at ?? item.time}-${k}`, at: item.at ?? null, kind: "auto", item }))),
  ];
  const t = (l: JournalLine) => (l.at ? Date.parse(l.at) || 0 : 0);
  return lines
    .map((line, k) => ({ line, k }))
    .sort((a, b) => t(b.line) - t(a.line) || a.k - b.k)
    .map((x) => x.line);
}

/** Les lignes par jour local, dans l'ordre reçu ; `null` : sans date. */
export function byDay(lines: readonly JournalLine[]): { day: string | null; lines: JournalLine[] }[] {
  const days: { day: string | null; lines: JournalLine[] }[] = [];
  for (const line of lines) {
    const day = line.at ? toLocalInput(line.at).slice(0, 10) : null;
    const last = days.at(-1);
    if (last && last.day === day) last.lines.push(line);
    else days.push({ day, lines: [line] });
  }
  return days;
}

export const writtenLate = (e: Pick<LogEntryView, "at" | "recordedAt">): boolean => Date.parse(e.recordedAt) - Date.parse(e.at) > LATE_MS;

export interface LogDraft {
  /** La valeur d'un champ `datetime-local`. */
  at: string;
  event: string;
  action: string;
  source: string;
  audience: LogAudience;
}

/** Une ligne neuve reste de son côté : la montrer à l'autre est un choix, jamais une habitude gardée. */
export const newLog = (now: number): LogDraft => ({ at: toLocalInput(new Date(now).toISOString()), event: "", action: "", source: "", audience: "side" });

export const logDraftOf = (e: LogEntryView): LogDraft => ({ at: toLocalInput(e.at), event: e.event ?? "", action: e.action ?? "", source: e.source ?? "", audience: e.audience });

/** Ce que l'heure saisie a d'impossible : absente, ou à venir. */
export function timeIssue(at: string, now: number): "missing" | "future" | null {
  const iso = fromLocalInput(at);
  if (!iso) return "missing";
  return Date.parse(iso) > now + AHEAD_MS ? "future" : null;
}

export const logSaid = (d: LogDraft): boolean => d.event.trim() !== "" || d.action.trim() !== "";

/**
 * Le corps envoyé. Le champ s'arrête à la minute : une heure non retouchée
 * garde les secondes de la ligne d'origine, pour ne pas compter comme corrigée.
 */
export function logBody(d: LogDraft, was?: LogEntryView): LogEntryBody | null {
  const iso = was && toLocalInput(was.at) === d.at ? was.at : fromLocalInput(d.at);
  if (!iso || !logSaid(d)) return null;
  const [event, action, source] = [d.event.trim(), d.action.trim(), d.source.trim()];
  return { at: iso, audience: d.audience, ...(event ? { event } : {}), ...(action ? { action } : {}), ...(source ? { source } : {}) };
}

/** La correction change-t-elle quelque chose ? */
export function logChanged(d: LogDraft, was: LogEntryView): boolean {
  const before = logDraftOf(was);
  return (["at", "event", "action", "source", "audience"] as const).some((k) => before[k].trim() !== d[k].trim());
}
