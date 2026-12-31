import { EngagementsService, type EngagementsReader } from "@/modules/engagements/application/engagements.service";
import { EngagementConflictError, EngagementNotFoundError, emptyEngagementsState, type EngagementsState } from "@/modules/engagements/domain/engagements";
import { RosterCards } from "@/modules/engagements/infrastructure/adapters";
import type { EngagementStock, IncidentFacts, StockItem } from "@/modules/engagements/ports/engagements.ports";
import { RosterService } from "@/modules/roster/application/roster.service";
import { emptyRosterState, type HolderKind } from "@/modules/roster/domain/roster";
import type { RosterHolder } from "@/modules/roster/ports/roster.ports";

const HOLDERS: RosterHolder[] = [
  { kind: "unit", id: "U2", name: "3e Bataillon du Génie", declared: 365, city: "Marrakech" },
  { kind: "unit", id: "U4", name: "2e Groupe Logistique", declared: 290, city: "Agadir" },
  { kind: "hospital", id: "H4", name: "CHP Al Haouz", declared: 180, city: "Tahannaout" },
];
const INCIDENTS: IncidentFacts[] = [
  { id: "INC-2616", label: "INC-2616 · Séisme Al Haouz", open: true, type: "seisme", sev: "critical", region: "MS" },
  { id: "INC-2617", label: "INC-2617 · Crue Ourika", open: true, type: "crue", sev: "high", region: "MS" },
  { id: "INC-2500", label: "INC-2500 · Feu Tanger", open: false, type: "feu", sev: "medium", region: "TTA" },
];

function setup() {
  let now = new Date("2026-12-15T08:00:00.000Z");
  const clock = { now: () => now };
  const roster = new RosterService(
    { load: () => emptyRosterState(), save: () => undefined },
    { nameOf: () => "" },
    { find: (kind, id) => HOLDERS.find((h) => h.kind === kind && h.id === id), list: (kind?: HolderKind) => HOLDERS.filter((h) => !kind || h.kind === kind) },
    { changed: () => undefined },
    clock,
  );
  const w = { username: "cv.alaoui", canAdd: true, canEdit: true, canRemove: true };
  roster.addMember("unit", "U2", { matricule: "M-1", nom: "Rahmouni", grade: "Adj.", fonction: "Sapeur" }, w);
  roster.addMember("unit", "U2", { matricule: "M-2", nom: "Bennis", status: "rest" }, w);
  roster.addMember("hospital", "H4", { matricule: "H-1", nom: "Dr Idrissi", category: "medical", spec: "Urgences" }, w);
  roster.addVehicle("unit", "U2", { plate: "21-1", kind: "truck", model: "Camion 6x6" }, w);

  const items = new Map<string, StockItem>([["EQ-1", { id: "EQ-1", desig: "Tentes 6 places", cat: "Hébergement", cond: "bon", unitId: "U4", unitName: "2e Groupe Logistique", stock: 100, threshold: 20 }]]);
  const moves: string[] = [];
  const stock: EngagementStock = {
    find: (id) => items.get(id),
    list: () => [...items.values()],
    out: (id, qty, incidentId, note) => {
      items.get(id)!.stock -= qty;
      moves.push(`out ${id} ${qty} ${incidentId} ${note}`);
    },
    back: (id, qty, from) => {
      items.get(id)!.stock += qty;
      moves.push(`in ${id} ${qty} ${from}`);
    },
  };
  let saved: EngagementsState = emptyEngagementsState();
  let events = 0;
  const service = new EngagementsService(
    { load: () => emptyEngagementsState(), save: (s) => (saved = s) },
    { nameOf: (u) => (u === "op.benali" ? "Cdt. Benali" : "") },
    new RosterCards(roster),
    stock,
    { find: (id) => INCIDENTS.find((i) => i.id === id), open: () => INCIDENTS.filter((i) => i.open) },
    { changed: () => (events += 1) },
    clock,
  );
  return { service, roster, items, moves, saved: () => saved, events: () => events, advance: (h: number) => (now = new Date(now.getTime() + h * 3_600_000)) };
}

const reader = (over: Partial<EngagementsReader> = {}): EngagementsReader => ({ username: "op.benali", canAssign: true, canRelease: true, sees: () => true, seesHolder: () => true, mayNotEngage: () => null, ...over });

