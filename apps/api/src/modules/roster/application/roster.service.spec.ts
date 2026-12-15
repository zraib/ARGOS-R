import { RosterService, type RosterReader } from "@/modules/roster/application/roster.service";
import { RosterNotFoundError, RosterValidationError, emptyRosterState, type RosterState } from "@/modules/roster/domain/roster";
import { demoRosterState, withoutDemo } from "@/modules/roster/infrastructure/demo-roster";
import type { RosterStore, RosterUnit } from "@/modules/roster/ports/roster.ports";

const UNITS: RosterUnit[] = [
  { id: "U2", name: "3e Bataillon du Génie", declared: 365 },
  { id: "U4", name: "2e Groupe Logistique", declared: 290 },
  { id: "U1", name: "1er Groupement d'Intervention", declared: 420 },
];

function setup(initial: RosterState = emptyRosterState()) {
  const saved: RosterState[] = [];
  const events: string[][] = [];
  const store: RosterStore = { load: () => initial, save: (s) => saved.push(s) };
  const service = new RosterService(
    store,
    { nameOf: (u) => (u === "cv.alaoui" ? "Cdt. H. Alaoui" : "") },
    { find: (id) => UNITS.find((u) => u.id === id), list: () => UNITS },
    { changed: (ids) => events.push(ids) },
    { now: () => new Date("2026-12-15T08:00:00.000Z") },
  );
  return { service, saved, events };
}

const reader = (over: Partial<RosterReader> = {}): RosterReader => ({ username: "cv.alaoui", canAdd: true, canEdit: true, canRemove: false, ...over });

describe("RosterService", () => {
  it("sert la liste d'une unité avec son effectif déclaré, les unités de la station et ce que le compte peut faire", () => {
    const { service } = setup();
    const view = service.members("U2", reader());
    expect(view).toMatchObject({ unitId: "U2", unitName: "3e Bataillon du Génie", declared: 365, members: [], canAdd: true, canEdit: true, canRemove: false });
    expect(view.units.map((u) => u.unitId)).toEqual(["U1", "U4", "U2"]);
    expect(() => service.members("U9", reader())).toThrow(RosterNotFoundError);
    expect(() => service.vehicles("U9", reader())).toThrow(RosterNotFoundError);
  });

  it("inscrit au nom du compte, à l'heure du serveur ; enregistre et prévient l'unité", () => {
    const { service, saved, events } = setup();
    const view = service.addMember("U2", { matricule: "mle-1", nom: "R. Rahmouni", unitId: "U4" }, reader());
    expect(view.members).toHaveLength(1);
    // Une inscription se fait dans l'unité de la route, quoi que dise la saisie.
    expect(view.members[0]).toMatchObject({ matricule: "MLE-1", unitId: "U2", createdAt: "2026-12-15T08:00:00.000Z" });
    expect(view.members[0].history[0]).toMatchObject({ by: "cv.alaoui", byName: "Cdt. H. Alaoui" });
    expect(saved).toHaveLength(1);
    expect(events).toEqual([["U2"]]);
  });

  it("une mutation prévient les deux unités ; la personne quitte l'une pour l'autre", () => {
    const { service, events } = setup();
    service.addMember("U2", { matricule: "M-1", nom: "A" }, reader());
    const after = service.updateMember("U2", "PE-1", { unitId: "U4" }, reader());
    expect(after.members).toEqual([]);
    expect(service.members("U4", reader()).members[0].history.at(-1)).toMatchObject({ kind: "transferred", fromName: "3e Bataillon du Génie", toName: "2e Groupe Logistique" });
    expect(events.at(-1)).toEqual(["U2", "U4"]);
  });

  it("une fiche d'une autre unité est introuvable par ce chemin ; une modification vide est refusée, une modification sans effet n'écrit rien", () => {
    const { service, saved } = setup();
    service.addMember("U2", { matricule: "M-1", nom: "A" }, reader());
    expect(() => service.updateMember("U4", "PE-1", { nom: "B" }, reader())).toThrow(RosterNotFoundError);
    expect(() => service.removeMember("U4", "PE-1", reader())).toThrow(RosterNotFoundError);
    expect(() => service.updateMember("U2", "PE-1", {}, reader())).toThrow(RosterValidationError);
    service.updateMember("U2", "PE-1", { nom: "A" }, reader());
    expect(saved).toHaveLength(1);
    service.removeMember("U2", "PE-1", reader());
    expect(service.members("U2", reader()).members).toEqual([]);
  });

  it("le parc de véhicules suit les mêmes règles", () => {
    const { service, events } = setup();
    service.addVehicle("U2", { plate: "21-1", kind: "truck" }, reader());
    service.updateVehicle("U2", "VH-1", { status: "engaged" }, reader());
    expect(service.vehicles("U2", reader()).vehicles[0]).toMatchObject({ status: "engaged" });
    expect(() => service.updateVehicle("U4", "VH-1", { status: "available" }, reader())).toThrow(RosterNotFoundError);
    service.updateVehicle("U2", "VH-1", { unitId: "U1" }, reader());
    expect(service.vehicles("U1", reader()).vehicles).toHaveLength(1);
    service.removeVehicle("U1", "VH-1", reader());
    expect(service.vehicles("U1", reader()).vehicles).toEqual([]);
    expect(events.at(-2)).toEqual(["U2", "U1"]);
  });

  it("sert les fiches de démonstration sans leur marqueur, et ne compte que les fiches des opérateurs pour garder une unité", () => {
    const { service } = setup(demoRosterState(new Date("2026-12-15T12:00:00.000Z")));
    const view = service.members("U2", reader());
    expect(view.members.map((m) => m.matricule)).toEqual(["MLE-20604", "MLE-20560", "MLE-20958"]);
    expect(view.members.every((m) => !("seeded" in m))).toBe(true);
    expect(service.usesUnit("U2")).toBe(false);
    service.addVehicle("U2", { plate: "99-1", kind: "light" }, reader());
    expect(service.usesUnit("U2")).toBe(true);
    expect(service.usesUnit("U4")).toBe(false);
  });

  it("la démonstration : chaque personne et chaque véhicule une fois, rien dans le futur, tout retiré sans elle", () => {
    const now = new Date("2026-12-15T12:00:00.000Z");
    const demo = demoRosterState(now);
    expect(demo.members).toHaveLength(14);
    expect(demo.vehicles).toHaveLength(15);
    expect(new Set(demo.members.map((m) => m.matricule)).size).toBe(14);
    expect(new Set(demo.vehicles.map((v) => v.plate)).size).toBe(15);
    const dates = [...demo.members, ...demo.vehicles].flatMap((c) => c.history.map((e) => Date.parse(e.at)));
    expect(Math.max(...dates)).toBeLessThanOrEqual(now.getTime());
    // Une fiche engagée ou déployée l'a été, à son historique.
    for (const c of [...demo.members, ...demo.vehicles]) {
      if (c.status === "deployed" || c.status === "engaged") expect(c.history.at(-1)).toMatchObject({ kind: "status", to: c.status });
    }
    expect(withoutDemo(demo)).toEqual({ state: { ...demo, members: [], vehicles: [] }, removed: { members: 14, vehicles: 15 } });
  });
});
