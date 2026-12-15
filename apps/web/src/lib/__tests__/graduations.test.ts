import { describe, expect, it } from "vitest";
import { graduations } from "@/lib/graduations";

describe("graduations d'un axe de comptes", () => {
  it("des entiers régulièrement espacés, cinq au plus", () => {
    expect(graduations(1)).toEqual([1]);
    expect(graduations(4)).toEqual([1, 2, 3, 4]);
    expect(graduations(10)).toEqual([2, 4, 6, 8, 10]);
    expect(graduations(13)).toEqual([5, 10]);
    expect(graduations(187)).toEqual([50, 100, 150]);
  });

  it("rien à graduer quand l'axe est vide", () => {
    expect(graduations(0)).toEqual([]);
    expect(graduations(Number.NaN)).toEqual([]);
  });
});
