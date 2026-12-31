import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";

// ============================================================================
// Journal des mouvements de stock côté poste : les lectures pures de l'écran,
// et la tranche du magasin contre un serveur simulé.
//
// Tenus ici : les parcs se rangent par unité, un parc vide reste une
// destination ; la recherche porte sur l'article, les lieux, l'auteur et la
// note ; une saisie est vérifiée comme le serveur le fera ; le corps envoyé
// ne porte que les champs de la nature choisie ; la tranche ne lit rien tant
// que les droits sont inconnus ni pour un rôle qui ne voit pas l'inventaire ;
// inscrire remplace le journal et relit le catalogue ; un refus dit pourquoi.
// ============================================================================

const serveur = vi.hoisted(() => ({
  getInventoryMovements: vi.fn(),
  recordInventoryMovement: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api: serveur }));

import {
  draftProblem,
  filterMovements,
  movementBody,
  parksOf,
  recordedId,
  type InventoryBoardView,
  type MovementDraft,
  type StockMovement,
} from "@/lib/inventory";
import type { EquipItem } from "@/lib/data/modules";
import { createInventorySlice, type InventorySlice } from "@/lib/store/slices/inventory";
import type { Permissions } from "@/lib/permissions";

function article(over: Partial<EquipItem> = {}): EquipItem {
  return { id: "EQ-1094", desig: "Motopompe thermique", cat: "Hydraulique", unit: "3e BG", unitId: "U2", stock: 9, threshold: 5, cond: "ok", ...over };
}

function mouvement(over: Partial<StockMovement> = {}): StockMovement {
  return {
    id: "MV-1",
    type: "out",
    cause: null,
    itemId: "EQ-1094",
    item: "Motopompe thermique",
    cat: "Hydraulique",
    unitId: "U2",
    unitName: "3e Bataillon du Génie",
    qty: 3,
    delta: -3,
    stockAfter: 6,
    toUnitId: null,
    toUnitName: null,
    toItemId: null,
    from: "3e Bataillon du Génie",
    to: "Vallée de l'Ourika",
    incidentId: "INC-2617",
    note: "Pompage des caves",
    at: "2026-12-15T08:00:00.000Z",
    by: "resp.parc",
    byName: "Lt. O. Fikri",
    ...over,
  };
}

const saisie = (over: Partial<MovementDraft> = {}): MovementDraft => ({
  type: "out",
  itemId: "EQ-1094",
  amount: 2,
  place: "Zone",
  toUnitId: "",
  incidentId: "",
  note: "",
  ...over,
});

describe("journal des mouvements — lectures pures", () => {
  it("range les articles par parc, par nom ; une unité sans article reste une destination", () => {
    const parks = parksOf(
      [article(), article({ id: "EQ-1027", desig: "Station de pompage" }), article({ id: "EQ-1012", desig: "Groupe électrogène", unitId: "U1", unit: "1er GI" })],
      [
        { unitId: "U2", name: "3e Bataillon du Génie" },
        { unitId: "U1", name: "1er Groupement d'Intervention" },
        { unitId: "U3", name: "7e Régiment Aéroporté" },
      ],
    );
    expect(parks.map((p) => [p.unitId, p.items.map((i) => i.id)])).toEqual([
      ["U1", ["EQ-1012"]],
      ["U2", ["EQ-1094", "EQ-1027"]],
      ["U3", []],
    ]);
    // Un parc que le serveur ne nomme pas : le libellé de l'article.
    expect(parksOf([article()], [])[0]).toMatchObject({ unitId: "U2", name: "3e BG" });
  });

  it("cherche dans l'article, les lieux, l'auteur, la note et le numéro", () => {
    const list = [mouvement(), mouvement({ id: "MV-2", item: "Radio tactique", to: "PC Amizmiz", note: "", byName: "Adj. K. Ouali" })];
    expect(filterMovements(list, "ourika").map((m) => m.id)).toEqual(["MV-1"]);
    expect(filterMovements(list, "ouali").map((m) => m.id)).toEqual(["MV-2"]);
    expect(filterMovements(list, "caves").map((m) => m.id)).toEqual(["MV-1"]);
    expect(filterMovements(list, "mv-2").map((m) => m.id)).toEqual(["MV-2"]);
    expect(filterMovements(list, "  ")).toHaveLength(2);
  });

  it("vérifie une saisie comme le serveur", () => {
    const item = article();
    expect(draftProblem(saisie(), undefined)).toBe("item");
    expect(draftProblem(saisie({ amount: null }), item)).toBe("amount");
    expect(draftProblem(saisie({ amount: 0 }), item)).toBe("amount");
    expect(draftProblem(saisie({ amount: 1.5 }), item)).toBe("amount");
    expect(draftProblem(saisie({ amount: 10 }), item)).toBe("too_much");
    expect(draftProblem(saisie({ place: " " }), item)).toBe("place");
    expect(draftProblem(saisie({ place: "", incidentId: "INC-1" }), item)).toBeNull();
    expect(draftProblem(saisie({ type: "in", amount: 50, place: "" }), item)).toBe("place");
    expect(draftProblem(saisie({ type: "in", amount: 50 }), item)).toBeNull();
    expect(draftProblem(saisie({ type: "transfer" }), item)).toBe("to_park");
    expect(draftProblem(saisie({ type: "transfer", toUnitId: "U2" }), item)).toBe("to_park");
    expect(draftProblem(saisie({ type: "transfer", toUnitId: "U1" }), item)).toBeNull();
    expect(draftProblem(saisie({ type: "adjust", amount: 9, note: "x" }), item)).toBe("same_count");
    expect(draftProblem(saisie({ type: "adjust", amount: 0 }), item)).toBe("note");
    expect(draftProblem(saisie({ type: "adjust", amount: 0, note: "Réformées" }), item)).toBeNull();
  });

  it("n'envoie que les champs de la nature choisie", () => {
    expect(movementBody(saisie({ toUnitId: "U1", incidentId: "INC-1", note: "  " }))).toEqual({ type: "out", itemId: "EQ-1094", qty: 2, place: "Zone", incidentId: "INC-1" });
    expect(movementBody(saisie({ type: "in", place: " Base ", incidentId: "INC-1" }))).toEqual({ type: "in", itemId: "EQ-1094", qty: 2, place: "Base" });
    expect(movementBody(saisie({ type: "transfer", toUnitId: "U1", place: "Zone" }))).toEqual({ type: "transfer", itemId: "EQ-1094", qty: 2, toUnitId: "U1" });
    expect(movementBody(saisie({ type: "adjust", amount: 0, note: "Réformées" }))).toEqual({ type: "adjust", itemId: "EQ-1094", counted: 0, note: "Réformées" });
  });

  it("trouve le mouvement que le serveur vient d'inscrire", () => {
    expect(recordedId([mouvement()], [mouvement({ id: "MV-2" }), mouvement()])).toBe("MV-2");
    expect(recordedId([mouvement()], [mouvement()])).toBeNull();
  });
});

