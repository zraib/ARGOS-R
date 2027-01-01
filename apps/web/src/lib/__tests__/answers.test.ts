import { describe, expect, it } from "vitest";
import { answersLabel, convoyDraft, depotsNear, fromNeed, hospitalsNear, orientedFor, peopleIn, unitsFor, waysFor } from "@/lib/answers";
import { recommend } from "@/lib/reco";
import type { StockEntry } from "@/lib/registres";
import { fleetFor, movementProblem, needConvoyBody, type FleetVehicle } from "@/lib/transport";
import type { FieldHospital, Hospital, Unit } from "@/lib/types";

// ============================================================================
// Ce qui peut répondre à une demande (ADR 0094) : pas toujours une unité, et
// jamais une unité déjà employée comme « la mieux placée ».
// ============================================================================

const AMIZMIZ: [number, number] = [-8.23, 31.22];
const MARRAKECH: [number, number] = [-8.01, 31.63];
const RABAT: [number, number] = [-6.84, 34.02];

const unite = (id: string, over: Partial<Unit> = {}): Unit =>
  ({ id, nom: `Unité ${id}`, ville: "Marrakech", cmdt: "", eff: 100, dispo: "ready", readiness: 90, capabilities: ["logistique", "eau"], corps: "far", x: 0, y: 0, ll: MARRAKECH, ...over }) as Unit;
const ligne = (id: string, unitId: string, desig: string, cat: string, over: Partial<StockEntry> = {}): StockEntry =>
  ({ id, unitId, unitName: "", desig, cat, cond: "ok", stock: 100, threshold: 10, engaged: 0, ...over });

describe("les unités", () => {
  const ask = { target: AMIZMIZ, type: "earthquake", label: "Eau", caps: ["logistique" as const, "eau" as const] };
  const tri = (units: Unit[], on: Partial<Parameters<typeof unitsFor>[1]> = {}) =>
    unitsFor(recommend(ask, units), { serving: new Set(), employed: new Set(), assigns: () => true, ...on });

  it("la mieux placée est une unité libre, même plus lointaine qu'une unité employée", () => {
    const found = tri([unite("U1", { ll: AMIZMIZ, dispo: "deployed" }), unite("U2"), unite("U3", { ll: AMIZMIZ })], { employed: new Set(["U3"]) });
    expect(found.best?.unit.id).toBe("U2");
    expect(found.busy.map((s) => s.unit.id).sort()).toEqual(["U1", "U3"]);
  });

  it("aucune ne sait faire : on ne désigne personne", () => {
    expect(tri([unite("U1", { capabilities: ["genie"] })]).best).toBeNull();
  });

  it("celles qu'un autre affecte se lisent à part, celles de l'opération aussi", () => {
    const found = tri([unite("U1"), unite("U2", { corps: "pc" }), unite("U3", { dispo: "deployed" })], { assigns: (u) => u.corps !== "pc", serving: new Set(["U3"]) });
    expect([found.free, found.others, found.serving, found.busy].map((l) => l.map((s) => s.unit.id))).toEqual([["U1"], ["U2"], ["U3"], []]);
  });
});

describe("les hôpitaux", () => {
  const hopital = (id: string, over: Partial<Hospital>): Hospital => ({ id, nom: id, ville: "", kind: "civ", lits: 100, occ: 40, rea: 10, reaOcc: 4, staff: 0, amb: 0, heli: 0, x: 0, y: 0, ll: MARRAKECH, reportedAt: "2026-12-15T08:00:00.000Z", ...over });
  it("du plus proche au plus lointain, ceux qui n'ont rien déclaré après, aucun plein", () => {
    const fixed = [hopital("loin", { ll: RABAT }), hopital("plein", { occ: 100 }), hopital("muet", { reportedAt: undefined, ll: AMIZMIZ }), hopital("proche", { reserved: 10 })];
    const tente = { id: "FH-1", hid: "loin", nom: "Campagne", kind: "mil_field", cap: 50, occ: 20, reserved: 5, short: 0, statut: "op", ll: AMIZMIZ, specialties: [], deployedAt: "", reportedAt: "" } as FieldHospital;
    const list = hospitalsNear(AMIZMIZ, fixed, [tente]);
    expect(list.map((h) => [h.id, h.free])).toEqual([["FH-1", 25], ["proche", 50], ["loin", 60], ["muet", null]]);
    // L'hôpital qui demande à évacuer n'est pas sa propre destination.
    expect(hospitalsNear(AMIZMIZ, fixed, [tente], "FH-1").map((h) => h.id)).not.toContain("FH-1");
    // Un hôpital de campagne évacue vers un hôpital fixe, même plus lointain qu'un autre hôpital de campagne.
    const autre = { ...tente, id: "FH-2", nom: "Campagne 2" };
    expect(hospitalsNear(AMIZMIZ, fixed, [tente, autre], "FH-1").map((h) => h.id)).toEqual(["proche", "loin", "FH-2", "muet"]);
  });
});

