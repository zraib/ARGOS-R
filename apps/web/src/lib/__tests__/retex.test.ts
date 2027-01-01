import { describe, expect, it } from "vitest";
import { PLAN_HAZARDS } from "@/lib/plans";
import {
  byFamily, durationParts, lastYearAhead, lessonsOf, monthDate, offHours, OTHER, recurringGaps, recurringMatrix, slowestStep, victimsOf,
  type OperationReview, type Review,
} from "@/lib/retex";

const fact = (region: string, type: string, operations: number, last = "2026-11-02T10:00:00.000Z") => ({ region, type, operations, last });
const plan = (hazard: (typeof PLAN_HAZARDS)[number], regions: string[], over = {}) => ({ status: "active" as const, hazards: [hazard], national: false, regions, ...over });
const op = (over: Partial<OperationReview>): OperationReview => ({
  id: "INC-1", title: "Crue de l'Ourika", type: "flood", region: "Marrakech-Safi", declaredAt: "2026-09-01T08:00:00.000Z",
  closed: true, firstOnSite: 42, lasted: 120, casualties: null, lesson: null, ...over,
});

describe("retour d'expérience : lire la réponse du serveur", () => {
  it("dit une durée comme on la dit", () => {
    expect(durationParts(42.4)).toEqual({ unit: "m", n: 42, m: 0 });
    expect(durationParts(89)).toEqual({ unit: "m", n: 89, m: 0 });
    expect(durationParts(200)).toEqual({ unit: "hm", n: 3, m: 20 });
    expect(durationParts(180)).toEqual({ unit: "h", n: 3, m: 0 });
    // À dix heures près, la minute n'apprend plus rien ; l'heure s'arrondit.
    expect(durationParts(11 * 60 + 40)).toEqual({ unit: "h", n: 12, m: 0 });
    expect(durationParts(3.4 * 1440)).toEqual({ unit: "d", n: 3, m: 0 });
  });

  it("cherche l'étape la plus longue dans le parcours de l'unité, pas dans celui du blessé", () => {
    const step = (key: Review["steps"][number]["key"], median: number) => ({ key, samples: 3, median, slow: median });
    expect(slowestStep([step("alert_accept", 5), step("depart_onsite", 40), step("triage_evac", 90)])?.key).toBe("depart_onsite");
    expect(slowestStep([step("triage_evac", 90)])).toBeNull();
  });

  it("range régions et natures des plus touchées aux moins touchées, les natures rares ensemble", () => {
    const m = recurringMatrix([fact("Nord", "flood", 1), fact("Sud", "flood", 3), fact("Sud", "wildfire", 2)]);
    expect(m.types).toEqual(["flood", "wildfire"]);
    expect(m.rows.map((r) => [r.region, r.total, r.cells.map((c) => c.operations)])).toEqual([["Sud", 5, [3, 2]], ["Nord", 1, [1, 0]]]);

    const many = recurringMatrix(Array.from({ length: 10 }, (_, i) => fact("Sud", `t${i}`, 10 - i, `2026-0${(i % 9) + 1}-01T00:00:00.000Z`)));
    expect(many.types).toHaveLength(8);
    expect(many.types.at(-1)).toBe(OTHER);
    expect(many.rows[0].cells.at(-1)).toMatchObject({ operations: 3 + 2 + 1, last: "2026-09-01T00:00:00.000Z" });
    expect(many.rows[0].total).toBe(55);
  });

  it("signale ce qui revient sans plan en vigueur, et rien d'autre", () => {
    const seen = [fact("Sud", "flood", 2), fact("Nord", "flood", 3), fact("Nord", "wildfire", 1), fact("Sud", "road_accident", 4)];
    const gaps = recurringGaps(seen, [plan("flood", ["Nord"])]);
    expect(gaps.map((g) => [g.region, g.hazard, g.operations])).toEqual([["Sud", "flood", 2]]);
    expect(recurringGaps(seen, [plan("flood", [], { national: true })])).toEqual([]);
    // Un projet ne protège personne.
    expect(recurringGaps(seen, [plan("flood", [], { national: true, status: "draft" })])).toHaveLength(2);
  });

  it("compte ensemble les natures qu'un même plan couvre", () => {
    const gaps = recurringGaps([fact("Est", "industrial", 1, "2026-03-01T00:00:00.000Z"), fact("Est", "nrbc", 1, "2026-05-01T00:00:00.000Z")], []);
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({ region: "Est", operations: 2, last: "2026-05-01T00:00:00.000Z" });
  });

  it("regarde la même saison de l'an dernier : ce mois-ci et le suivant", () => {
    const month = (m: string, types: Review["months"][number]["types"] = []) => ({ month: m, types });
    const months = [month("2026-01", [{ type: "coldwave", operations: 2 }]), month("2026-02", [{ type: "flood", operations: 1 }]), month("2026-03", [{ type: "flood", operations: 9 }])];
    expect(lastYearAhead(months)).toEqual({ months: ["2026-01", "2026-02"], operations: 3, family: "cold" });
    expect(lastYearAhead([month("2026-01"), month("2026-02")])).toMatchObject({ operations: 0, family: null });
    expect(monthDate("2026-02")).toEqual(new Date(2026, 1, 1));
    expect(byFamily([{ type: "flood", operations: 2 }, { type: "tempete_sable", operations: 1 }])).toMatchObject({ water: 2, other: 1 });
  });

  it("mesure la part des alertes de nuit et de week-end", () => {
    expect(offHours([])).toBeNull();
    // Mardi matin, mardi soir, samedi après-midi, dimanche nuit.
    expect(offHours([{ day: 1, slot: 1, operations: 1 }, { day: 1, slot: 3, operations: 1 }, { day: 5, slot: 2, operations: 1 }, { day: 6, slot: 0, operations: 1 }])).toBe(75);
  });

  it("réunit les enseignements des opérations et des exercices, le plus récent d'abord", () => {
    const lessons = lessonsOf(
      [op({ lesson: { text: "Placer deux motopompes à Ourika dès l'orange.", byName: "Col. Alami" } }), op({ id: "INC-2" })],
      [
        { id: "EX-1", name: "Séisme d'Al Haouz", lesson: "Essayer la radio avant de partir.", closedAt: "2026-10-01T10:00:00.000Z", closedByName: "Cdt. Tazi" },
        { id: "EX-2", name: "En cours", lesson: "", closedAt: null, closedByName: null },
        { id: "EX-3", name: "Sans mot", lesson: "  ", closedAt: "2026-10-02T10:00:00.000Z", closedByName: "Cdt. Tazi" },
      ],
    );
    expect(lessons.map((l) => [l.kind, l.id])).toEqual([["exercise", "EX-1"], ["operation", "INC-1"]]);
    expect(new Date(lessons[1].at).toISOString()).toBe("2026-09-01T10:00:00.000Z");
  });

  it("compte les victimes, morts et disparus compris", () => {
    expect(victimsOf(op({ casualties: { dead: 1, injured: 4, missing: 2 } }))).toBe(7);
    expect(victimsOf(op({}))).toBe(0);
  });
});
