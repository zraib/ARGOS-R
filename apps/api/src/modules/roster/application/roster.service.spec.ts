import { RosterService, type RosterReader } from "@/modules/roster/application/roster.service";
import { RosterConflictError, RosterNotFoundError, RosterValidationError, emptyRosterState, type CardEngagement, type HolderKind, type RosterState } from "@/modules/roster/domain/roster";
import { ROSTER_DEMO_VERSION, demoRosterState, topUpDemo, withoutDemo } from "@/modules/roster/infrastructure/demo-roster";
import type { RosterHolder, RosterStore } from "@/modules/roster/ports/roster.ports";

const HOLDERS: RosterHolder[] = [
  { kind: "unit", id: "U2", name: "3e Bataillon du Génie", declared: 365, city: "Marrakech" },
  { kind: "unit", id: "U4", name: "2e Groupe Logistique", declared: 290, city: "Agadir" },
  { kind: "unit", id: "U1", name: "1er Groupement d'Intervention", declared: 420, city: "Rabat" },
  { kind: "hospital", id: "H4", name: "CHP Al Haouz", declared: 180, city: "Tahannaout" },
  { kind: "hospital", id: "H5", name: "CHP Taroudant", declared: 150, city: "Taroudant" },
  { kind: "shelter", id: "AB-01", name: "Abri Amizmiz", declared: 12, city: "Amizmiz" },
  { kind: "morgue", id: "M2", name: "Morgue CHU Marrakech", declared: 8, city: "Marrakech" },
];

function setup(initial: RosterState = emptyRosterState()) {
  const saved: RosterState[] = [];
  const events: string[][] = [];
  const store: RosterStore = { load: () => initial, save: (s) => saved.push(s) };
  const service = new RosterService(
    store,
    { nameOf: (u) => (u === "cv.alaoui" ? "Cdt. H. Alaoui" : "") },
    { find: (kind, id) => HOLDERS.find((h) => h.kind === kind && h.id === id), list: (kind?: HolderKind) => HOLDERS.filter((h) => !kind || h.kind === kind) },
    { changed: (ids) => events.push(ids) },
    { now: () => new Date("2026-12-15T08:00:00.000Z") },
  );
  return { service, saved, events };
}

const reader = (over: Partial<RosterReader> = {}): RosterReader => ({ username: "cv.alaoui", canAdd: true, canEdit: true, canRemove: false, ...over });
const engagement = (n: number): CardEngagement => ({
  engagementId: `AF-${n}`,
  incidentId: "INC-2616",
  incidentLabel: "INC-2616 · Séisme Al Haouz",
  mission: "Renfort",
  since: "2026-12-15T08:00:00.000Z",
  by: "op.benali",
  byName: "Cdt. Benali",
});

