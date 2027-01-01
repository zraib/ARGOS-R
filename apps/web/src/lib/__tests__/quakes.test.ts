import { describe, expect, it } from "vitest";
import { leadQuake, perDay, perRegion, weekPace } from "@/lib/anticipation/quakes";

const AT = Date.parse("2027-01-31T12:00:00Z");
const ago = (h: number, mag = 2.4, region = "L'Oriental", intensity = 1) => ({ time: new Date(AT - h * 3_600_000).toISOString(), mag, region, intensity });

describe("suite de séismes", () => {
  it("range chaque séisme dans sa tranche de vingt-quatre heures et sa classe", () => {
    const days = perDay([ago(1), ago(23, 3), ago(25, 4.1), ago(24 * 40)], AT, 30);
    expect(days).toHaveLength(30);
    expect(days[29].counts).toEqual({ minor: 1, light: 1, strong: 0 });
    expect(days[28].counts.strong).toBe(1);
    expect(days.reduce((s, d) => s + d.counts.minor + d.counts.light + d.counts.strong, 0)).toBe(3);
  });

  it("ne parle d'essaim que sur un nombre qui en est un", () => {
    const few = Array.from({ length: 6 }, (_, i) => ago(i));
    expect(weekPace(few, AT, 30)).toMatchObject({ week: 6, swarm: false });
    const many = Array.from({ length: 14 }, (_, i) => ago(i));
    expect(weekPace(many, AT, 30).swarm).toBe(true);
    const steady = Array.from({ length: 60 }, (_, i) => ago(i * 12));
    expect(weekPace(steady, AT, 30).swarm).toBe(false);
  });

  it("compte par région et met la plus active en tête", () => {
    expect(perRegion([ago(1), ago(2, 3.5), ago(3, 4, "Souss-Massa")])).toEqual([{ region: "L'Oriental", n: 2, top: 3.5 }, { region: "Souss-Massa", n: 1, top: 4 }]);
  });

  it("ouvre sur le plus ressenti, pas sur le plus fort au large", () => {
    expect(leadQuake([ago(1, 5.2, "Atlantique", 1), ago(2, 4.4, "L'Oriental", 3.9)])?.mag).toBe(4.4);
    expect(leadQuake([])).toBeNull();
  });
});