type Etat = InventorySlice & { permissions: Permissions; loadDomain: () => Promise<void> };

function magasin(permissions: Permissions = null) {
  const loadDomain = vi.fn(async () => {});
  const store = create<Etat>()((set, get, api) => ({
    permissions,
    loadDomain,
    // La tranche ne lit que `permissions`, ses propres champs et la relecture du domaine.
    ...createInventorySlice(set as never, get as never, api as never),
  }));
  return { store, loadDomain };
}

function journal(over: Partial<InventoryBoardView> = {}): InventoryBoardView {
  return { movements: [mouvement()], total: 1, canRecord: true, park: "U2", parks: [{ unitId: "U2", name: "3e Bataillon du Génie", held: true }], ...over };
}

const ok = (data: InventoryBoardView) => ({ data, response: new Response(null, { status: 200 }) });
const ko = (status: number) => ({ error: undefined, response: new Response(null, { status }) });

describe("journal des mouvements — tranche du magasin", () => {
  beforeEach(() => {
    for (const f of Object.values(serveur)) f.mockReset();
  });

  it("pas de requête tant que les droits sont inconnus, ni pour un rôle qui ne voit pas l'inventaire", async () => {
    const inconnu = magasin(null).store;
    await inconnu.getState().loadInventory();
    expect(serveur.getInventoryMovements).not.toHaveBeenCalled();
    const refuse = magasin(["hospitals:view"]).store;
    await refuse.getState().loadInventory();
    expect(serveur.getInventoryMovements).not.toHaveBeenCalled();
    expect(refuse.getState().inventoryStatus).toBe("denied");
  });

  it("lit le journal ; un serveur muet laisse le dernier journal affiché", async () => {
    const { store } = magasin(["equipment:view"]);
    serveur.getInventoryMovements.mockResolvedValueOnce(ok(journal()));
    await store.getState().loadInventory();
    expect(store.getState()).toMatchObject({ inventoryStatus: "ready", inventoryBoard: { movements: [{ id: "MV-1" }] } });
    serveur.getInventoryMovements.mockResolvedValueOnce(ko(502));
    await store.getState().loadInventory();
    expect(store.getState()).toMatchObject({ inventoryStatus: "ready", inventoryBoard: { movements: [{ id: "MV-1" }] } });
  });

  it("inscrire remplace le journal, rend l'identifiant et relit le catalogue ; un refus dit pourquoi", async () => {
    const { store, loadDomain } = magasin(["equipment:view", "equipment:create"]);
    serveur.getInventoryMovements.mockResolvedValue(ok(journal()));
    await store.getState().loadInventory();

    serveur.recordInventoryMovement.mockResolvedValueOnce(ok(journal({ movements: [mouvement({ id: "MV-2" }), mouvement()], total: 2 })));
    expect(await store.getState().recordMovement({ type: "out", itemId: "EQ-1094", qty: 2, place: "Zone" })).toEqual({ ok: true, id: "MV-2" });
    expect(store.getState().inventoryBoard?.total).toBe(2);
    expect(loadDomain).toHaveBeenCalledTimes(1);

    serveur.recordInventoryMovement.mockResolvedValueOnce(ko(409));
    expect(await store.getState().recordMovement({ type: "out", itemId: "EQ-1094", qty: 99, place: "Zone" })).toEqual({ ok: false, reason: "conflict" });
    // Un conflit fait relire le journal et le catalogue.
    expect(loadDomain).toHaveBeenCalledTimes(2);
    expect(serveur.getInventoryMovements).toHaveBeenCalledTimes(2);

    serveur.recordInventoryMovement.mockResolvedValueOnce(ko(403));
    expect(await store.getState().recordMovement({ type: "in", itemId: "EQ-1012", qty: 1, place: "Base" })).toEqual({ ok: false, reason: "denied" });
    serveur.recordInventoryMovement.mockRejectedValueOnce(new Error("hors ligne"));
    expect(await store.getState().recordMovement({ type: "in", itemId: "EQ-1094", qty: 1, place: "Base" })).toEqual({ ok: false, reason: "network" });
  });
});
