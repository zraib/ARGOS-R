import { describe, expect, it } from "vitest";
import {
  applySuggestion,
  categoryCounts,
  engagementIncidents,
  groupSuggestions,
  hasFacet,
  holderKindCounts,
  holdersWithPeople,
  openPersonEngagements,
  peopleKpis,
  personName,
  reliefProgress,
  staffByHolderKind,
  statusCounts,
  telHref,
} from "@/lib/annuaire";
import { NO_PEOPLE_FILTER, type EngagementView, type PersonCard } from "@/lib/registres";
import { PERSON_CATEGORIES } from "@/lib/roster";

const at = "2026-12-15T08:00:00.000Z";
const person = (over: Partial<PersonCard> = {}): PersonCard => ({
  id: "PE-1",
  holderKind: "unit",
  holderId: "U2",
  holderName: "3e Bataillon du Génie",
  holderCity: "Marrakech",
  matricule: "MLE-1",
  grade: "Sgt.",
  nom: "K. Naciri",
  category: "rescue",
  fonction: "Sapeur",
  spec: "Déblaiement",
  skills: ["Étaiement"],
  phone: "",
  status: "available",
  note: "",
  createdAt: at,
  updatedAt: at,
  engagement: null,
  ...over,
});
const engaged = (id: string, incidentId: string) =>
  person({
    id,
    status: "deployed",
    engagement: { engagementId: `AF-${id}`, incidentId, incidentLabel: `${incidentId} · Séisme`, mission: "", since: at, by: "pc", byName: "PC" },
  });
const engagement = (over: Partial<EngagementView> = {}): EngagementView => ({
  id: "AF-1",
  kind: "person",
  incidentId: "INC-1",
  status: "open",
  label: "Sgt. K. Naciri",
  resourceId: "PE-1",
  detail: "",
  holderKind: "unit",
  holderId: "U2",
  holderName: "3e Bataillon du Génie",
  incidentLabel: "INC-1 · Séisme",
  mission: "",
  qty: 1,
  assignedAt: at,
  assignedBy: "pc",
  assignedByName: "PC",
  releasedAt: null,
  releasedBy: null,
  releasedByName: null,
  back: null,
  returned: null,
  releaseNote: "",
  hours: 4,
  relief: false,
  incidentOpen: true,
  ...over,
});

const people = [
  person(),
  person({ id: "PE-2", nom: "S. Idrissi", category: "medical", holderKind: "hospital", holderId: "H4", holderName: "CHU Mohammed VI", holderCity: "Marrakech", skills: ["Réanimation"] }),
  engaged("PE-3", "INC-1"),
  person({ id: "PE-4", status: "rest", holderKind: "shelter", holderId: "AB-01", holderName: "Complexe sportif Amizmiz", category: "social" }),
];

describe("personnel — chiffres de tête", () => {
  it("compte inscrits, libres, engagés, relèves dues et engagements sur incident clos", () => {
    const open = [engagement(), engagement({ id: "AF-2", relief: true }), engagement({ id: "AF-3", incidentOpen: false }), engagement({ id: "AF-4", kind: "vehicle", relief: true })];
    const k = peopleKpis(people, open);
    expect(k).toMatchObject({ total: 4, free: 2, engaged: 1, relief: 1, stale: 1 });
  });
});

describe("personnel — filtres", () => {
  it("liste les entités qui tiennent du personnel, par nature puis par nom", () => {
    const h = holdersWithPeople(people);
    expect(h.map((x) => x.key)).toEqual(["unit:U2", "hospital:H4", "shelter:AB-01"]);
    expect(h[0].n).toBe(2);
    expect(holdersWithPeople(people, "hospital").map((x) => x.id)).toEqual(["H4"]);
  });

  it("chaque compteur dit ce qu'on obtiendra en cliquant, les autres filtres en place", () => {
    const f = { ...NO_PEOPLE_FILTER, holderKind: "unit" as const };
    const s = statusCounts(people, f);
    expect(s).toMatchObject({ all: 2, free: 1, engaged: 1, deployed: 1, rest: 0 });
    expect(categoryCounts(people, f, PERSON_CATEGORIES).rescue).toBe(2);
    // Le compteur des natures ignore le filtre de nature lui-même.
    expect(holderKindCounts(people, f)).toMatchObject({ unit: 2, hospital: 1, shelter: 1, morgue: 0 });
    expect(hasFacet(f)).toBe(true);
    expect(hasFacet({ ...NO_PEOPLE_FILTER, q: "x" })).toBe(false);
  });

  it("une suggestion d'entité pose le filtre « Entité », les autres remplacent la saisie", () => {
    const f = applySuggestion({ ...NO_PEOPLE_FILTER, q: "chu" }, { kind: "holder", value: "CHU Mohammed VI", count: 1 }, people);
    expect(f).toMatchObject({ q: "", holderKind: "hospital", holder: "hospital:H4" });
    expect(applySuggestion(NO_PEOPLE_FILTER, { kind: "skill", value: "Réanimation", count: 1 }, people).q).toBe("Réanimation");
  });

  it("range les suggestions par famille", () => {
    const g = groupSuggestions([
      { kind: "name", value: "R. Rahmouni", count: 1 },
      { kind: "spec", value: "Réanimation", count: 3 },
      { kind: "skill", value: "Réanimation pédiatrique", count: 1 },
    ]);
    expect(g.map((x) => x.kind)).toEqual(["spec", "skill", "name"]);
  });
});

describe("personnel — analyse et engagements", () => {
  it("effectif par nature d'entité : libres, engagés, autres", () => {
    expect(staffByHolderKind(people)).toEqual([
      { kind: "unit", total: 2, free: 1, engaged: 1, other: 0 },
      { kind: "hospital", total: 1, free: 1, engaged: 0, other: 0 },
      { kind: "shelter", total: 1, free: 0, engaged: 0, other: 1 },
    ]);
  });

  it("les engagements de personnes, les plus anciens d'abord, par incident", () => {
    const open = [engagement({ id: "AF-1", hours: 3 }), engagement({ id: "AF-2", hours: 30, incidentId: "INC-2", incidentLabel: "INC-2 · Crue" }), engagement({ id: "AF-3", kind: "stock" })];
    expect(openPersonEngagements(open).map((e) => e.id)).toEqual(["AF-2", "AF-1"]);
    expect(openPersonEngagements(open, "INC-1").map((e) => e.id)).toEqual(["AF-1"]);
    expect(engagementIncidents(open).map((i) => [i.id, i.n])).toEqual([["INC-1", 1], ["INC-2", 1]]);
  });

  it("jauge de relève bornée, nom affiché, numéro composable", () => {
    expect(reliefProgress(6, 12)).toBe(0.5);
    expect(reliefProgress(30, 12)).toBe(1);
    expect(personName({ grade: "", nom: "A. Ait Lahcen" })).toBe("A. Ait Lahcen");
    expect(telHref("+212 6 61-00 (00) 00")).toBe("tel:+212661000000");
    expect(telHref("4101")).toBe("tel:4101");
  });
});
