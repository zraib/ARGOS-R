import { describe, expect, it } from "vitest";
import {
  assignableBeds,
  careTeams,
  engagedByHolder,
  fleetOf,
  freeIcu,
  holderEngagements,
  hospitalLoad,
  hospitalOccupancy,
  loadOfOccupancy,
  networkFigures,
  hospitalChangeBody,
  hospitalFiguresOf,
  hospitalFiguresProblem,
  identificationTeams,
  morgueChangeBody,
  morgueDraftOf,
  morgueProblem,
  staffingOf,
} from "@/lib/soins";
import type { MemberView, VehicleView } from "@/lib/roster";
import type { EngagementView } from "@/lib/registres";
import type { Hospital, MorgueSite } from "@/lib/types";

const at = "2026-12-15T08:00:00.000Z";
let seq = 0;
const person = (over: Partial<MemberView> = {}): MemberView => ({
  id: `PE-${++seq}`,
  holderKind: "hospital",
  holderId: "H4",
  matricule: `M-${seq}`,
  grade: "",
  nom: `Personne ${seq}`,
  category: "paramedical",
  fonction: "",
  spec: "",
  skills: [],
  phone: "",
  status: "available",
  note: "",
  engagement: null,
  createdAt: at,
  updatedAt: at,
  history: [],
  ...over,
});
const vehicle = (over: Partial<VehicleView> = {}): VehicleView => ({
  id: `VH-${++seq}`,
  holderKind: "hospital",
  holderId: "H4",
  plate: `SAN-${seq}`,
  kind: "ambulance",
  model: "",
  status: "available",
  note: "",
  engagement: null,
  createdAt: at,
  updatedAt: at,
  history: [],
  ...over,
});
const engagement = { engagementId: "AF-1", incidentId: "INC-1", incidentLabel: "Séisme", mission: "", since: at, by: "x", byName: "X" };

describe("soins — effectif", () => {
  it("compte par catégorie et par disponibilité ; un engagé n'est pas libre", () => {
    const s = staffingOf([
      person({ category: "medical" }),
      person({ category: "medical", status: "deployed", engagement }),
      person(),
      person({ status: "rest" }),
      person({ category: "support", status: "unavailable" }),
    ]);
    expect(s).toMatchObject({ total: 5, medical: 2, paramedical: 2, other: 1, free: 2, engaged: 1, rest: 1, unavailable: 1 });
  });
});

describe("soins — équipes formables", () => {
  const bloc = [
    person({ category: "medical", fonction: "Chirurgien orthopédiste", spec: "Chirurgie orthopédique" }),
    person({ category: "medical", fonction: "Anesthésiste-réanimateur", spec: "Anesthésie-réanimation" }),
    person({ category: "paramedical", fonction: "Infirmière de bloc", spec: "Bloc opératoire" }),
  ];

  it("une équipe chirurgicale demande un chirurgien, un anesthésiste et un infirmier de bloc libres", () => {
    expect(careTeams(bloc, []).surgical).toBe(1);
    const sansBloc = careTeams(bloc.slice(0, 2), []);
    expect(sansBloc.surgical).toBe(0);
    expect(sansBloc.surgicalLimit).toBe("bloc");
  });

  it("un chirurgien engagé ou au repos ne compte pas", () => {
    const [chir, ...rest] = bloc;
    expect(careTeams([{ ...chir, status: "deployed", engagement }, ...rest], []).surgical).toBe(0);
    expect(careTeams([{ ...chir, status: "rest" }, ...rest], []).surgicalLimit).toBe("surgeon");
  });

  it("un infirmier anesthésiste tient le rôle d'anesthésie, une seule fois", () => {
    const team = [bloc[0], person({ fonction: "Infirmier anesthésiste", spec: "Anesthésie" }), bloc[2]];
    expect(careTeams(team, []).surgical).toBe(1);
    expect(careTeams(team, []).free).toMatchObject({ surgeon: 1, anesthesia: 1, bloc: 1 });
  });

  it("une équipe projetable demande un médecin, un infirmier (pas un technicien) et un véhicule sanitaire libres", () => {
    const people = [person({ category: "medical", fonction: "Médecin urgentiste" }), person({ fonction: "Infirmier urgentiste", spec: "Urgences" }), person({ fonction: "Technicien de laboratoire", spec: "Biologie" })];
    expect(careTeams(people, [vehicle()]).projectable).toBe(1);
    expect(careTeams(people, [vehicle({ status: "maintenance" })]).projectableLimit).toBe("vehicle");
    expect(careTeams(people, [vehicle({ kind: "truck" })]).projectable).toBe(0);
    expect(careTeams(people.slice(0, 1).concat(people[2]), [vehicle()]).projectableLimit).toBe("nurse");
  });

  it("une équipe d'identification : un médecin légiste et un technicien libres", () => {
    const site = [
      person({ category: "forensic", fonction: "Médecin légiste", spec: "Médecine légale" }),
      person({ category: "forensic", fonction: "Technicien d'identification", spec: "Identification" }),
      person({ category: "social", fonction: "Accompagnante des familles" }),
    ];
    expect(identificationTeams(site)).toMatchObject({ teams: 1, free: { legiste: 1, technician: 1 } });
    expect(identificationTeams(site.slice(1)).limit).toBe("legiste");
  });
});

