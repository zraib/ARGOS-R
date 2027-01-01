import { describe, expect, it } from "vitest";
import { byDay, journalOf, logBody, logChanged, logDraftOf, newLog, timeIssue, writtenLate, type LogEntryView } from "@/lib/logbook";
import type { FeedItem } from "@/lib/types";

const entry = (id: string, at: string, more: Partial<LogEntryView> = {}): LogEntryView => ({
  id, n: 1, incidentId: "INC-1", side: "military", audience: "side", at, event: "Pont coupé", by: "b", byName: "B", byRole: "far_operations", recordedAt: at, mayAmend: true, ...more,
});
const auto = (at: string | undefined, txt: string): FeedItem => ({ t: "x", time: "09:00", txt, c: "bg-blue-500", ...(at ? { at } : {}) }) as unknown as FeedItem;
const NOW = Date.parse("2027-01-01T12:00:00.000Z");

describe("le journal réunit la main courante et le fil", () => {
  const entries = [entry("MC-2", "2027-01-01T10:00:00.000Z"), entry("MC-1", "2026-12-31T22:00:00.000Z")];
  const feed = [auto("2027-01-01T11:00:00.000Z", "Unité arrivée"), auto("2027-01-01T09:00:00.000Z", "Unité partie"), auto(undefined, "Ligne ancienne")];

  it("les range ensemble à l'heure des faits, la plus récente d'abord, les lignes sans date à la fin", () => {
    expect(journalOf(entries, feed).map((l) => (l.kind === "log" ? l.entry.id : l.item.txt))).toEqual(["Unité arrivée", "MC-2", "Unité partie", "MC-1", "Ligne ancienne"]);
  });
  it("se lit aussi source par source", () => {
    expect(journalOf(entries, feed, "log").every((l) => l.kind === "log")).toBe(true);
    expect(journalOf(entries, feed, "auto")).toHaveLength(3);
  });
  it("donne à chaque ligne une clé qui lui est propre, même à la même seconde", () => {
    const twice = journalOf([], [auto("2027-01-01T11:00:00.000Z", "a"), auto("2027-01-01T11:00:00.000Z", "b")]);
    expect(new Set(twice.map((l) => l.key)).size).toBe(2);
  });
  it("se coupe par jour", () => {
    const days = byDay(journalOf([entry("MC-3", "2027-01-01T12:00:00.000Z"), entry("MC-2", "2027-01-01T11:00:00.000Z"), entry("MC-1", "2026-12-29T12:00:00.000Z")], [auto(undefined, "x")]));
    expect(days.map((d) => d.lines.length)).toEqual([2, 1, 1]);
    expect(days[2].day).toBeNull();
  });
});

describe("inscrire une ligne", () => {
  it("part de maintenant, pour son seul côté", () => {
    expect(newLog(NOW)).toMatchObject({ audience: "side", event: "", action: "" });
    expect(logBody(newLog(NOW))).toBeNull();
  });
  it("refuse une heure absente ou à venir, admet une montre en avance d'une minute", () => {
    expect(timeIssue("", NOW)).toBe("missing");
    expect(timeIssue(newLog(NOW + 10 * 60_000).at, NOW)).toBe("future");
    expect(timeIssue(newLog(NOW + 60_000).at, NOW)).toBeNull();
  });
  it("n'envoie que ce qui est dit", () => {
    expect(logBody({ ...newLog(NOW), event: "  Pont coupé  ", source: " " })).toEqual({ at: "2027-01-01T12:00:00.000Z", audience: "side", event: "Pont coupé" });
  });
});

describe("corriger une ligne", () => {
  const was = entry("MC-1", "2027-01-01T10:00:42.000Z", { action: "Génie dirigé" });
  it("ne change rien tant qu'on n'a rien changé, secondes comprises", () => {
    const d = logDraftOf(was);
    expect(logChanged(d, was)).toBe(false);
    expect(logBody({ ...d, event: "Pont détruit" }, was)?.at).toBe(was.at);
  });
  it("voit une correction du texte comme un changement de lecteurs", () => {
    expect(logChanged({ ...logDraftOf(was), event: "Pont détruit" }, was)).toBe(true);
    expect(logChanged({ ...logDraftOf(was), audience: "all" }, was)).toBe(true);
  });
  it("dit l'heure de saisie d'une ligne inscrite après coup", () => {
    expect(writtenLate(was)).toBe(false);
    expect(writtenLate({ at: was.at, recordedAt: "2027-01-01T10:30:00.000Z" })).toBe(true);
  });
});
