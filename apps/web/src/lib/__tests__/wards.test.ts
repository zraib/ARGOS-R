import { describe, expect, it } from "vitest";
import { CONSOLE_AR } from "@/lib/i18n/areas/console.ar";
import { ARGOS_WARD_REFERENCE } from "@/lib/types";
import { hospitalServices, networkServices, referenceService, servicesFromWards, wardServiceKey } from "@/lib/wards";

const w = (nom: string, lits: number, occ: number) => ({ nom, lits, occ });

describe("services déclarés → lits par service", () => {
  it("rattache un service à la clé du référentiel par son libellé ou un nom usuel", () => {
    expect(wardServiceKey("Réanimation / USIC")).toBe("rea");
    expect(wardServiceKey("réanimation")).toBe("rea");
    expect(wardServiceKey("Urgences")).toBe("urgences");
    expect(wardServiceKey("Chirurgie générale")).toBe("chirurgie");
    expect(wardServiceKey("Chirurgie digestive")).toBe("chir_digest");
    expect(wardServiceKey("Orthopédie - Traumatologie")).toBe("orthopedie");
    expect(wardServiceKey("Unité Covid")).toBeNull();
    expect(wardServiceKey("")).toBeNull();
  });

  it("ne traduit que le nom exact du référentiel, et tous s'y trouvent", () => {
    expect(ARGOS_WARD_REFERENCE.map((r) => referenceService(r.label))).toEqual(ARGOS_WARD_REFERENCE.map((r) => r.key));
    expect(ARGOS_WARD_REFERENCE.filter((r) => !(r.key in CONSOLE_AR.care.items))).toEqual([]);
    expect(referenceService("Réanimation néonatale")).toBeNull();
  });

  it("additionne les services d'une même clé et garde les noms libres", () => {
    const s = servicesFromWards([w("Urgences", 10, 4), w("Urgences adultes", 6, 6), w("Unité Covid", 8, 2), w("Pédiatrie", 12, 3)]);
    expect(s.map((x) => x.key)).toEqual(["urgences", "pediatrie", null]);
    expect(s[0]).toMatchObject({ total: 16, occ: 10, free: 6, pct: 63, source: "wards" });
    expect(s[2]).toMatchObject({ name: "Unité Covid", total: 8, occ: 2 });
  });

  it("borne l'occupation à la capacité, jamais de lit négatif", () => {
    const [s] = servicesFromWards([w("Urgences", 5, 9)]);
    expect(s).toMatchObject({ total: 5, occ: 5, free: 0, pct: 100 });
  });

  it("sans service déclaré : aucun lit inventé, sauf la réanimation de la fiche", () => {
    expect(hospitalServices({ rea: 0, reaOcc: 0 }, undefined)).toEqual([]);
    const s = hospitalServices({ rea: 8, reaOcc: 6 }, []);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ key: "rea", total: 8, occ: 6, source: "hospital" });
  });

  it("un service de réanimation déclaré prime sur la fiche", () => {
    const s = hospitalServices({ rea: 8, reaOcc: 6 }, [w("Réanimation / USIC", 12, 3)]);
    expect(s.filter((x) => x.key === "rea")).toEqual([expect.objectContaining({ total: 12, occ: 3, source: "wards" })]);
  });

  it("agrège le réseau par service", () => {
    const s = networkServices(
      [{ id: "H1", rea: 0, reaOcc: 0 }, { id: "H2", rea: 4, reaOcc: 1 }],
      { H1: [w("Urgences", 10, 5)], H2: [w("Urgences", 10, 5)] },
    );
    expect(s.map((x) => x.key)).toEqual(["rea", "urgences"]);
    expect(s[1]).toMatchObject({ total: 20, occ: 10, pct: 50 });
  });
});
