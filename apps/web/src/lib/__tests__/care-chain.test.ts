import { describe, expect, it } from "vitest";
import { COLUMN_CAP, flowState, flowWidth, flowsOf, linked, pieceHref, pieceName, piecesOf, shown, type CareChain, type CareFlow, type Piece } from "@/lib/care-chain";

const flow = (from: string, to: string, over: Partial<CareFlow> = {}): CareFlow => ({ from, to, asked: 0, reserved: 0, coming: 0, arrived: 0, ...over });
const site = (key: string, id: string, nom: string) => ({ key, kind: "hospital" as const, id, nom, ville: "", beds: null, free: null, icuFree: null, named: false, asked: 0, reserved: 0, coming: 0, admitted: 0 });

const chain: CareChain = {
  incidentId: "INC-1", titre: "Séisme", open: true, gaps: [],
  units: [{ key: "unit:U3", id: "U3", nom: "7e RA", side: "military", eff: 90, state: "on_site" }],
  points: [{ key: "point:TP-1", id: "TP-1", nom: "PMA Asni", open: true, colors: { red: 1, yellow: 0, green: 0, black: 0 }, onSite: 1, waiting: 1, released: 0 }],
  sites: [site("hospital:H4", "H4", "Avicenne"), site("named:Hôpital militaire", "", "Hôpital militaire")],
  morgues: [{ key: "morgue:M3", id: "M3", nom: "Morgue d'Amizmiz", ville: "", mobile: false, capacity: 80, free: 77, bodies: 3, expected: 0, identified: 1 }],
  shelters: [{ key: "shelter:AB-1", id: "AB-1", nom: "Lycée", ville: "", capacity: 10, occupants: 4, supplies: "ok" }],
  flows: [flow("point:TP-1", "hospital:H4", { arrived: 2 }), flow("point:TP-1", "named:Hôpital militaire", { coming: 5 }), flow("hospital:H4", "morgue:M3", { arrived: 1 })],
  totals: { tagged: 8, onSite: 1, asked: 0, reserved: 0, coming: 5, admitted: 2, released: 0, dead: 0 },
};

describe("chaîne de prise en charge éclatée", () => {
  it("range les pièces par étape, morgues puis abris dans les suites", () => {
    const p = piecesOf(chain);
    expect([p.rescue, p.triage, p.care, p.after].map((l) => l.map(pieceName))).toEqual([["7e RA"], ["PMA Asni"], ["Avicenne", "Hôpital militaire"], ["Morgue d'Amizmiz", "Lycée"]]);
  });

  it("désigner une pièce désigne ce qui lui est relié, dans les deux sens", () => {
    expect([...linked(chain.flows, new Set(["hospital:H4"]))].sort()).toEqual(["hospital:H4", "morgue:M3", "point:TP-1"]);
    expect(linked(chain.flows, new Set())).toEqual(new Set());
    expect(flowsOf(chain.flows, "point:TP-1").to.map((f) => f.to)).toEqual(["named:Hôpital militaire", "hospital:H4"]);
    expect(flowsOf(chain.flows, "morgue:M3").from).toHaveLength(1);
  });

  it("un trait dit d'abord qui roule, puis quel lit est attendu", () => {
    expect(flowState(flow("a", "b", { arrived: 9, coming: 1, asked: 1 }))).toBe("coming");
    expect(flowState(flow("a", "b", { arrived: 9, reserved: 1 }))).toBe("awaited");
    expect(flowState(flow("a", "b", { arrived: 9 }))).toBe("arrived");
    expect(flowWidth(0)).toBe(0);
    expect(flowWidth(4)).toBeGreaterThan(flowWidth(1));
    expect(flowWidth(900)).toBe(7);
  });

  it("une colonne longue se replie, sans cacher une pièce désignée", () => {
    const many = Array.from({ length: COLUMN_CAP + 3 }, (_, i): Piece => ({ stage: "care", key: `h${i}`, site: site(`h${i}`, `H${i}`, `H${i}`) }));
    expect(shown(many, false, new Set())).toHaveLength(COLUMN_CAP);
    expect(shown(many, false, new Set([`h${COLUMN_CAP + 2}`])).at(-1)?.key).toBe(`h${COLUMN_CAP + 2}`);
    expect(shown(many, true, new Set())).toHaveLength(COLUMN_CAP + 3);
    expect(shown(many.slice(0, COLUMN_CAP + 1), false, new Set())).toHaveLength(COLUMN_CAP + 1);
  });

  it("chaque pièce s'ouvre sur son écran ; un établissement tu n'en a pas", () => {
    const p = piecesOf(chain);
    const href = (x: Piece) => pieceHref(x, "INC-1")?.href;
    expect([p.rescue[0], p.triage[0], ...p.care, ...p.after].map(href)).toEqual([
      "/capacite/opsnet?unite=U3", "/operations/triage?incident=INC-1", "/capacite/hospinet?hopital=H4", undefined, "/capacite/morgue?site=M3", "/capacite/abris?abri=AB-1",
    ]);
  });
});
