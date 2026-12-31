import { describe, expect, it } from "vitest";
import { cityName, WX_CITIES } from "@/lib/map/cities";

describe("Les villes de la carte météo", () => {
  it("chacune a son nom arabe, et l'anglais quand il diffère", () => {
    expect(WX_CITIES.filter((c) => !/[\u0600-\u06ff]/.test(cityName(c.name, "ar"))).map((c) => c.name)).toEqual([]);
    expect(["Londres", "Fès", "Rabat"].map((n) => cityName(n, "en"))).toEqual(["London", "Fez", "Rabat"]);
    expect(cityName("Londres", "fr")).toBe("Londres");
  });
});
