import { describe, expect, it } from "vitest";
import type { Shelter } from "@/lib/data/modules";
import { NEARBY_KM, shareRows, type ShareSources } from "@/lib/shares";
import type { FieldHospital, Hospital, Incident, MorgueSite, Unit } from "@/lib/types";

// ============================================================================
// Ce que le panneau « Partage avec les civils » propose : les moyens militaires
// qui servent l'incident, ceux déjà partagés, les lieux militaires des environs.
// Un moyen civil n'y paraît jamais : les civils le voient déjà.
// ============================================================================

const LL: [number, number] = [-8, 31];
const inc = (over: Partial<Incident> = {}) => ({ id: "INC-1", ll: LL, responders: { units: ["U1", "U2"], hospitals: ["H1"], morgues: ["M1"] }, ...over }) as Incident;
const src: ShareSources = {
  units: [
    { id: "U1", nom: "Génie", ville: "Marrakech", corps: "far", ll: LL },
    { id: "U2", nom: "Secours", ville: "Marrakech", corps: "pc", ll: LL },
    { id: "U3", nom: "Brigade", ville: "Marrakech", corps: "gr", ll: LL },
    { id: "U4", nom: "Réserve", ville: "Agadir", corps: "far", ll: LL },
  ] as Unit[],
  hospitals: [
    { id: "H1", nom: "Hôpital militaire", ville: "Marrakech", kind: "mil", ll: LL },
    { id: "H2", nom: "Hôpital civil", ville: "Marrakech", kind: "civ", ll: LL },
  ] as Hospital[],
  fieldHosps: [
    { id: "FH-1", nom: "Campagne proche", hid: "", kind: "mil_field", ll: [-8.2, 31] },
    { id: "FH-2", nom: "Campagne loin", hid: "", kind: "mil_field", ll: [-2, 34] },
  ] as FieldHospital[],
  morgues: [{ id: "M1", nom: "Morgue de l'hôpital", ville: "Marrakech", hospitalId: "H1", ll: LL }] as MorgueSite[],
  shelters: [
    { id: "S1", nom: "Abri militaire", ville: "Asni", side: "military", incidentId: "INC-1", ll: LL },
    { id: "S2", nom: "Abri civil", ville: "Asni", incidentId: "INC-1", ll: LL },
  ] as Shelter[],
  engagements: [{ id: "MS-1", unitId: "U3", incidentId: "INC-1", reason: "", state: "issued", at: "" }],
};

describe("les moyens à partager", () => {
  it("liste les militaires qui servent l'incident, par la fiche, par un ordre ou par rattachement", () => {
    const { rows } = shareRows(inc(), src);
    expect(rows.map((r) => `${r.kind}:${r.id}`)).toEqual(["unit:U1", "unit:U3", "hospital:H1", "morgue:M1", "shelter:S1"]);
    expect(rows.every((r) => r.serving && !r.shared)).toBe(true);
  });

  it("garde en dernier un moyen partagé qui ne sert plus l'incident, pour qu'on puisse le cacher", () => {
    const { rows } = shareRows(inc({ shares: [{ kind: "unit", id: "U4", by: "x", at: "" }, { kind: "hospital", id: "H1", by: "x", at: "" }] }), src);
    expect(rows.at(-1)).toMatchObject({ id: "U4", shared: true, serving: false });
    expect(rows.find((r) => r.id === "H1")).toMatchObject({ shared: true, serving: true });
  });

  it("propose les lieux militaires des environs, jamais une unité qui ne sert pas", () => {
    const { nearby } = shareRows(inc({ responders: { units: [], hospitals: [] } }), src);
    expect(nearby.map((r) => r.id)).toEqual(["H1", "M1", "FH-1"]);
    expect(nearby.every((r) => (r.km ?? Infinity) <= NEARBY_KM)).toBe(true);
  });
});
