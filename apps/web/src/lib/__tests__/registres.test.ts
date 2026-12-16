import { describe, expect, it } from "vitest";
import {
  assignBody,
  assignProblem,
  defaultReleaseChoice,
  filterPeople,
  isFree,
  NO_PEOPLE_FILTER,
  pickOfStock,
  releaseBody,
  scarceSkills,
  suggestPeople,
  type PersonCard,
  type ReleaseTarget,
  type StockEntry,
} from "@/lib/registres";

const at = "2026-12-15T08:00:00.000Z";
const person = (over: Partial<PersonCard> = {}): PersonCard => ({
  id: "PE-1",
  holderKind: "unit",
  holderId: "U2",
  holderName: "Unité de sauvetage Agadir",
  holderCity: "Agadir",
  matricule: "MLE-1",
  grade: "Sgt",
  nom: "K. Naciri",
  category: "rescue",
  fonction: "Chef d'agrès",
  spec: "Sauvetage-déblaiement",
  skills: ["Cynotechnie"],
  phone: "",
  status: "available",
  note: "",
  createdAt: at,
  updatedAt: at,
  engagement: null,
  ...over,
});
const stock = (over: Partial<StockEntry> = {}): StockEntry => ({
  id: "EQ-1",
  desig: "Tente familiale",
  cat: "Abri",
  cond: "bon",
  unitId: "U2",
  unitName: "Parc Agadir",
  stock: 40,
  threshold: 10,
  engaged: 0,
  ...over,
});

describe("registres — recherche", () => {
  it("libre : disponible et sans engagement", () => {
    expect(isFree(person())).toBe(true);
    expect(isFree(person({ status: "rest" }))).toBe(false);
  });

  it("cherche plusieurs mots, sans accents, dans l'entité et les compétences", () => {
    const list = [person(), person({ id: "PE-2", nom: "S. Idrissi", category: "medical", skills: ["Réanimation"], holderName: "CHU Agadir" })];
    expect(filterPeople(list, { ...NO_PEOPLE_FILTER, q: "reanimation agadir" }).map((p) => p.id)).toEqual(["PE-2"]);
    expect(filterPeople(list, { ...NO_PEOPLE_FILTER, category: "rescue" }).map((p) => p.id)).toEqual(["PE-1"]);
  });

  it("propose des suggestions à partir de deux lettres", () => {
    expect(suggestPeople([person()], "c")).toEqual([]);
    expect(suggestPeople([person()], "cyno").some((s) => s.kind === "skill" && s.value === "Cynotechnie")).toBe(true);
  });

  it("une compétence rare : peu de personnes libres la tiennent", () => {
    const list = [person(), person({ id: "PE-2", status: "rest" }), person({ id: "PE-3", skills: ["NRBC"] })];
    const rare = scarceSkills(list, 2);
    expect(rare.map((s) => s.skill)).toContain("NRBC");
  });
});

describe("registres — engager et libérer", () => {
  it("un lot demande un incident et des quantités dans le stock", () => {
    const pick = pickOfStock(stock(), 5);
    expect(assignProblem("", [pick])).toBe("incident");
    expect(assignProblem("INC-1", [])).toBe("empty");
    expect(assignProblem("INC-1", [{ ...pick, qty: 41 }])).toBe("qty");
    expect(assignProblem("INC-1", [pick])).toBeNull();
    expect(assignBody("INC-1", "  Renfort   nord ", [pick])).toEqual({ incidentId: "INC-1", mission: "Renfort nord", items: [{ kind: "stock", id: "EQ-1", qty: 5 }] });
  });

  it("la libération rend tout disponible et tout le matériel par défaut, bornée à ce qui est parti", () => {
    const targets: ReleaseTarget[] = [
      { id: "AF-1", kind: "person", label: "K. Naciri", detail: "", incidentLabel: "Séisme", qty: 1 },
      { id: "AF-2", kind: "stock", label: "Tente", detail: "", incidentLabel: "Séisme", qty: 10 },
    ];
    expect(defaultReleaseChoice(targets[1])).toEqual({ returned: 10 });
    expect(releaseBody(targets, {}, "")).toEqual({ items: [{ id: "AF-1", back: "available" }, { id: "AF-2", returned: 10 }] });
    expect(releaseBody(targets, { "AF-1": { back: "rest" }, "AF-2": { returned: 50 } }, " Fin ")).toEqual({
      items: [{ id: "AF-1", back: "rest" }, { id: "AF-2", returned: 10 }],
      note: "Fin",
    });
  });
});