describe("RosterService — listes et parcs d'une entité", () => {
  it("sert la liste d'une unité avec son effectif déclaré, les entités de même nature et ce que le compte peut faire", () => {
    const { service } = setup();
    const view = service.members("unit", "U2", reader());
    expect(view).toMatchObject({ holderKind: "unit", holderId: "U2", holderName: "3e Bataillon du Génie", declared: 365, members: [], canAdd: true, canEdit: true, canRemove: false });
    expect(view.holders.map((u) => u.id)).toEqual(["U1", "U4", "U2"]);
    expect(() => service.members("unit", "U9", reader())).toThrow(RosterNotFoundError);
    expect(() => service.vehicles("unit", "U9", reader())).toThrow(RosterNotFoundError);
    // Une unité n'est pas un hôpital.
    expect(() => service.members("hospital", "U2", reader())).toThrow(RosterNotFoundError);
  });

  it("inscrit au nom du compte, à l'heure du serveur, dans l'entité de la route ; enregistre et prévient l'entité", () => {
    const { service, saved, events } = setup();
    const view = service.addMember("unit", "U2", { matricule: "mle-1", nom: "R. Rahmouni", holderId: "U4" }, reader());
    expect(view.members).toHaveLength(1);
    expect(view.members[0]).toMatchObject({ matricule: "MLE-1", holderKind: "unit", holderId: "U2", createdAt: "2026-12-15T08:00:00.000Z" });
    expect(view.members[0].history[0]).toMatchObject({ by: "cv.alaoui", byName: "Cdt. H. Alaoui" });
    expect(saved).toHaveLength(1);
    expect(events).toEqual([["U2"]]);
  });

  it("tient aussi le personnel des hôpitaux, des abris et des morgues", () => {
    const { service } = setup();
    expect(service.addMember("hospital", "H4", { matricule: "H-1", nom: "Dr S. Idrissi", category: "medical", spec: "Réanimation", skills: ["Intubation"] }, reader()).members[0]).toMatchObject({
      holderKind: "hospital",
      category: "medical",
      skills: ["Intubation"],
    });
    expect(service.addMember("shelter", "AB-01", { matricule: "S-1", nom: "N. Ouali" }, reader()).members[0].category).toBe("support");
    expect(service.addVehicle("morgue", "M2", { plate: "ML-1", kind: "truck" }, reader()).vehicles[0]).toMatchObject({ holderKind: "morgue", holderId: "M2" });
    expect(service.heldBy("hospital", "H4")).toEqual({ members: 1, vehicles: 0 });
    expect(service.usesHolder("morgue", "M2")).toBe(true);
    expect(service.usesHolder("hospital", "H5")).toBe(false);
  });

  it("une mutation prévient les deux entités ; la personne quitte l'une pour l'autre", () => {
    const { service, events } = setup();
    service.addMember("hospital", "H4", { matricule: "M-1", nom: "A" }, reader());
    const after = service.updateMember("hospital", "H4", "PE-1", { holderId: "H5" }, reader());
    expect(after.members).toEqual([]);
    expect(service.members("hospital", "H5", reader()).members[0].history.at(-1)).toMatchObject({ kind: "transferred", fromName: "CHP Al Haouz", toName: "CHP Taroudant" });
    expect(events.at(-1)).toEqual(["H4", "H5"]);
  });

  it("une fiche d'une autre entité est introuvable par ce chemin ; une modification vide est refusée, une modification sans effet n'écrit rien", () => {
    const { service, saved } = setup();
    service.addMember("unit", "U2", { matricule: "M-1", nom: "A" }, reader());
    expect(() => service.updateMember("unit", "U4", "PE-1", { nom: "B" }, reader())).toThrow(RosterNotFoundError);
    expect(() => service.removeMember("unit", "U4", "PE-1", reader())).toThrow(RosterNotFoundError);
    expect(() => service.updateMember("unit", "U2", "PE-1", {}, reader())).toThrow(RosterValidationError);
    service.updateMember("unit", "U2", "PE-1", { nom: "A" }, reader());
    expect(saved).toHaveLength(1);
    service.removeMember("unit", "U2", "PE-1", reader());
    expect(service.members("unit", "U2", reader()).members).toEqual([]);
  });

  it("le parc de véhicules suit les mêmes règles", () => {
    const { service, events } = setup();
    service.addVehicle("unit", "U2", { plate: "21-1", kind: "truck" }, reader());
    service.updateVehicle("unit", "U2", "VH-1", { status: "maintenance" }, reader());
    expect(service.vehicles("unit", "U2", reader()).vehicles[0]).toMatchObject({ status: "maintenance" });
    expect(() => service.updateVehicle("unit", "U4", "VH-1", { status: "available" }, reader())).toThrow(RosterNotFoundError);
    service.updateVehicle("unit", "U2", "VH-1", { holderId: "U1" }, reader());
    expect(service.vehicles("unit", "U1", reader()).vehicles).toHaveLength(1);
    service.removeVehicle("unit", "U1", "VH-1", reader());
    expect(service.vehicles("unit", "U1", reader()).vehicles).toEqual([]);
    expect(events.at(-2)).toEqual(["U2", "U1"]);
  });
});

describe("RosterService — lecture de toute la station et engagements", () => {
  it("sert toutes les personnes (ou celles d'une entité) sans historique, avec le nom et la ville de leur entité", () => {
    const { service } = setup();
    service.addMember("unit", "U2", { matricule: "M-1", nom: "Zeroual" }, reader());
    service.addMember("hospital", "H4", { matricule: "M-2", nom: "Amrani" }, reader());
    const all = service.people();
    expect(all.map((p) => p.nom)).toEqual(["Amrani", "Zeroual"]);
    expect(all[0]).toMatchObject({ holderName: "CHP Al Haouz", holderCity: "Tahannaout" });
    expect(all[0]).not.toHaveProperty("history");
    expect(service.people({ kind: "unit", id: "U2" }).map((p) => p.nom)).toEqual(["Zeroual"]);
    expect(service.person("PE-2")).toMatchObject({ nom: "Amrani", holderName: "CHP Al Haouz", history: [{ kind: "added" }] });
    expect(service.person("PE-9")).toBeUndefined();
  });

  it("engage, refuse ce qui ne peut pas partir, libère, et prévient les entités", () => {
    const { service, events } = setup();
    service.addMember("unit", "U2", { matricule: "M-1", nom: "Rahmouni", grade: "Adj.", fonction: "Sapeur", spec: "Sauvetage-déblaiement" }, reader());
    service.addVehicle("hospital", "H4", { plate: "SAN-1", kind: "ambulance", model: "Ambulance A" }, reader());
    expect(service.describe({ kind: "person", id: "PE-1" })).toEqual({ label: "Adj. Rahmouni", detail: "Sapeur · Sauvetage-déblaiement", holderKind: "unit", holderId: "U2", holderName: "3e Bataillon du Génie" });
    expect(service.refusal({ kind: "vehicle", id: "VH-9" })).toMatchObject({ missing: true });
    service.engage([{ kind: "person", id: "PE-1", engagement: engagement(1) }, { kind: "vehicle", id: "VH-1", engagement: engagement(2) }], "op.benali");
    expect(events.at(-1)).toEqual(["U2", "H4"]);
    expect(service.refusal({ kind: "person", id: "PE-1" })).toMatchObject({ missing: false });
    expect(() => service.engage([{ kind: "person", id: "PE-1", engagement: engagement(3) }], "op.benali")).toThrow(RosterConflictError);
    expect(() => service.removeVehicle("hospital", "H4", "VH-1", reader())).toThrow(RosterConflictError);
    service.release({ kind: "vehicle", id: "VH-1" }, "AF-2", "maintenance", "op.benali");
    expect(service.vehicle("VH-1")).toMatchObject({ status: "maintenance", engagement: null });
    expect(service.allVehicles()[0]).toMatchObject({ plate: "SAN-1", holderName: "CHP Al Haouz" });
  });

  it("la flotte lue par les mouvements de transport nomme l'entité de chaque véhicule", () => {
    const { service } = setup();
    service.addVehicle("shelter", "AB-01", { plate: "EN-1", kind: "bus", model: "Autocar" }, reader());
    expect(service.fleet()).toEqual([{ id: "VH-1", plate: "EN-1", kind: "bus", model: "Autocar", status: "available", holderKind: "shelter", unitId: "AB-01", unitName: "Abri Amizmiz" }]);
    expect(service.findVehicle("VH-1")?.unitName).toBe("Abri Amizmiz");
  });
});

