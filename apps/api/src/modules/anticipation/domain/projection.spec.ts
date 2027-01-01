import { PROJECTION_RULES, project, type LoadPoint } from "@/modules/anticipation/domain/projection";

const END = Date.UTC(2027, 0, 1, 12);
/** Un relevé par heure ; `used(h)` : occupation `h` heures avant le dernier. */
const readings = (hours: number, used: (h: number) => number, total = 500): LoadPoint[] =>
  Array.from({ length: hours + 1 }, (_, i) => ({ at: new Date(END - (hours - i) * 3_600_000).toISOString(), total, used: used(hours - i) }));

describe("Projection d'une capacité", () => {
  it("prolonge le rythme mesuré et donne l'heure de saturation", () => {
    const p = project(readings(24, (h) => 400 - 5 * h))!;
    expect(p.perHour).toBe(5);
    expect(p.points[0]).toMatchObject({ value: 400, low: 400, high: 400 });
    expect(p.points[1].value).toBe(410);
    expect(p.fullAt).toBe(new Date(END + 20 * 3_600_000).toISOString());
  });

  it("ne dépasse ni la capacité ni zéro", () => {
    const up = project(readings(24, (h) => 490 - 10 * h))!;
    expect(Math.max(...up.points.map((x) => x.high))).toBe(500);
    const down = project(readings(24, (h) => 20 + 5 * h))!;
    expect(Math.min(...down.points.map((x) => x.low))).toBe(0);
    expect(down.fullAt).toBeNull();
  });

  it("une occupation stable n'annonce pas de saturation", () => {
    const p = project(readings(24, () => 300))!;
    expect(p.perHour).toBe(0);
    expect(p.fullAt).toBeNull();
  });

  it("déjà pleine : c'est maintenant", () => {
    expect(project(readings(24, () => 500))!.fullAt).toBe(new Date(END).toISOString());
  });

  it("la fourchette s'élargit quand les relevés sont agités", () => {
    const width = (p: NonNullable<ReturnType<typeof project>>) => p.points[6].high - p.points[6].low;
    const smooth = project(readings(24, (h) => 300 - h))!;
    const rough = project(readings(24, (h) => 300 - h + (h % 2 ? 12 : -12)))!;
    expect(width(rough)).toBeGreaterThan(width(smooth));
  });

  it("un afflux qui se calme ne se prolonge pas comme à son début", () => {
    // Douze heures : 30 lits pris à l'heure au début, 2 à la fin.
    let used = 100;
    const list = Array.from({ length: 13 }, (_, i) => ({ at: new Date(END - (12 - i) * 3_600_000).toISOString(), total: 500, used: (used += Math.max(2, 30 - 4 * i)) }));
    const average = (list[12].used - list[0].used) / 12;
    expect(project(list)!.perHour).toBeLessThan(average * 0.7);
  });

  it("se tait quand les relevés ne suffisent pas", () => {
    expect(project([])).toBeNull();
    expect(project(readings(4, () => 300))).toBeNull();
    expect(project(readings(24, () => 0, 0))).toBeNull();
    expect(PROJECTION_RULES.aheadHours).toBe(24);
  });
});
