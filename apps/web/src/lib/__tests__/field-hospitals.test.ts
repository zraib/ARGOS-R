import { describe, expect, it } from "vitest";
import {
  fieldChangeBody,
  fieldDraftOf,
  fieldOccupancy,
  fieldProblem,
  historyOf,
  newFieldBody,
  readCoord,
  readCount,
  splitBoard,
  type FieldHospitalView,
} from "@/lib/field-hospitals";

const at = "2026-12-15T08:00:00.000Z";
const camp = (over: Partial<FieldHospitalView> = {}): FieldHospitalView => ({
  id: "FH-1",
  hid: "H4",
  nom: "HMC Amizmiz",
  kind: "mil_field",
  specialties: [],
  cap: 60,
  occ: 48,
  reserved: 0, short: 0,
  canKeep: true,
  statut: "op",
  ll: [-8.24, 31.22],
  note: "",
  deployedAt: at,
  closedAt: null,
  reportedAt: at,
  reportedByName: "Cdt. H. Alaoui",
  updatedAt: at,
  history: [{ kind: "deployed", at, by: "cv", byName: "Cdt. H. Alaoui" }],
  ...over,
});
const board = { defaultKind: "civ_field" as const, defaultLl: [-7.99, 31.63] as [number, number] };

describe("saisie des nombres et des coordonnées", () => {
  it("lit un entier et refuse le reste", () => {
    expect(readCount(" 48 ")).toBe(48);
    expect(readCount("4.5")).toBeNull();
    expect(readCount("-2")).toBeNull();
    expect(readCount("")).toBeNull();
  });
  it("accepte la virgule décimale", () => {
    expect(readCoord("31,22")).toBe(31.22);
    expect(readCoord("-8.24")).toBe(-8.24);
    expect(readCoord("nord")).toBeNull();
  });
});

describe("fieldDraftOf", () => {
  it("part du réseau et de la position de l'établissement pour un déploiement", () => {
    const d = fieldDraftOf(board);
    expect(d).toMatchObject({ nom: "", kind: "civ_field", cap: "", occ: "0", statut: "op", lat: "31.63", lon: "-7.99" });
  });
  it("reprend la fiche existante", () => {
    const d = fieldDraftOf(board, camp());
    expect(d).toMatchObject({ nom: "HMC Amizmiz", kind: "mil_field", cap: "60", occ: "48", lat: "31.22", lon: "-8.24" });
  });
});

describe("fieldProblem", () => {
  const ok = { ...fieldDraftOf(board), nom: "HCC Asni 2", cap: "40" };
  it("laisse passer une saisie complète", () => {
    expect(fieldProblem(ok, [])).toBeNull();
  });
  it("signale ce qui manque, les nombres, la surcharge et la position", () => {
    expect(fieldProblem({ ...ok, nom: "  " }, [])).toBe("required");
    expect(fieldProblem({ ...ok, cap: "0" }, [])).toBe("number");
    expect(fieldProblem({ ...ok, cap: "2001" }, [])).toBe("number");
    expect(fieldProblem({ ...ok, occ: "41" }, [])).toBe("over");
    expect(fieldProblem({ ...ok, lat: "95" }, [])).toBe("position");
  });
  it("refuse un nom déjà porté, sans casse ni accents", () => {
    expect(fieldProblem({ ...ok, nom: "hcc  ASNÍ 2" }, ["HCC Asni 2"])).toBe("duplicate");
  });
  it("refuse de replier un hôpital qui garde des patients", () => {
    expect(fieldProblem({ ...ok, occ: "3", statut: "closed" }, [])).toBe("occupied");
    expect(fieldProblem({ ...ok, occ: "0", statut: "closed" }, [])).toBeNull();
  });
});

