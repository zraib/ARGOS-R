import { describe, expect, it } from "vitest";
import { AR_MODULES } from "@/lib/i18n/modules.ar";
import { EN_MODULES } from "@/lib/i18n/modules.en";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import { blocked, standingHref, standingLines, type StandingItem } from "@/lib/standing";

const item = (kind: StandingItem["kind"], fate: StandingItem["fate"], id: string, over: Partial<StandingItem> = {}): StandingItem => ({ kind, fate, id, label: id, ...over });

describe("ce qu'une opération tient encore", () => {
  const items = [
    item("wounded", "blocks", "TP-1", { count: 3 }),
    item("wounded", "blocks", "TP-2", { count: 2 }),
    item("body", "blocks", "TP-2", { count: 4 }),
    item("unit", "ends", "U5"),
    item("people", "ends", "U5", { count: 14 }),
    item("tracker", "ends", "trk-1"),
    item("request", "ends", "ND-1"),
    item("request", "stays", "ND-2"),
    item("shelter", "stays", "AB-01", { count: 120 }),
    item("shelter", "stays", "AB-02"),
    item("tracing", "stays", "TRC-1", { beforeFarEnds: true }),
  ];

  it("compte les blessés et les personnes en personnes, les abris en abris", () => {
    expect(standingLines(items, "blocks").map((l) => [l.phrase, l.n, l.items.length])).toEqual([["wounded", 5, 2], ["body", 4, 1]]);
    expect(standingLines(items, "ends").map((l) => [l.phrase, l.n])).toEqual([["unit", 1], ["people", 14], ["tracker", 1], ["request_ends", 1]]);
    const [request, shelter, tracing] = standingLines(items, "stays");
    expect(request.phrase).toBe("request_stays");
    expect([shelter.n, shelter.people]).toEqual([2, 120]);
    expect(tracing.beforeFarEnds).toBe(true);
  });

  it("dit ce qui empêche de clore, ou retient le PC FAR", () => {
    expect([blocked(items), blocked([item("unit", "ends", "U5"), item("tracing", "stays", "TRC-2")]), blocked([item("tracing", "blocks", "TRC-1")])]).toEqual([true, false, true]);
  });

  it("ouvre l'écran où la chose se règle, et aucun pour un tracé", () => {
    expect(standingHref(item("wounded", "blocks", "TP-1"), "INC-2616")).toMatchObject({ nav: "triage", href: expect.stringContaining("INC-2616") });
    expect(standingHref(item("body", "blocks", "TP-1"), "INC-2616")).toMatchObject({ nav: "triage" });
    expect(standingHref(item("plan", "ends", "PL-014"), "INC-2616")).toMatchObject({ nav: "plans", href: expect.stringContaining("PL-014") });
    expect(standingHref(item("shelter", "stays", "AB-01"), "INC-2616")).toMatchObject({ nav: "shelters", href: expect.stringContaining("AB-01") });
    expect(standingHref(item("tracker", "ends", "trk-1"), "INC-2616")).toMatchObject({ nav: "trackers", href: expect.stringContaining("traceur=trk-1") });
    expect(standingHref(item("tracing", "stays", "TRC-1"), "INC-2616")).toEqual({ href: "/operations/incidents/INC-2616?vue=terrain", nav: "map" });
  });

  it("a une phrase pour chaque nature, dans les trois langues", () => {
    for (const m of [FR_MODULES, EN_MODULES, AR_MODULES]) {
      for (const fate of ["blocks", "ends", "stays"] as const)
        for (const { phrase } of standingLines(items, fate)) expect([m.cloture.one[phrase], m.cloture.many[phrase]].every(Boolean)).toBe(true);
      expect(Object.keys(m.cloture.holds_one)).toEqual(Object.keys(m.cloture.holds));
    }
  });
});
