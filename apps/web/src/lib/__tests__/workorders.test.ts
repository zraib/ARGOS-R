import { describe, expect, it } from "vitest";
import { byDeadline, deadlineOf, isLate, isOrderClosed, orderActs, rankUnits, unitsToOrder, waitsFor, type OrderStatus, type WorkOrder } from "@/lib/workorders";
import { hasPermission } from "@/lib/permissions";

const bon = (status: OrderStatus, over: Partial<WorkOrder> = {}): WorkOrder =>
  ({ id: "WO-1", subject: "Vidange", unit: "7e RA", unitId: "U2", priority: "medium", status, assignee: "Adj. X", sla: "2026-12-31T10:00:00Z", created: "2026-12-30T10:00:00Z", ...over }) as WorkOrder;

// L'écran ne propose que les gestes que le serveur accepterait de ce compte
// (ADR 0066) : la logistique donne et contrôle, l'unité exécute.
describe("bons de travail — gestes proposés", () => {
  it("la logistique approuve, vérifie, et renvoie un travail rendu", () => {
    expect(orderActs(bon("requested", { assignee: "" }), "logistics")).toEqual({ next: "approved", sendBack: false, assign: true, amend: true, cancel: true });
    expect(orderActs(bon("done"), "logistics")).toEqual({ next: "verified", sendBack: true, assign: false, amend: true, cancel: false });
  });

  it("l'unité commence et rend le travail ; elle ne l'approuve ni ne le vérifie", () => {
    expect(orderActs(bon("requested"), "unit")).toEqual({ next: null, sendBack: false, assign: true, amend: true, cancel: true });
    expect(orderActs(bon("assigned"), "unit")).toEqual({ next: "inprogress", sendBack: false, assign: true, amend: false, cancel: false });
    expect(orderActs(bon("inprogress"), "unit").next).toBe("done");
    expect(orderActs(bon("done"), "unit")).toEqual({ next: null, sendBack: false, assign: false, amend: false, cancel: false });
  });

  it("rien n'avance sans exécutant, et un bon clos ne bouge plus", () => {
    expect(orderActs(bon("approved", { assignee: "  " }), "unit")).toMatchObject({ next: null, assign: true });
    for (const status of ["verified", "cancelled"] as const) {
      expect(isOrderClosed(status)).toBe(true);
      expect(orderActs(bon(status), "logistics")).toEqual({ next: null, sendBack: false, assign: false, amend: false, cancel: false });
    }
  });
});

describe("bons de travail — échéance", () => {
  const now = Date.parse("2026-12-31T12:00:00Z");
  it("un retard est une échéance passée sur un travail inachevé", () => {
    expect(isLate(bon("inprogress"), now)).toBe(true);
    expect(isLate(bon("done"), now)).toBe(false);
    expect(isLate(bon("inprogress", { sla: "2026-12-31T13:00:00Z" }), now)).toBe(false);
    // Un texte libre d'avant l'ADR 0066 n'est pas une date.
    expect(deadlineOf("4 h restantes")).toBeNull();
    expect(isLate(bon("inprogress", { sla: "Dépassé" }), now)).toBe(false);
  });

  it("ce qui presse vient d'abord, ce qui est clos en dernier", () => {
    const bons = [bon("verified", { id: "e", updatedAt: "2026-12-30T10:00:00Z" }), bon("cancelled", { id: "d", updatedAt: "2026-12-31T09:00:00Z" }), bon("done", { id: "c" }), bon("assigned", { id: "b", sla: "2026-12-31T18:00:00Z" }), bon("inprogress", { id: "a" })];
    expect([...bons].sort(byDeadline).map((o) => o.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("bons de travail — unités proposées", () => {
  it("celles de son côté, sauf la Gendarmerie, qui demande ses propres travaux", () => {
    const units = [{ id: "far", corps: "far" }, { id: "gr", corps: "gr" }, { id: "pc", corps: "pc" }, { id: "sans" }];
    const ids = (role: "far_logistique" | "pco_logistique") => unitsToOrder(units, role).given.map((u) => u.id);
    expect(ids("far_logistique")).toEqual(["far", "sans"]);
    expect(ids("pco_logistique")).toEqual(["pc"]);
    expect(unitsToOrder(units, "far_logistique").asksItself).toBe(true);
    expect(unitsToOrder(units, "pco_logistique").asksItself).toBe(false);
  });
});

describe("bons de travail — qui doit agir", () => {
  it("la logistique approuve et contrôle, l'unité exécute, un bon clos n'attend personne", () => {
    const waits = (["requested", "approved", "assigned", "inprogress", "done", "verified", "cancelled"] as const).map(waitsFor);
    expect(waits).toEqual(["logistics", "unit", "unit", "unit", "logistics", null, null]);
  });

  it("propose d'abord l'unité qui sait faire, puis celle de l'opération, puis la plus proche", () => {
    const u = (id: string, lon: number, ...capabilities: ("genie" | "medical")[]) => ({ id, capabilities, ll: [lon, 31] });
    const units = [u("medical", -8, "medical"), u("genie-loin", -5, "genie"), u("genie-pres", -7.5, "genie"), u("genie-engagee", -4, "genie")];
    const ranked = rankUnits(units, { caps: ["genie"], serving: ["genie-engagee", "medical"], at: [-8, 31] });
    expect(ranked.map((x) => x.unit.id)).toEqual(["genie-engagee", "genie-pres", "genie-loin", "medical"]);
    expect(ranked[3]).toMatchObject({ serves: true, km: 0 });
    expect(rankUnits(units, { caps: [], serving: [] })[0]).toMatchObject({ km: null, serves: false });
  });
});

describe("permissions — masquer un geste refusé", () => {
  it("joker, liste ou inconnues", () => {
    expect(hasPermission("*", "workorders:create")).toBe(true);
    expect(hasPermission(["workorders:view", "workorders:create"], "workorders:create")).toBe(true);
    expect(hasPermission(["workorders:view"], "workorders:update")).toBe(false);
    expect(hasPermission(null, "workorders:view")).toBe(false);
  });
});
