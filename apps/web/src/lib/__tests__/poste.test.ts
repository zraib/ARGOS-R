import { describe, expect, it } from "vitest";
import {
  REQUEST_KIND, REQUEST_LABEL_MAX, REQUESTS_OF, bodyTodos, closedTodos, defaultIncident, fieldTodos, hospitalTodos, morgueTodos, parkTodos,
  refusedTodos, requestLabel, shelterTodos, sitrepTodos, sortTodos, unitTodos, type Todo,
} from "@/lib/poste";
import { POSTE_FR } from "@/lib/i18n/areas/poste.fr";

const NOW = Date.parse("2026-12-31T12:00:00Z");
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const keys = (todos: readonly Todo[]) => todos.map((t) => t.key);

describe("ce qui attend un responsable (ADR 0043)", () => {
  it("le plus pressant d'abord, et l'ordre d'écriture à égalité", () => {
    const list: Todo[] = [{ key: "named_low", signal: "info" }, { key: "stock_low", signal: "warn" }, { key: "relief_due", signal: "crit" }, { key: "vehicles_down", signal: "warn" }];
    expect(keys(sortTodos(list))).toEqual(["relief_due", "stock_low", "vehicles_down", "named_low"]);
  });

  it("un compte rendu jamais rendu, en retard, ou rien à dire", () => {
    expect(sitrepTodos(undefined)).toEqual([]);
    expect(keys(sitrepTodos({ lastAt: null, overdueMin: -1 }))).toEqual(["sitrep_never"]);
    expect(sitrepTodos({ lastAt: ago(8), overdueMin: 130 })).toEqual([{ key: "sitrep_late", signal: "crit", vars: { h: 2 }, act: "sitrep" }]);
  });

  it("une demande refusée se dit un jour ; une demande retirée par l'entité, jamais", () => {
    const base = { status: "cancelled", label: "Eau", by: "r.tahiri" };
    const refus = { ...base, updatedAt: ago(2), history: [{ kind: "cancelled", by: "f.alaoui" }] };
    expect(keys(refusedTodos([refus], NOW))).toEqual(["request_refused"]);
    expect(refusedTodos([{ ...refus, updatedAt: ago(30) }], NOW)).toEqual([]);
    expect(refusedTodos([{ ...refus, history: [{ kind: "cancelled", by: "r.tahiri" }] }], NOW)).toEqual([]);
  });

  it("hôpital : des chiffres jamais déclarés masquent l'occupation, des chiffres anciens non", () => {
    const h = { lits: 100, occ: 95, rea: 10, reaOcc: 10 };
    const none = { waiting: [], leaving: [] };
    expect(keys(hospitalTodos(h, [], none, NOW))).toEqual(["figures_never"]);
    expect(keys(hospitalTodos({ ...h, reportedAt: ago(30) }, [{ statut: "saturated" }], { waiting: [], leaving: [1, 2] }, NOW))).toEqual(["figures_old", "beds_full", "icu_full", "wards_full", "transfers_waiting"]);
    expect(hospitalTodos({ ...h, occ: 40, reaOcc: 2, reportedAt: ago(1) }, [{ statut: "open" }], none, NOW)).toEqual([]);
  });

  it("un mort sans morgue passe avant un corps déjà annoncé", () => {
    expect(bodyTodos({ waiting: [], leaving: [] })).toEqual([]);
    expect(bodyTodos({ waiting: [1], leaving: [1, 2] })).toEqual([
      { key: "bodies_entrust", signal: "warn", vars: { n: 1 }, tab: "morgue" },
      { key: "transfers_waiting", signal: "info", vars: { n: 2 }, tab: "morgue" },
    ]);
  });

  it("hôpital de campagne : replié, il n'a qu'un geste ; ouvert, l'occupation se redit deux fois par jour", () => {
    const f = { statut: "ops", cap: 60, occ: 20, reportedAt: ago(1), specialties: ["surgery"] };
    expect(keys(fieldTodos({ ...f, statut: "closed", occ: 60 }, NOW))).toEqual(["field_closed"]);
    expect(fieldTodos(f, NOW)).toEqual([]);
    expect(keys(fieldTodos({ ...f, occ: 60, reportedAt: ago(13), specialties: [] }, NOW))).toEqual(["field_old", "field_full", "specialty_none"]);
    expect(fieldTodos({ ...f, occ: 50, reserved: 4 }, NOW)[0]).toMatchObject({ key: "field_tight", vars: { pct: 83, n: 6 } });
  });

  it("abri : le ravitaillement, les places, les besoins inscrits, le recensement qui ne tombe pas juste", () => {
    const s = { capacity: 100, occupants: 95, supplies: "critical", needItems: ["water", "food"], adults: 50, children: 30, elderly: 10 };
    expect(keys(shelterTodos(s))).toEqual(["supplies_critical", "shelter_full", "shelter_needs", "census_gap"]);
    expect(shelterTodos({ ...s, occupants: 0, supplies: "ok", needItems: [], adults: 0, children: 0, elderly: 0 })).toEqual([]);
  });

  it("morgue fixe : identifier puis remettre ; morgue mobile : prélever puis transférer", () => {
    const corps = [
      { status: "unidentified" as const, samples: [] },
      { status: "in_progress" as const, samples: ["adn"] },
      { status: "identified" as const, samples: ["adn"] },
      { status: "released" as const, samples: [] },
      { status: "unidentified" as const, samples: [], pendingReceipt: true },
    ];
    expect(morgueTodos({ capacity: 40 }, corps, false).map((t) => [t.key, t.vars?.n])).toEqual([["bodies_receive", 1], ["bodies_identify", 2], ["bodies_release", 1]]);
    expect(morgueTodos({ capacity: 40 }, corps, true).map((t) => [t.key, t.vars?.n])).toEqual([["bodies_receive", 1], ["bodies_sample", 1], ["bodies_transfer", 2]]);
    expect(keys(morgueTodos({ capacity: 3 }, corps, false))).toContain("morgue_full");
  });

  it("unité et parc : ce qui manque mène au volet où cela se règle", () => {
    expect(unitTodos({ readiness: 45, eff: 400 }, { named: 12, vehiclesDown: 1, stockLow: 2, reliefs: 1, orders: { open: 3, late: 1 } }).map((t) => [t.key, t.tab ?? t.act])).toEqual([
      ["relief_due", "eng"], ["orders_late", "orders"], ["readiness_low", "request"], ["vehicles_down", "veh"], ["stock_low", "equip"], ["named_low", "pers"],
    ]);
    expect(unitTodos({ readiness: 80, eff: 400 }, { named: null, vehiclesDown: 0, stockLow: 0, reliefs: 0, orders: { open: 0, late: 0 } })).toEqual([]);
    const items = [{ stock: 1, threshold: 4, cond: "ok" }, { stock: 4, threshold: 4, cond: "oos" }];
    expect(parkTodos(items, { vehiclesDown: 0, reliefs: 1, orders: { open: 2, late: 0 } }).map((t) => [t.key, t.vars?.n])).toEqual([["stock_low", 1], ["relief_due", 1], ["stock_oos", 1], ["orders_open", 2]]);
  });

  it("chaque ligne et chaque demande ont leur texte", () => {
    for (const list of Object.values(REQUESTS_OF)) {
      expect(list.at(-1)).toBe("other");
      for (const k of list) {
        expect(REQUEST_KIND[k]).toBeDefined();
        expect(POSTE_FR.rq_kinds[k].t).not.toBe("");
      }
    }
  });
});