describe("les dépôts", () => {
  const units = [unite("U1", { ll: RABAT }), unite("U2"), unite("U3")];
  const stock = [
    ligne("EQ-1", "U1", "Eau en bouteilles, pack de 9 L", "Eau"),
    ligne("EQ-2", "U2", "Radio tactique", "Transmissions"),
    ligne("EQ-3", "U1", "Couverture", "Campement"),
    ligne("EQ-4", "U3", "Citerne souple", "Eau", { cond: "repair" }),
  ];
  it("celui qui a ce qui est demandé passe avant le plus proche, l'article demandé en tête", () => {
    const list = depotsNear(AMIZMIZ, stock, units, { kind: "logistics", label: "Eau potable, 2 000 L" });
    expect(list.map((d) => [d.unit.id, d.matches, d.lines.map((l) => l.id)])).toEqual([["U1", 1, ["EQ-1", "EQ-3"]], ["U2", 0, ["EQ-2"]]]);
  });
  it("pour un abri, une radio ne sert à rien : le dépôt qui n'a que cela n'est pas proposé", () => {
    expect(depotsNear(AMIZMIZ, stock, units, { kind: "shelter", label: "Places pour 40 personnes" }).map((d) => d.unit.id)).toEqual(["U1"]);
  });
  it("une demande se lit mot pour mot, ou par la catégorie où le dépôt la range", () => {
    const tente = { desig: "Tente familiale 6 places", cat: "Campement" };
    expect([["Tentes", tente], ["40 repas chauds", { desig: "Ration de 24 h", cat: "Vivres" }], ["Groupes électrogènes", { desig: "Groupe électrogène 8 kVA", cat: "Énergie" }], ["Évacuation pour 6 blessés", tente]].map(([l, x]) => answersLabel(x as never, l as string))).toEqual([true, true, true, false]);
    // « Groupe » et le lieu après le tiret ne disent pas ce qu'on demande.
    expect(answersLabel({ desig: "Groupe froid mortuaire", cat: "Sanitaire" }, "Groupes électrogènes — PC Amizmiz")).toBe(false);
    expect(answersLabel(tente, "Eau potable — abris d'Amizmiz")).toBe(false);
  });
});

describe("le convoi", () => {
  const need = { id: "REQ-1", kind: "logistics" as const, label: "Eau potable", incidentId: "INC-1", target: AMIZMIZ, entity: { kind: "shelter" as const, id: "AB-01", name: "Abri Talat" } };
  const op = { id: "INC-1", titre: "Séisme Al Haouz", ll: AMIZMIZ };
  it("part du dépôt vers celui qui demande, déjà rempli ; il ne reste qu'à dire la durée et le chargement", () => {
    const d = convoyDraft(need, op, { depot: unite("U17", { nom: "Escadron du Train" }) });
    expect([d.origin.label, d.destination.label, d.kind, d.label]).toEqual(["Escadron du Train", "Abri Talat", "supply", "Eau potable"]);
    expect(movementProblem(d)).toBe("duration");
    const body = needConvoyBody({ ...d, minutes: "55", stock: { "EQ-1": 40, "EQ-3": 0 } }, true);
    // L'opération vient de la demande ; un article laissé à zéro n'est pas pris.
    expect(body).toMatchObject({ stock: [{ id: "EQ-1", qty: 40 }], depart: true, durationMin: 55 });
    expect(body).not.toHaveProperty("incidentId");
  });
  it("une évacuation part du lieu du besoin vers l'hôpital", () => {
    const d = convoyDraft({ ...need, kind: "evac", entity: undefined }, op, { hospital: { name: "Avicenne", ll: MARRAKECH } });
    expect([d.origin.label, d.destination.label, d.kind]).toEqual(["Séisme Al Haouz", "Avicenne", "medevac"]);
  });
  it("les ambulances en tête d'une évacuation, sinon les véhicules du dépôt", () => {
    const v = (id: string, kind: string, unitId: string): FleetVehicle => ({ id, plate: id, kind, model: "", status: "available", holderKind: "unit", unitId, unitName: "" });
    const fleet = [v("camion", "truck", "U1"), v("ambulance", "ambulance", "U2"), v("citerne", "tanker", "U17")];
    expect(fleetFor(fleet, "medevac").map((x) => x.id)[0]).toBe("ambulance");
    expect(fleetFor(fleet, "supply", "U17").map((x) => x.id)[0]).toBe("citerne");
  });
});

describe("les places d'abri", () => {
  it("un groupe partagé entre deux abris se retrouve par le numéro de la demande", () => {
    const need = { id: "REQ-1", label: "Places pour 100 personnes", entity: undefined };
    const a = (from: string, people: number, over = {}) => ({ from, shelterName: "Abri A", people, received: 0, awaited: people, ...over });
    const list = [a(fromNeed(need), 60), a("REQ-12 · autre", 30), a(fromNeed(need), 20, { shelterName: "Abri B", received: 5, awaited: 0 })];
    expect(orientedFor("REQ-1", list)).toEqual({ people: 65, where: [{ name: "Abri A", people: 60 }, { name: "Abri B", people: 5 }] });
  });
  it("combien ils sont, quand la demande le dit", () => {
    expect(["Places pour 1 200 personnes", "Un abri de plus"].map(peopleIn)).toEqual([1200, null]);
  });
});

it("à chaque nature de besoin, le plus direct d'abord", () => {
  expect((["logistics", "evac", "shelter", "medical", "unit"] as const).map((k) => waysFor(k)[0])).toEqual(["depot", "hospital", "shelter", "unit", "unit"]);
  // Pour un abri, des tentes se prennent au dépôt ; des places se trouvent dans un autre abri.
  expect(["Renfort tentes & vivres — abris Talat", "Places pour 40 personnes", "Un abri de plus"].map((l) => waysFor("shelter", l)[0])).toEqual(["depot", "shelter", "shelter"]);
});
