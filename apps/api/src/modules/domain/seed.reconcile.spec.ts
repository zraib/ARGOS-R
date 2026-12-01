import { adoptSeeded, pruneSeeds, refreshSeeds, sameContent, touched, type SeedSpec } from "@/modules/domain/seed.reconcile";

// ============================================================================
// Lignes semées relues : reconnaître une graine, la rafraîchir sur une montée
// de version, la retirer quand le code ne la sème plus — sans jamais toucher
// ce qu'un opérateur a créé ou modifié.
// ============================================================================

interface Row {
  id: string;
  nom: string;
  lits: number;
  at?: string;
  seeded?: boolean;
}

const spec = (seeds: Row[], over: Partial<SeedSpec<Row>> = {}): SeedSpec<Row> => ({ key: (r) => r.id, seeds, ...over });
const graine = (id: string, nom = `Site ${id}`, lits = 10): Row => ({ id, nom, lits, seeded: true });

describe("seed.reconcile", () => {
  it("sameContent ignore le marqueur, les champs demandés et l'ordre des clés", () => {
    expect(sameContent({ a: 1, b: 2, seeded: true }, { b: 2, a: 1 })).toBe(true);
    expect(sameContent({ a: 1, at: "x" }, { a: 1, at: "y" }, ["at"])).toBe(true);
    expect(sameContent({ a: 1 }, { a: 2 })).toBe(false);
  });

  it("adoptSeeded rend son marqueur à une ligne identique à une graine connue, pas à une ligne modifiée", () => {
    const rows: Row[] = [
      { id: "A", nom: "Site A", lits: 10 },
      { id: "B", nom: "Site B renommé", lits: 10 },
      { id: "Z", nom: "Créé sur la station", lits: 3 },
    ];
    const n = adoptSeeded(rows, spec([], { known: [graine("A"), graine("B")] }));
    expect(n).toBe(1);
    expect(rows.map((r) => !!r.seeded)).toEqual([true, false, false]);
  });

  it("adoptSeeded ignore les champs déclarés comme dérivant (horodatage posé au semis)", () => {
    const rows: Row[] = [{ id: "A", nom: "Site A", lits: 10, at: "2020-01-01" }];
    adoptSeeded(rows, spec([], { known: [{ ...graine("A"), at: "2026-12-01" }], ignore: ["at"] }));
    expect(rows[0].seeded).toBe(true);
  });

  it("refreshSeeds : une graine intacte reprend la graine courante, une ligne d'opérateur reste telle quelle", () => {
    const operateur: Row = { id: "B", nom: "Modifié par l'opérateur", lits: 99 };
    const rows: Row[] = [{ ...graine("A"), nom: "Ancien nom" }, operateur];
    const out = refreshSeeds(rows, spec([graine("A", "Nouveau nom"), graine("B", "Graine B")]), { addNew: false });
    expect(out[0]).toEqual(graine("A", "Nouveau nom"));
    expect(out[1]).toBe(operateur);
    expect(out).toHaveLength(2);
  });

  it("refreshSeeds (montée de version) ajoute les graines nouvelles, pas celles qu'un opérateur a retirées", () => {
    const rows: Row[] = [graine("A")];
    const seeds = [graine("A"), graine("B"), graine("C")];
    // B était déjà semée (et a été retirée) ; C est nouvelle.
    const out = refreshSeeds(rows, spec(seeds), { addNew: true, priorKeys: ["A", "B"] });
    expect(out.map((r) => r.id)).toEqual(["A", "C"]);
    // Sans mémoire des graines reçues, toutes s'ajoutent.
    expect(refreshSeeds(rows, spec(seeds), { addNew: true }).map((r) => r.id)).toEqual(["A", "B", "C"]);
  });

  it("pruneSeeds retire les graines intactes que le code ne sème plus, sauf celles en service", () => {
    const rows: Row[] = [graine("A"), graine("B"), graine("C"), { id: "D", nom: "Opérateur", lits: 1 }];
    const { rows: kept, removed } = pruneSeeds(rows, spec([graine("A")]), (r) => r.id === "C");
    expect(kept.map((r) => r.id)).toEqual(["A", "C", "D"]);
    expect(removed.map((r) => r.id)).toEqual(["B"]);
  });

  it("touched retire le marqueur : la ligne devient celle de l'opérateur", () => {
    const r = graine("A");
    touched(r);
    expect(r.seeded).toBeUndefined();
    expect(pruneSeeds([r], spec([])).rows).toEqual([r]);
  });
});
