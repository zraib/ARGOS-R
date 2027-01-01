import { PROVINCES_MA } from "@/modules/domain/provinces.data";
import { POPULATION_2024 } from "@/modules/anticipation/domain/territory";
import { REGIONS } from "@/shared/regions";

describe("Les douze régions", () => {
  it("sont celles du référentiel des provinces et du recensement", () => {
    expect([...new Set(PROVINCES_MA.map((p) => p.region))].sort()).toEqual([...REGIONS].sort());
    expect(Object.keys(POPULATION_2024).sort()).toEqual([...REGIONS].sort());
  });
});