describe("RosterService — démonstration", () => {
  const now = new Date("2026-12-15T12:00:00.000Z");

  it("sert les fiches de démonstration sans leur marqueur, et ne compte que les fiches des opérateurs pour garder une entité", () => {
    const { service } = setup(demoRosterState(now));
    const view = service.members("unit", "U2", reader());
    expect(view.members.length).toBeGreaterThan(0);
    expect(view.members.every((m) => !("seeded" in m))).toBe(true);
    expect(service.usesHolder("unit", "U2")).toBe(false);
    service.addVehicle("unit", "U2", { plate: "99-1", kind: "light" }, reader());
    expect(service.usesHolder("unit", "U2")).toBe(true);
    expect(service.usesHolder("unit", "U4")).toBe(false);
  });

  it("chaque personne et chaque véhicule une fois, des cinq natures d'entité, rien dans le futur, tout retiré sans elle", () => {
    const demo = demoRosterState(now);
    expect(demo.demoVersion).toBe(ROSTER_DEMO_VERSION);
    expect(new Set(demo.members.map((m) => m.matricule)).size).toBe(demo.members.length);
    expect(new Set(demo.vehicles.map((v) => v.plate)).size).toBe(demo.vehicles.length);
    expect(new Set(demo.members.map((m) => m.holderKind))).toEqual(new Set(["unit", "hospital", "field_hospital", "shelter", "morgue"]));
    const dates = [...demo.members, ...demo.vehicles].flatMap((c) => c.history.map((e) => Date.parse(e.at)));
    expect(Math.max(...dates)).toBeLessThanOrEqual(now.getTime());
    // Une fiche engagée ou déployée l'a été, à son historique.
    for (const c of [...demo.members, ...demo.vehicles]) {
      if (c.status === "deployed" || c.status === "engaged") expect(c.history.at(-1)).toMatchObject({ kind: "status", to: c.status });
    }
    // Les numéros des véhicules d'avant (VH-1…VH-15) ne bougent pas : les convois de démonstration y renvoient.
    expect(demo.vehicles.slice(0, 15).map((v) => v.id)).toEqual(Array.from({ length: 15 }, (_, i) => `VH-${i + 1}`));
    expect(withoutDemo(demo)).toEqual({ state: { ...demo, members: [], vehicles: [] }, removed: { members: demo.members.length, vehicles: demo.vehicles.length } });
  });

  it("une station déjà semée (première version) reçoit la seconde sans doublon ni écrasement", () => {
    const v1 = { ...demoRosterState(now), demoVersion: 1 };
    const firstOnly: RosterState = {
      ...v1,
      members: v1.members.filter((m) => m.holderKind === "unit").slice(0, 14),
      vehicles: v1.vehicles.slice(0, 15),
      memberSeq: 14,
      vehicleSeq: 15,
    };
    // Un opérateur a pris entre-temps un matricule de la seconde version.
    const taken = demoRosterState(now).members.find((m) => m.holderKind === "hospital")!;
    const withOperator: RosterState = { ...firstOnly, members: [...firstOnly.members, { ...taken, id: "PE-15", seeded: undefined }], memberSeq: 15 };
    const topped = topUpDemo(withOperator, now);
    expect(topped.demoVersion).toBe(ROSTER_DEMO_VERSION);
    expect(topped.members.filter((m) => m.matricule === taken.matricule)).toHaveLength(1);
    expect(topped.members.find((m) => m.matricule === taken.matricule)?.id).toBe("PE-15");
    expect(new Set(topped.members.map((m) => m.id)).size).toBe(topped.members.length);
    expect(topUpDemo(topped, now)).toBe(topped);
  });
});
