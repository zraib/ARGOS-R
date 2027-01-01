import { describe, expect, it } from "vitest";
import { chainNews, levelLags } from "@/lib/anticipation/chain";
import type { Gap, Level, RegionWatch, WatchView } from "@/lib/anticipation/vigilance";

const region = (name: string, level: Level | null): RegionWatch => ({ region: name, population: 1, level, days: [level], hazards: [], means: {} });
const gap: Gap = { kind: "no_plan", region: "L'Oriental", hazard: "flood", level: 4, date: "2027-01-03" };
const view = (over: Partial<WatchView> = {}): WatchView =>
  ({ at: "", days: ["2027-01-01"], feeds: [{ source: "weather", ok: true, at: "" }, { source: "quakes", ok: true, at: "" }], thresholds: {}, regions: [region("L'Oriental", 4)], provinces: [], gaps: [gap], changes: [], ...over }) as unknown as WatchView;

describe("de la mesure à la décision", () => {
  it("une source muette se dit avant tout le reste", () => {
    expect(chainNews(view({ feeds: [{ source: "weather", ok: false, at: "2027-01-01T06:00:00Z" }] as WatchView["feeds"] }), 1)).toEqual({ kind: "down", feeds: ["weather"] });
  });

  it("une source jamais lue passe avant une source muette : ce qui en dépend est inconnu", () => {
    const feeds = [{ source: "weather", ok: false, at: "2027-01-01T06:00:00Z" }, { source: "quakes", ok: false, at: null }] as WatchView["feeds"];
    expect(chainNews(view({ feeds }), 1)).toEqual({ kind: "never", feeds: ["quakes"] });
  });

  it("puis un niveau national resté en arrière", () => {
    expect(chainNews(view(), 2)).toMatchObject({ kind: "level", level: 4 });
    expect(chainNews(view(), 3)).toMatchObject({ kind: "gaps", n: 1, first: gap });
    expect(levelLags(3, 1)).toBe(true);
    expect(levelLags(3, 2)).toBe(false);
    expect(levelLags(2, 1)).toBe(false);
    expect(levelLags(null, 1)).toBe(false);
  });

  it("puis ce qui manque, puis le calme", () => {
    expect(chainNews(view({ gaps: [] }), 3)).toEqual({ kind: "ready" });
    expect(chainNews(view({ gaps: [], regions: [region("L'Oriental", 2)] }), 1)).toEqual({ kind: "calm" });
    expect(chainNews(view({ gaps: [], regions: [] }), 1)).toEqual({ kind: "calm" });
  });
});
