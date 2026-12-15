import { describe, expect, it } from "vitest";
import {
  MEMBER_STATUSES,
  VEHICLE_STATUSES,
  countBy,
  filterMembers,
  filterVehicles,
  historyOf,
  memberChangeBody,
  memberDraftOf,
  memberProblem,
  newMemberBody,
  newVehicleBody,
  vehicleChangeBody,
  vehicleDraftOf,
  vehicleProblem,
  type MemberView,
  type VehicleView,
} from "@/lib/roster";

const at = "2026-12-15T08:00:00.000Z";
const member = (over: Partial<MemberView> = {}): MemberView => ({
  id: "PE-1",
  unitId: "U2",
  matricule: "MLE-20560",
  grade: "Adj.",
  nom: "R. Rahmouni",
  fonction: "Sapeur sauveteur",
  spec: "Déblaiement",
  status: "deployed",
  note: "",
  createdAt: at,
  updatedAt: at,
  history: [{ kind: "added", at, by: "cv", byName: "Cdt. H. Alaoui" }],
  ...over,
});
const vehicle = (over: Partial<VehicleView> = {}): VehicleView => ({
  id: "VH-1",
  unitId: "U2",
  plate: "21-0233",
  kind: "engineering",
  model: "Pelle hydraulique",
  status: "engaged",
  note: "",
  createdAt: at,
  updatedAt: at,
  history: [],
  ...over,
});

describe("liste nominative et parc — lectures", () => {
  it("compte par disponibilité et par état, zéro compris", () => {
    const counts = countBy([member(), member({ id: "PE-2", status: "rest" }), member({ id: "PE-3" })], MEMBER_STATUSES);
    expect(counts).toEqual({ deployed: 2, available: 0, rest: 1, unavailable: 0 });
    expect(countBy([vehicle()], VEHICLE_STATUSES).engaged).toBe(1);
  });

  it("filtre par disponibilité et cherche sans tenir compte des accents ni de la casse", () => {
    const list = [member(), member({ id: "PE-2", nom: "H. Sebti", spec: "Génie", status: "available" })];
    expect(filterMembers(list, "genie", "all").map((m) => m.id)).toEqual(["PE-2"]);
    expect(filterMembers(list, "", "deployed").map((m) => m.id)).toEqual(["PE-1"]);
    expect(filterMembers(list, "mle-20560", "all")).toHaveLength(2);
    expect(filterVehicles([vehicle(), vehicle({ id: "VH-2", plate: "21-0241", model: "Chargeuse", status: "maintenance" })], "CHARG", "all").map((v) => v.id)).toEqual(["VH-2"]);
  });

  it("l'historique se lit du plus récent au plus ancien", () => {
    const m = member({ history: [{ kind: "added", at, by: "a", byName: "A" }, { kind: "status", at: "2026-12-15T09:00:00.000Z", by: "a", byName: "A", from: "available", to: "deployed" }] });
    expect(historyOf(m).map((e) => e.kind)).toEqual(["status", "added"]);
    expect(m.history[0].kind).toBe("added");
  });
});

describe("liste nominative et parc — saisie", () => {
  it("une personne demande un matricule et un nom, et un matricule libre dans la liste", () => {
    const d = memberDraftOf("U2");
    expect(d).toMatchObject({ unitId: "U2", status: "available" });
    expect(memberProblem(d)).toBe("required");
    expect(memberProblem({ ...d, matricule: "M-1", nom: "  " })).toBe("required");
    expect(memberProblem({ ...d, matricule: " mle-20560 ", nom: "X" }, ["MLE-20560"])).toBe("duplicate");
    expect(memberProblem({ ...d, matricule: "M-1", nom: "X" }, ["MLE-20560"])).toBeNull();
  });

  it("un véhicule demande une immatriculation et une catégorie", () => {
    const d = vehicleDraftOf("U2");
    expect(vehicleProblem({ ...d, plate: "21-1" })).toBe("required");
    expect(vehicleProblem({ ...d, plate: "21-1", kind: "truck" })).toBeNull();
    expect(vehicleProblem({ ...d, plate: "21-0233", kind: "truck" }, ["21-0233"])).toBe("duplicate");
  });

  it("l'inscription envoie le texte nettoyé, l'identifiant en majuscules, sans champs vides", () => {
    const body = newMemberBody({ ...memberDraftOf("U2"), matricule: " mle-1 ", nom: " K.  Naciri ", grade: "", spec: " Génie " });
    expect(body).toEqual({ matricule: "MLE-1", nom: "K. Naciri", status: "available", spec: "Génie" });
    expect(newVehicleBody({ ...vehicleDraftOf("U2"), plate: "21-9a", kind: "ambulance", model: " " })).toEqual({ plate: "21-9A", kind: "ambulance", status: "available" });
  });

  it("une modification n'envoie que ce qui change ; rien de changé, rien à envoyer", () => {
    const m = member();
    expect(memberChangeBody(m, memberDraftOf("U2", m))).toBeNull();
    expect(memberChangeBody(m, { ...memberDraftOf("U2", m), nom: " R.  Rahmouni " })).toBeNull();
    expect(memberChangeBody(m, { ...memberDraftOf("U2", m), status: "rest", unitId: "U4", note: "Blessé" })).toEqual({ status: "rest", unitId: "U4", note: "Blessé" });
    const v = vehicle();
    expect(vehicleChangeBody(v, vehicleDraftOf("U2", v))).toBeNull();
    expect(vehicleChangeBody(v, { ...vehicleDraftOf("U2", v), plate: "21-0233 b", status: "available" })).toEqual({ plate: "21-0233 B", status: "available" });
  });
});
