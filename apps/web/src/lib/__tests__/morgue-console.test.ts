import { describe, expect, it } from "vitest";
import { morgueLoad, morgueOccupancy } from "@/components/morgue/morgueConsole";
import { STANDALONE_BOARD, boardKeyOf } from "@/lib/store/slices/field-hospitals";
import type { MorgueSite } from "@/lib/types";

const site = (over: Partial<MorgueSite> = {}): MorgueSite => ({ id: "MG-1", nom: "Site", ville: "Marrakech", capacity: 10, staff: 2, statut: "op", ...over }) as MorgueSite;

describe("charge d'un site mortuaire", () => {
  it("disponible, sous tension à 80 %, plein à capacité", () => {
    expect(morgueLoad(site(), 0)).toBe("free");
    expect(morgueLoad(site(), 7)).toBe("free");
    expect(morgueLoad(site(), 8)).toBe("tight");
    expect(morgueLoad(site(), 10)).toBe("full");
  });

  it("un site déclaré plein l'est même avec des places, un site fermé est fermé", () => {
    expect(morgueLoad(site({ statut: "full" }), 2)).toBe("full");
    expect(morgueLoad(site({ statut: "closed" }), 0)).toBe("closed");
  });

  it("une morgue mobile repliée est fermée", () => {
    expect(morgueLoad(site({ kind: "mobile", deployment: null }), 0)).toBe("closed");
  });

  it("l'occupation est bornée à 100 %, 0 sans place", () => {
    expect(morgueOccupancy({ capacity: 10 }, 5)).toBe(50);
    expect(morgueOccupancy({ capacity: 10 }, 14)).toBe(100);
    expect(morgueOccupancy({ capacity: 0 }, 3)).toBe(0);
  });
});

describe("fiche des hôpitaux de campagne autonomes", () => {
  it("un rattachement vide ouvre la fiche des autonomes", () => {
    expect(boardKeyOf("")).toBe(STANDALONE_BOARD);
    expect(boardKeyOf("H4")).toBe("H4");
  });
});