describe("corps envoyés au serveur", () => {
  it("un déploiement nettoie le texte, place la position en [lon, lat] et omet la note vide", () => {
    const body = newFieldBody({ ...fieldDraftOf(board), nom: "  HCC   Asni 2 ", cap: "40", occ: "5", lat: "31,25", lon: "-7,98" });
    expect(body).toEqual({ nom: "HCC Asni 2", kind: "civ_field", cap: 40, occ: 5, statut: "op", ll: [-7.98, 31.25] });
  });
  it("une modification n'envoie que ce qui change", () => {
    const h = camp();
    expect(fieldChangeBody(h, fieldDraftOf(board, h))).toBeNull();
    expect(fieldChangeBody(h, { ...fieldDraftOf(board, h), occ: "50", statut: "partial" })).toEqual({ occ: 50, statut: "partial" });
    // L'opération servie : choisie, retirée, ou tue quand ce compte ne la voit pas.
    expect(fieldChangeBody(h, { ...fieldDraftOf(board, h), incidentId: "INC-1" })).toEqual({ incidentId: "INC-1" });
    const serves = { ...h, incidentId: "INC-1" };
    expect(fieldChangeBody(serves, { ...fieldDraftOf(board, serves), incidentId: "" })).toEqual({ incidentId: "" });
    expect(fieldChangeBody({ ...h, incidentElsewhere: true }, { ...fieldDraftOf(board, h), incidentId: "INC-1" })).toBeNull();
    expect(fieldChangeBody(h, { ...fieldDraftOf(board, h), lat: "31.3" })).toEqual({ ll: [-8.24, 31.3] });
  });
});

describe("lectures", () => {
  it("sépare ouverts et repliés en gardant l'ordre", () => {
    const { open, closed } = splitBoard([camp({ id: "FH-1" }), camp({ id: "FH-2", statut: "closed" }), camp({ id: "FH-3", statut: "partial" })]);
    expect(open.map((h) => h.id)).toEqual(["FH-1", "FH-3"]);
    expect(closed.map((h) => h.id)).toEqual(["FH-2"]);
  });
  it("calcule l'occupation et range l'historique du plus récent au plus ancien", () => {
    expect(fieldOccupancy({ cap: 60, occ: 48 })).toBe(80);
    expect(fieldOccupancy({ cap: 0, occ: 0 })).toBe(0);
    const h = camp({ history: [{ kind: "deployed", at, by: "a", byName: "A" }, { kind: "status", at, by: "b", byName: "B", from: "op", to: "partial" }] });
    expect(historyOf(h).map((e) => e.kind)).toEqual(["status", "deployed"]);
  });
});

describe("hôpital de campagne : spécialités et directeur désigné (ADR 0035)", () => {
  const board = { defaultKind: "mil_field" as const, defaultLl: [-8.25, 31.22] as [number, number] };
  it("un déploiement envoie les spécialités dans l'ordre de la liste et le matricule du directeur", () => {
    const d = { ...fieldDraftOf(board), nom: "HMC Test", cap: "40", specialties: ["orthopedie" as const, "urgences" as const], lead: { matricule: "s.moutaouakil", nom: "Saïd Moutaouakil" } };
    const body = newFieldBody(d);
    expect(body.specialties).toEqual(["urgences", "orthopedie"]);
    expect(body.lead).toBe("s.moutaouakil");
    const nu = newFieldBody({ ...fieldDraftOf(board), nom: "HMC Nu", cap: "10" });
    expect(nu).not.toHaveProperty("specialties");
    expect(nu).not.toHaveProperty("lead");
  });

  it("une modification n'envoie spécialités et directeur que s'ils changent", () => {
    const h = camp({ specialties: ["urgences", "rea"], lead: { matricule: "s.moutaouakil", nom: "Saïd Moutaouakil", at }, history: [] });
    const d = fieldDraftOf(board, h);
    expect(d.lead).toEqual({ matricule: "s.moutaouakil", nom: "Saïd Moutaouakil" });
    expect(fieldChangeBody(h, d)).toBeNull();
    expect(fieldChangeBody(h, { ...d, specialties: ["rea", "urgences"] })).toBeNull();
    expect(fieldChangeBody(h, { ...d, specialties: ["chirurgie", "urgences"] })).toEqual({ specialties: ["urgences", "chirurgie"] });
    expect(fieldChangeBody(h, { ...d, lead: null })).toEqual({ lead: "" });
  });
});
