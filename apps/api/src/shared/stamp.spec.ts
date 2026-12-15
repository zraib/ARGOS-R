import { declaredMs, stamp } from "@/shared/stamp";

describe("stamp", () => {
  it("donne l'instant exact et l'heure du serveur", () => {
    const d = new Date(2026, 11, 13, 7, 5);
    expect(stamp(d)).toEqual({ at: d.toISOString(), time: "07:05" });
  });
});

describe("declaredMs", () => {
  it("lit la date de déclaration avant l'heure saisie", () => {
    expect(declaredMs({ createdAt: "2026-12-13T07:12:00.000Z", time: "07:12" })).toBe(Date.parse("2026-12-13T07:12:00.000Z"));
    expect(declaredMs({ time: "2026-12-13T07:12:00Z" })).toBe(Date.parse("2026-12-13T07:12:00Z"));
  });

  it("n'invente pas de jour pour une heure seule ni pour une étiquette", () => {
    expect(declaredMs({ time: "07:12" })).toBeNull();
    expect(declaredMs({ time: "J-1" })).toBeNull();
    expect(declaredMs({ createdAt: "", time: "" })).toBeNull();
  });
});