describe("EngagementsService — engager", () => {
  it("engage personnes, véhicules et matériel sur un incident ouvert ; fiches prises, stock sorti par le journal", () => {
    const { service, roster, items, moves, events } = setup();
    const board = service.assign({ incidentId: "INC-2616", mission: "Déblaiement Amizmiz", items: [{ kind: "person", id: "PE-1" }, { kind: "vehicle", id: "VH-1" }, { kind: "stock", id: "EQ-1", qty: 30 }] }, reader());
    expect(board.open.map((e) => [e.id, e.kind, e.label])).toEqual([
      ["AF-1", "person", "Adj. Rahmouni"],
      ["AF-2", "vehicle", "21-1"],
      ["AF-3", "stock", "Tentes 6 places"],
    ]);
    expect(board.last).toEqual(["AF-1", "AF-2", "AF-3"]);
    expect(board.open[0]).toMatchObject({ assignedByName: "Cdt. Benali", mission: "Déblaiement Amizmiz", hours: 0, relief: false, incidentOpen: true });
    expect(roster.person("PE-1")).toMatchObject({ status: "deployed", engagement: { engagementId: "AF-1", incidentId: "INC-2616" } });
    expect(roster.vehicle("VH-1")).toMatchObject({ status: "engaged" });
    expect(items.get("EQ-1")!.stock).toBe(70);
    expect(moves).toEqual(["out EQ-1 30 INC-2616 Engagement AF-3 · Déblaiement Amizmiz"]);
    expect(events()).toBe(1);
  });

  it("tout ou rien : une ressource prise, indisponible ou un stock insuffisant refuse le lot entier, raisons réunies", () => {
    const { service, roster, items } = setup();
    service.assign({ incidentId: "INC-2616", items: [{ kind: "person", id: "PE-1" }] }, reader());
    let error: Error | undefined;
    try {
      service.assign({ incidentId: "INC-2617", items: [{ kind: "person", id: "PE-1" }, { kind: "person", id: "PE-2" }, { kind: "vehicle", id: "VH-1" }, { kind: "stock", id: "EQ-1", qty: 500 }] }, reader());
    } catch (e) {
      error = e as Error;
    }
    expect(error).toBeInstanceOf(EngagementConflictError);
    expect(error!.message).toContain("INC-2616");
    expect(error!.message).toContain("Bennis");
    expect(error!.message).toContain("500 demandés, 100 en stock");
    // Rien n'a bougé : le véhicule libre l'est resté, le stock aussi.
    expect(roster.vehicle("VH-1")?.status).toBe("available");
    expect(items.get("EQ-1")!.stock).toBe(100);
    expect(service.board(reader()).open).toHaveLength(1);
  });

  it("un matériel à réparer ou hors service ne part pas, quel que soit son stock", () => {
    const { service, items } = setup();
    items.get("EQ-1")!.cond = "repair";
    expect(() => service.assign({ incidentId: "INC-2616", items: [{ kind: "stock", id: "EQ-1", qty: 1 }] }, reader())).toThrow(/à réparer/);
    items.get("EQ-1")!.cond = "oos";
    expect(() => service.assign({ incidentId: "INC-2616", items: [{ kind: "stock", id: "EQ-1", qty: 1 }] }, reader())).toThrow(/hors service/);
    expect(items.get("EQ-1")!.stock).toBe(100);
  });

  it("incident inconnu ou hors de portée : 404 ; incident clos : 409 ; ressource inconnue : 404", () => {
    const { service } = setup();
    const one = [{ kind: "person", id: "PE-1" }];
    expect(() => service.assign({ incidentId: "INC-9999", items: one }, reader())).toThrow(EngagementNotFoundError);
    expect(() => service.assign({ incidentId: "INC-2616", items: one }, reader({ sees: (id) => id !== "INC-2616" }))).toThrow(EngagementNotFoundError);
    expect(() => service.assign({ incidentId: "INC-2500", items: one }, reader())).toThrow(EngagementConflictError);
    expect(() => service.assign({ incidentId: "INC-2616", items: [{ kind: "person", id: "PE-99" }] }, reader())).toThrow(EngagementNotFoundError);
    expect(() => service.assign({ incidentId: "INC-2616", items: [{ kind: "stock", id: "EQ-99" }] }, reader())).toThrow(EngagementNotFoundError);
  });
});

