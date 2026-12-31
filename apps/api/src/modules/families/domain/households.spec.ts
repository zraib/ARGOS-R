import {
  announcedTo,
  change,
  depart,
  emptyHouseholds,
  FamilyConflictError,
  FamilyValidationError,
  find,
  register,
  registeredIn,
  restoreHouseholds,
} from "@/modules/families/domain/households";

const BY = { by: "r.tahiri", byName: "R. Tahiri" };
const T0 = "2026-12-31T08:00:00.000Z";
const T1 = "2026-12-31T09:00:00.000Z";

const one = (input = { head: "  Hassan   Amghar ", people: 5, needs: ["infant", "inconnu"] }) => register(emptyHouseholds(), "AB-01", input, undefined, BY, T0);

describe("Familles d'un abri", () => {
  it("inscrit le chef de famille, le nombre de personnes et les besoins connus", () => {
    const { state, family } = one();
    expect(family).toMatchObject({ id: "FA-0001", shelterId: "AB-01", head: "Hassan Amghar", people: 5, needs: ["infant"], arrivedAt: T0, by: "r.tahiri" });
    expect(registeredIn(state, "AB-01")).toBe(5);
    expect(registeredIn(state, "AB-02")).toBe(0);
  });

  it("refuse une famille sans nom ou sans personne", () => {
    expect(() => one({ head: " ", people: 3, needs: [] })).toThrow(FamilyValidationError);
    for (const people of [0, 1.5, 41]) expect(() => one({ head: "Amghar", people, needs: [] })).toThrow(FamilyValidationError);
  });

  it("corrige une fiche sans toucher au reste, et retire la marque de démonstration", () => {
    const { state, family } = one();
    const next = change(state, { ...family, seeded: true, note: "Insuline" }, { people: 6 }, T1).family;
    expect(next).toMatchObject({ head: "Hassan Amghar", people: 6, needs: ["infant"], note: "Insuline", updatedAt: T1 });
    expect(next.seeded).toBeUndefined();
    expect(change(state, next, { note: " " }, T1).family.note).toBeUndefined();
  });

  it("une famille qui change d'abri est annoncée, puis reçue une seule fois", () => {
    const { state, family } = one();
    const left = depart(state, family, { to: "shelter", shelterId: "AB-03" }, BY, T1).state;
    expect(registeredIn(left, "AB-01")).toBe(0);
    // Ni ici ni là-bas tant que personne ne l'a reçue : on sait qu'elle est attendue.
    expect(registeredIn(left, "AB-03")).toBe(0);
    expect(announcedTo(left, "AB-03").map((h) => h.id)).toEqual(["FA-0001"]);

    const got = register(left, "AB-03", { head: "Hassan Amghar", people: 5 }, "FA-0001", BY, T1);
    expect(got.family).toMatchObject({ id: "FA-0002", fromId: "FA-0001" });
    expect(find(got.state, "AB-01", "FA-0001").left?.receivedAs).toBe("FA-0002");
    expect(announcedTo(got.state, "AB-03")).toEqual([]);
    expect(() => register(got.state, "AB-03", { head: "Hassan Amghar", people: 5 }, "FA-0001", BY, T1)).toThrow(FamilyConflictError);
  });

  it("un départ dit où : sans cela, un proche ne la retrouverait pas", () => {
    const { state, family } = one();
    expect(() => depart(state, family, { to: "shelter" }, BY, T1)).toThrow(FamilyValidationError);
    expect(() => depart(state, family, { to: "shelter", shelterId: "AB-01" }, BY, T1)).toThrow(FamilyValidationError);
    expect(() => depart(state, family, { to: "hospital" }, BY, T1)).toThrow(FamilyValidationError);
    const gone = depart(state, family, { to: "home" }, BY, T1);
    expect(gone.family.left).toMatchObject({ to: "home", at: T1, by: "r.tahiri" });
    expect(() => depart(gone.state, gone.family, { to: "home" }, BY, T1)).toThrow(FamilyConflictError);
    expect(() => change(gone.state, gone.family, { people: 2 }, T1)).toThrow(FamilyConflictError);
  });

  it("relit un registre abîmé sans perdre la suite des numéros", () => {
    const { family } = one();
    const back = restoreHouseholds({ items: [{ ...family, id: "FA-0012" }, null, { id: 3 }], seq: 4 });
    expect(back.items).toHaveLength(1);
    expect(back.seq).toBe(12);
    expect(restoreHouseholds(null)).toEqual({ items: [], seq: 0 });
  });
});