describe("soins — véhicules et engagements", () => {
  it("compte les véhicules libres, engagés, immobilisés", () => {
    const f = fleetOf([vehicle(), vehicle({ status: "engaged", engagement }), vehicle({ status: "out_of_service" }), vehicle({ kind: "truck" })]);
    expect(f).toEqual({ total: 4, free: 2, engaged: 1, down: 1, sanitary: 3 });
  });

  it("garde les engagements ouverts de l'entité, la relève et les incidents clos d'abord", () => {
    const e = (over: Partial<EngagementView>): EngagementView =>
      ({ id: "AF", kind: "person", status: "open", holderKind: "hospital", holderId: "H4", hours: 1, relief: false, incidentOpen: true, ...over }) as EngagementView;
    const rows = holderEngagements(
      [e({ id: "a", hours: 3 }), e({ id: "b", relief: true, hours: 14 }), e({ id: "c", holderId: "H1" }), e({ id: "d", status: "released" }), e({ id: "f", incidentOpen: false, hours: 2 })],
      "hospital",
      "H4",
    );
    expect(rows.map((x) => x.id)).toEqual(["b", "f", "a"]);
  });
});

describe("soins — modifier un établissement et un site", () => {
  const h = { id: "H4", nom: "HM Avicenne", ville: "Marrakech", lits: 420, occ: 388, rea: 36, reaOcc: 34, staff: 560, amb: 18, heli: 2, x: 0, y: 0, ll: [0, 0] } as Hospital;

  it("n'envoie que les chiffres changés, refuse plus d'occupés que de lits", () => {
    const f = hospitalFiguresOf(h);
    expect(hospitalChangeBody(h, f)).toBeNull();
    expect(hospitalChangeBody(h, { ...f, occ: 400, amb: 20 })).toEqual({ occ: 400, amb: 20 });
    expect(hospitalFiguresProblem({ ...f, occ: 421 })).toBe("occ");
    expect(hospitalFiguresProblem({ ...f, reaOcc: 37 })).toBe("rea");
    expect(hospitalFiguresProblem({ ...f, lits: 0, occ: 0 })).toBe("beds");
  });

  it("un site « plein » se modifie comme opérationnel ; le nom compte deux caractères", () => {
    const site = { id: "M2", nom: "Chambre mortuaire", ville: "Marrakech", capacity: 14, staff: 6, statut: "full", type: "hospital" } as MorgueSite;
    const d = morgueDraftOf(site);
    expect(d.statut).toBe("op");
    expect(morgueChangeBody(site, d)).toBeNull();
    expect(morgueChangeBody(site, { ...d, nom: "  Chambre  mortuaire HM ", capacity: 20 })).toEqual({ nom: "Chambre mortuaire HM", capacity: 20 });
    expect(morgueProblem({ ...d, nom: " x " })).toBe("name");
  });
});

describe("soins — le réseau de soins dans la console Hospinet", () => {
  const h = (over: Partial<Hospital>): Hospital =>
    ({ id: "H1", nom: "HM", ville: "Rabat", lits: 100, occ: 50, rea: 10, reaOcc: 4, staff: 200, amb: 4, heli: 0, x: 0, y: 0, ll: [0, 0], reportedAt: at, ...over }) as Hospital;

  it("range la charge sur les paliers de la synthèse (92 % saturé, 75 % tendu)", () => {
    expect(loadOfOccupancy(null)).toBe("unknown");
    expect(loadOfOccupancy(74)).toBe("ok");
    expect(loadOfOccupancy(75)).toBe("tight");
    expect(loadOfOccupancy(91)).toBe("tight");
    expect(loadOfOccupancy(92)).toBe("saturated");
    expect(hospitalLoad(h({ occ: 92 }))).toBe("saturated");
    expect(hospitalOccupancy(h({ lits: 0, occ: 0 }))).toBe(0);
  });

  it("ne donne ni lits libres ni charge à un établissement qui n'a rien déclaré", () => {
    const muet = h({ reportedAt: undefined, occ: 0 });
    expect(hospitalOccupancy(muet)).toBeNull();
    expect(hospitalLoad(muet)).toBe("unknown");
    expect(assignableBeds(muet)).toBeNull();
    expect(freeIcu(muet)).toBeNull();
  });

  it("retire les lits réservés des lits libres, sans descendre sous zéro", () => {
    expect(assignableBeds(h({ occ: 80, reserved: 5 }))).toBe(15);
    expect(assignableBeds(h({ occ: 98, reserved: 5 }))).toBe(0);
    expect(freeIcu(h({ rea: 10, reaOcc: 12 }))).toBe(0);
  });

  it("compte le réseau sur les seuls établissements déclarés", () => {
    const f = networkFigures([h({ id: "A", occ: 95 }), h({ id: "B", occ: 50, reserved: 10 }), h({ id: "C", reportedAt: undefined, lits: 500, occ: 0 })]);
    expect(f.declared).toBe(2);
    expect(f.beds).toBe(200);
    expect(f.free).toBe(5 + 40);
    expect(f.icuFree).toBe(12);
    expect(f.occupancy).toBe(73);
    expect(f.byLoad).toEqual({ ok: 1, tight: 0, saturated: 1, unknown: 1 });
    expect(networkFigures([]).occupancy).toBeNull();
  });

  it("lit le registre par établissement : la relève d'abord, puis les plus engagés", () => {
    const e = (over: Partial<EngagementView>): EngagementView =>
      ({ id: "x", kind: "person", status: "open", holderKind: "hospital", holderId: "H4", holderName: "HM Avicenne", hours: 1, relief: false, incidentOpen: true, ...over }) as EngagementView;
    const rows = engagedByHolder(
      [
        e({ id: "a" }),
        e({ id: "b", kind: "vehicle" }),
        e({ id: "c", holderId: "H1", holderName: "HM Mohammed V", relief: true }),
        e({ id: "d", holderKind: "unit", holderId: "U2" }),
        e({ id: "f", status: "released" }),
      ],
      "hospital",
    );
    expect(rows.map((r) => r.id)).toEqual(["H1", "H4"]);
    expect(rows[1]).toMatchObject({ total: 2, people: 1, vehicles: 1, relief: 0 });
  });
});