describe("EngagementsService — libérer", () => {
  it("rend les fiches à l'état choisi et réintègre le matériel rentré ; le reste est consommé", () => {
    const { service, roster, items, moves } = setup();
    service.assign({ incidentId: "INC-2616", items: [{ kind: "person", id: "PE-1" }, { kind: "vehicle", id: "VH-1" }, { kind: "stock", id: "EQ-1", qty: 30 }] }, reader());
    const board = service.release({ items: [{ id: "AF-1", back: "rest" }, { id: "AF-2", back: "maintenance" }, { id: "AF-3", returned: 25 }], note: "Relève par le 1er GI" }, reader());
    expect(board.open).toEqual([]);
    expect(board.released.map((e) => [e.id, e.back, e.returned])).toEqual([
      ["AF-3", null, 25],
      ["AF-2", "maintenance", null],
      ["AF-1", "rest", null],
    ]);
    expect(roster.person("PE-1")).toMatchObject({ status: "rest", engagement: null });
    expect(roster.vehicle("VH-1")).toMatchObject({ status: "maintenance", engagement: null });
    expect(items.get("EQ-1")!.stock).toBe(95);
    expect(moves[1]).toBe("in EQ-1 25 INC-2616 · Séisme Al Haouz");
    expect(() => service.release({ items: [{ id: "AF-1" }] }, reader())).toThrow(EngagementConflictError);
    expect(() => service.release({ items: [{ id: "AF-77" }] }, reader())).toThrow(EngagementNotFoundError);
  });

  it("un incident supprimé clôt d'office ses engagements : fiches disponibles, matériel rentré", () => {
    const { service, roster, items } = setup();
    service.assign({ incidentId: "INC-2617", items: [{ kind: "person", id: "PE-1" }, { kind: "stock", id: "EQ-1", qty: 10 }] }, reader());
    expect(service.documents("INC-2617")).toBe(true);
    expect(service.releaseIncident("INC-2617")).toBe(2);
    expect(roster.person("PE-1")).toMatchObject({ status: "available", engagement: null });
    expect(items.get("EQ-1")!.stock).toBe(100);
    expect(service.releaseIncident("INC-2617")).toBe(0);
  });
});

describe("EngagementsService — lire", () => {
  it("signale la relève au-delà du seuil, pour les personnes et les véhicules seulement", () => {
    const { service, advance } = setup();
    service.assign({ incidentId: "INC-2616", items: [{ kind: "person", id: "PE-1" }, { kind: "stock", id: "EQ-1", qty: 1 }] }, reader());
    advance(13);
    const board = service.board(reader());
    expect(board.open.map((e) => [e.kind, e.hours, e.relief])).toEqual([
      ["person", 13, true],
      ["stock", 13, false],
    ]);
    expect(board.reliefHours).toBe(12);
  });

  it("ne nomme pas un incident que le lecteur ne voit pas : la fiche est prise, « Une autre opération »", () => {
    const { service } = setup();
    service.assign({ incidentId: "INC-2616", mission: "Secret", items: [{ kind: "person", id: "PE-1" }] }, reader());
    const outsider = reader({ sees: (id) => id !== "INC-2616" });
    const people = service.people(outsider);
    const p = people.people.find((x) => x.id === "PE-1")!;
    expect(p.engagement).toMatchObject({ incidentId: "", incidentLabel: "Une autre opération", mission: "" });
    expect(people.open[0]).toMatchObject({ incidentId: "", incidentLabel: "Une autre opération", mission: "" });
    expect(people.incidents.map((i) => i.id)).toEqual(["INC-2617"]);
    // Le registre ne lui montre pas cet engagement, ni l'historique de la fiche son incident.
    expect(service.board(outsider).open).toEqual([]);
    const profile = service.person("PE-1", outsider);
    expect(profile.person.history.at(-1)).toMatchObject({ kind: "engaged", incidentId: "", incidentLabel: "Une autre opération" });
    expect(() => service.release({ items: [{ id: "AF-1" }] }, outsider)).toThrow(EngagementNotFoundError);
  });

  it("la recherche du personnel : toute la station, ou la seule unité d'un Responsable Unité", () => {
    const { service } = setup();
    expect(service.people(reader()).people.map((p) => p.nom)).toEqual(["Bennis", "Dr Idrissi", "Rahmouni"]);
    const mine = service.people(reader({ only: { kind: "unit", id: "U2" } }));
    expect(mine.restricted).toBe(true);
    expect(mine.people.map((p) => p.nom)).toEqual(["Bennis", "Rahmouni"]);
    expect(() => service.person("PE-3", reader({ only: { kind: "unit", id: "U2" } }))).toThrow(EngagementNotFoundError);
    expect(service.person("PE-3", reader()).person).toMatchObject({ category: "medical", holderName: "CHP Al Haouz" });
  });

  it("la recherche des moyens : véhicules, matériel et ce qui en est engagé ; la fiche d'un véhicule avec ses engagements", () => {
    const { service } = setup();
    service.assign({ incidentId: "INC-2616", items: [{ kind: "vehicle", id: "VH-1" }, { kind: "stock", id: "EQ-1", qty: 12 }] }, reader());
    const means = service.means(reader());
    expect(means.vehicles[0]).toMatchObject({ plate: "21-1", holderName: "3e Bataillon du Génie", engagement: { engagementId: "AF-1" } });
    expect(means.stock[0]).toMatchObject({ id: "EQ-1", stock: 88, engaged: 12 });
    expect(means.open.map((e) => e.kind)).toEqual(["vehicle", "stock"]);
    const v = service.vehicle("VH-1", reader());
    expect(v.engagements.map((e) => e.id)).toEqual(["AF-1"]);
    expect(() => service.vehicle("VH-9", reader())).toThrow(EngagementNotFoundError);
  });
});
