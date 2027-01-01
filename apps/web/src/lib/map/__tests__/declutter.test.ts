import { describe, expect, it } from "vitest";
import { declutter, onSiteSlot, type Placed } from "@/lib/map/declutter";

const VIEW = { width: 1000, height: 800 };
const pin = (id: string, x: number, y: number, rank: number, over: Partial<Placed> = {}): Placed => ({ id, x, y, size: 28, height: 28, rank, label: "Nom", ...over });

describe("carte chargée : qui reste et qui s'efface", () => {
  it("laisse son dessin et son nom à qui a la place", () => {
    expect(Object.fromEntries(declutter([pin("a", 100, 100, 1), pin("b", 400, 400, 1)], VIEW))).toEqual({ a: "full", b: "full" });
  });

  it("l'opération garde sa place, l'hôpital dessous devient un point", () => {
    const levels = declutter([pin("hôpital", 300, 300, 300), pin("opération", 304, 304, 930)], VIEW);
    expect([levels.get("opération"), levels.get("hôpital")]).toEqual(["full", "dot"]);
  });

  it("sans place pour le nom, garde le dessin", () => {
    const levels = declutter([pin("a", 300, 300, 900), pin("b", 300, 328, 500)], VIEW);
    expect([levels.get("a"), levels.get("b")]).toEqual(["icon", "full"]);
  });

  it("ne réduit jamais l'élément choisi", () => {
    const levels = declutter([pin("a", 300, 300, 930), pin("b", 302, 302, 10, { pinned: true })], VIEW);
    expect([levels.get("b"), levels.get("a")]).toEqual(["full", "dot"]);
  });

  it("ignore ce qui est hors de l'écran : il ne prend la place de personne", () => {
    const levels = declutter([pin("loin", -500, 300, 930), pin("a", 300, 300, 1)], VIEW);
    expect([levels.get("loin"), levels.get("a")]).toEqual(["icon", "full"]);
  });
});

describe("les unités arrivées sur zone", () => {
  it("se rangent par quatre sous la pointe, centrées, sans se recouvrir", () => {
    const slots = Array.from({ length: 6 }, (_, i) => onSiteSlot(i, 6));
    expect(slots.slice(0, 4).map((s) => s[0]).reduce((a, b) => a + b)).toBe(0);
    expect(new Set(slots.map((s) => s.join())).size).toBe(6);
    expect(slots[4][1]).toBeGreaterThan(slots[0][1]);
  });
});
