import { describe, expect, it } from "vitest";
import { margins } from "@/lib/orsec";
import { unitCounts } from "@/lib/units";
import type { Unit } from "@/lib/types";

const units = (["ready", "standby", "deployed", "deployed"] satisfies Unit["dispo"][]).map((dispo) => ({ dispo, eff: 100 }));

describe("compte des unités par statut", () => {
  it("lit le statut tenu par le serveur, et lui seul", () => {
    expect(unitCounts(units)).toEqual({ ready: 1, standby: 1, deployed: 2 });
    expect(unitCounts([])).toEqual({ ready: 0, standby: 0, deployed: 0 });
  });

  it("donne les mêmes chiffres que le tableau ORSEC", () => {
    const { ready, standby, deployed } = unitCounts(units);
    // Une unité en alerte a reçu un ordre : elle n'est plus disponible.
    expect(margins({ units, hospitals: [], shelters: [] }).find((m) => m.key === "units")).toMatchObject({ left: ready, used: standby + deployed, total: units.length });
  });
});