describe("l'opération servie est close (ADR 0061)", () => {
  const incidents = [{ id: "INC-1", st: "closed" }, { id: "INC-2", st: "open" }];

  it("un site l'apprend, avec le geste qui reste ; pas une unité, déjà relevée", () => {
    expect(closedTodos("shelter", ["INC-1"], incidents)).toEqual([{ key: "shelter_op_closed", signal: "info", act: "edit", vars: { id: "INC-1" } }]);
    expect(closedTodos("shelter", ["INC-2"], incidents)).toEqual([]);
    expect(closedTodos("unit", ["INC-1"], incidents)).toEqual([]);
    expect(closedTodos(undefined, ["INC-1"], incidents)).toEqual([]);
  });
});

describe("demander un moyen", () => {
  it("le libellé dit quoi puis la précision ; « autre » n'a que la phrase", () => {
    expect(requestLabel("water", "Eau potable", " 200 litres\n avant 18 h ", "{what} : {detail}")).toBe("Eau potable : 200 litres avant 18 h");
    expect(requestLabel("water", "Eau potable", "  ", "{what} : {detail}")).toBe("Eau potable");
    expect(requestLabel("other", "Autre chose", "Un interprète", "{what} : {detail}")).toBe("Un interprète");
    expect(requestLabel("other", "Autre chose", "x".repeat(400), "{what} : {detail}")).toHaveLength(REQUEST_LABEL_MAX);
  });

  it("l'opération servie est proposée d'abord, sinon la seule en cours", () => {
    expect(defaultIncident([{ id: "A" }, { id: "B" }], ["B"])).toBe("B");
    expect(defaultIncident([{ id: "A" }], ["Z"])).toBe("A");
    expect(defaultIncident([{ id: "A" }, { id: "B" }], [])).toBe("");
  });
});
