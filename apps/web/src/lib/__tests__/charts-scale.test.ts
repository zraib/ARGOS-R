import { describe, expect, it } from "vitest";
import { foldFlow, layoutFlow } from "@/lib/charts/flow";
import { boundsOf, bubbleRadius, projector } from "@/lib/charts/project";
import { axisFloor, axisTicks, groupClose, linePath, nearestIndex, spreadLabels, timeTicks } from "@/lib/charts/scale";

describe("échelles", () => {
  it("un axe part de zéro et couvre toujours le maximum", () => {
    expect(axisTicks(100)).toEqual([0, 20, 40, 60, 80, 100]);
    const t = axisTicks(23);
    expect(t[0]).toBe(0);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(23);
    expect(axisTicks(0)).toEqual([0, 1]);
  });

  it("les repères de temps tombent sur des heures rondes, dans la période, sans dépasser le nombre demandé", () => {
    const from = new Date(2026, 5, 10, 9, 20).getTime();
    const week = timeTicks(from, from + 7 * 24 * 3_600_000, 8);
    expect(week.every((x) => x.day)).toBe(true);
    expect(week).toHaveLength(7);
    const day = timeTicks(from, from + 24 * 3_600_000, 5);
    expect(day.map((x) => new Date(x.t).getHours())).toEqual([12, 18, 0, 6]);
    expect(day.filter((x) => x.day)).toHaveLength(1);
    expect(timeTicks(from, from, 5)).toEqual([]);
  });

  it("trouve le point le plus proche d'un instant", () => {
    expect(nearestIndex([10, 20, 30], 24)).toBe(1);
    expect(nearestIndex([10, 20, 30], 99)).toBe(2);
    expect(nearestIndex([], 5)).toBe(-1);
  });

  it("une donnée absente coupe la ligne", () => {
    expect(linePath([{ x: 0, y: 1 }, null, { x: 2, y: 3 }, { x: 4, y: 5 }])).toBe("M0.0,1.0M2.0,3.0L4.0,5.0");
  });

  it("écarte les étiquettes qui se touchent sans changer leur ordre ni sortir du cadre", () => {
    const out = spreadLabels([50, 52, 51, 100], 12, 0, 100);
    const sorted = [...out].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i] - sorted[i - 1]).toBeGreaterThanOrEqual(12);
    expect(out[0]).toBeLessThan(out[2]);
    expect(out[2]).toBeLessThan(out[1]);
    expect(Math.max(...out)).toBeLessThanOrEqual(100);
  });

  it("un nuage de points commence sous sa plus petite valeur, jamais sous zéro", () => {
    expect(axisFloor([69, 94])).toBe(60);
    expect(axisFloor([62, 94])).toBe(40);
    expect(axisFloor([3])).toBe(0);
    expect(axisFloor([])).toBe(0);
  });

  it("réunit les repères qui se toucheraient à l'écran", () => {
    expect(groupClose([30, 0, 5, 9, 60], (v) => v, 10)).toEqual([[0, 5, 9], [30], [60]]);
    expect(groupClose([], (v: number) => v, 10)).toEqual([]);
  });
});

describe("flux", () => {
  const links = [
    { from: "a", to: "x", value: 5 },
    { from: "a", to: "y", value: 1 },
    { from: "b", to: "x", value: 2 },
  ];

  it("les rubans remplissent exactement leurs nœuds, sans se recouvrir", () => {
    const l = layoutFlow(links, { minRow: 20, gap: 4, unit: 6 });
    for (const n of l.left) {
      const mine = l.ribbons.filter((r) => r.from === n.key);
      expect(mine.reduce((s, r) => s + r.h, 0)).toBeCloseTo(n.h);
      expect(Math.min(...mine.map((r) => r.y0))).toBeCloseTo(n.y);
    }
    for (const n of l.right) expect(l.ribbons.filter((r) => r.to === n.key).reduce((s, r) => s + r.h, 0)).toBeCloseTo(n.h);
    expect(l.left[0].key).toBe("a");
    expect([...l.left, ...l.right].every((n) => n.y >= 0 && n.y + n.h <= l.height + 0.01)).toBe(true);
  });

  it("fond les petites origines sans perdre de quantité", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ from: `o${i}`, to: "x", value: i + 1 }));
    const out = foldFlow(many, 4, "autres");
    expect(new Set(out.map((l) => l.from)).size).toBe(4);
    expect(out.reduce((s, l) => s + l.value, 0)).toBe(55);
    expect(foldFlow(links, 4, "autres")).toEqual(links);
    // « Autres » ferme la colonne, même s'il pèse plus que les origines nommées.
    expect(layoutFlow(out, { minRow: 20, gap: 4, unit: 6, last: "autres" }).left.map((n) => n.key)).toEqual(["o9", "o8", "o7", "autres"]);
  });
});

describe("croquis des sites", () => {
  it("un point isolé garde une emprise lisible, et le nord est en haut", () => {
    const b = boundsOf([[-8, 31]])!;
    expect(b.east - b.west).toBeCloseTo(0.8);
    const { at } = projector(b, 200, 100);
    expect(at([-8, 31])).toEqual({ x: 100, y: 50 });
    expect(at([-8, 31.1]).y).toBeLessThan(50);
    expect(at([-7.9, 31]).x).toBeGreaterThan(100);
    expect(boundsOf([])).toBeNull();
  });

  it("l'aire d'une bulle suit la valeur", () => {
    expect(bubbleRadius(25, 100, 2, 20)).toBe(10);
    expect(bubbleRadius(0, 100, 2, 20)).toBe(2);
  });
});
