import { dutyBasis, incidentOfChannel, operationChannels, standingNetworks, type DutyChannel, type Operation, type Seat } from "@/modules/comms/domain/channels";
import type { Role } from "@/shared/permissions";

const REGION = "Marrakech-Safi";
const seat = (role: Role, over: Partial<Seat> = {}): Seat => ({ username: `t-${role}`, role, side: "military", region: REGION, reaches: () => true, ...over });
const far = (role: Role, over: Partial<Seat> = {}) => seat(role, { incident: "INC-1", ...over });
const civil = (role: Role, over: Partial<Seat> = {}) => seat(role, { side: "civil", ...over });

const op = (over: Partial<Operation> = {}): Operation => ({
  id: "INC-1", titre: "Séisme", region: REGION, closed: false, far: { base: "INC-1", ended: false },
  tactical: [{ id: "PCT-1", zone: "Nord", seats: ["chef.nord"] }, { id: "PCT-2", zone: "Sud", seats: ["chef.sud"] }], ...over,
});
const of = (channels: DutyChannel[], s: Seat) => Object.fromEntries(channels.flatMap((c) => (dutyBasis(c, s) ? [[c.id.replace("i-inc-1-", ""), dutyBasis(c, s)]] : [])));

describe("Communication — les canaux d'une opération", () => {
  it("avant l'activation d'un PC FAR, deux canaux : le commun et le militaire", () => {
    const channels = operationChannels(op({ far: undefined, tactical: [] }));
    expect(channels.map((c) => [c.id, c.audience])).toEqual([["i-inc-1-commun", "joint"], ["i-inc-1-militaire", "military"]]);
  });

  it("l'activation ouvre le réseau du PC FAR, un réseau par PC tactique et les cinq liaisons", () => {
    expect(operationChannels(op()).map((c) => c.id.replace("i-inc-1-", ""))).toEqual([
      "commun", "militaire", "far", "pct-1", "pct-2", "l-chefs", "l-operations", "l-logistique", "l-planification", "l-securite",
    ]);
  });

  it("chaque cellule entre dans la liaison de ses parallèles, et nulle part ailleurs", () => {
    const channels = operationChannels(op());
    expect(of(channels, far("far_logistique"))).toEqual({ commun: "member", militaire: "member", far: "member", "l-logistique": "member" });
    expect(of(channels, civil("pco_logistique"))).toEqual({ commun: "member", "l-logistique": "member" });
    expect(of(channels, civil("pco_technique"))).toEqual({ commun: "member", "l-planification": "member" });
    expect(of(channels, civil("pco_secretariat"))).toEqual({ commun: "member", "l-chefs": "member" });
    // Personne ne fait face à la cellule communication du PC opérationnel (réponse 17).
    expect(of(channels, civil("pco_communication"))).toEqual({ commun: "member" });
    // La sécurité du PC tactique fait face à l'ordre public et au renseignement du PC FAR (réponse 15).
    expect(of(channels, far("pct_securite", { username: "chef.nord" }))).toEqual({ commun: "member", militaire: "member", "pct-1": "member", "l-securite": "member", "l-planification": "member" });
  });

  it("un PC opérationnel d'une autre région n'entre pas dans les liaisons", () => {
    expect(of(operationChannels(op()), civil("pco_logistique", { region: "Oriental", reaches: () => false }))).toEqual({});
  });

  it("les chefs de leurs PC lisent les liaisons pour trancher, le COIA et le Wali au-dessus", () => {
    const channels = operationChannels(op());
    expect(of(channels, far("far_chef"))).toMatchObject({ far: "member", "pct-1": "command", "pct-2": "command", "l-chefs": "member", "l-logistique": "command" });
    expect(of(channels, seat("coia", { region: undefined }))).toMatchObject({ far: "command", "l-logistique": "command", commun: "member" });
    expect(of(channels, civil("wali"))).toEqual({ commun: "member", "l-chefs": "command", "l-operations": "command", "l-logistique": "command", "l-planification": "command", "l-securite": "command" });
  });

  it("un compte civil n'entre dans aucun canal militaire, quelle que soit sa portée", () => {
    for (const role of ["interieur", "wali", "pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication", "resp_hospital", "resp_shelter"] as Role[]) {
      for (const c of [...operationChannels(op()), ...standingNetworks([REGION])]) if (c.audience === "military") expect(dutyBasis(c, civil(role))).toBeUndefined();
    }
  });

  it("un officier du PC tactique entre dans le poste où il siège ; sans poste nommé, dans le premier", () => {
    const channels = operationChannels(op());
    expect(of(channels, far("pct_operations", { username: "CHEF.SUD" }))).toMatchObject({ "pct-2": "member" });
    expect(of(channels, far("pct_operations", { username: "chef.sud" }))["pct-1"]).toBeUndefined();
    expect(of(channels, far("pct_operations"))).toMatchObject({ "pct-1": "member" });
  });

  it("PC FAR terminé : ses canaux se ferment, le commun et le militaire restent ; incident clos : tout se ferme", () => {
    const closed = (o: Operation) => operationChannels(o).filter((c) => c.closed).length;
    expect(closed(op({ far: { base: "INC-1", ended: true } }))).toBe(8);
    expect(closed(op({ closed: true }))).toBe(10);
  });

  it("un PC FAR qui conduit un second incident garde un seul réseau, et entre dans les liaisons du second", () => {
    const second = operationChannels({ ...op({ far: { base: "INC-1", ended: false }, tactical: [] }), id: "INC-2" });
    expect(second.map((c) => c.id)).not.toContain("i-inc-2-far");
    expect(dutyBasis(second.find((c) => c.id === "i-inc-2-l-logistique")!, far("far_logistique"))).toBe("member");
  });

  it("le superadministrateur contrôle tout, sans être membre", () => {
    const all = [...operationChannels(op()), ...standingNetworks([REGION])];
    expect(all.filter((c) => dutyBasis(c, seat("superadmin", { reaches: () => false })) === "observer")).toHaveLength(all.length);
  });
});

describe("Communication — les réseaux permanents", () => {
  const nets = standingNetworks([REGION, "Oriental"]);
  const ids = (s: Seat) => nets.filter((c) => dutyBasis(c, s) === "member").map((c) => c.id);

  it("chacun entre dans celui de sa fonction, dans sa région", () => {
    expect(ids(seat("coia", { region: undefined }))).toEqual(["n-commandement"]);
    expect(ids(seat("place_arme"))).toEqual(["n-commandement", "n-resp-militaires-marrakech-safi"]);
    expect(ids(civil("wali"))).toEqual(["n-autorites-civiles", "n-pco-marrakech-safi"]);
    expect(ids(civil("pco_logistique"))).toEqual(["n-pco-marrakech-safi", "n-resp-civils-marrakech-safi"]);
    expect(ids(seat("resp_unit"))).toEqual(["n-resp-militaires-marrakech-safi"]);
    expect(ids(civil("resp_hospital"))).toEqual(["n-resp-civils-marrakech-safi"]);
    // Le responsable d'un parc de matériel n'a que la messagerie, mais il l'a (réponse 85).
    expect(ids(seat("resp_equipment", { region: "Oriental" }))).toEqual(["n-resp-militaires-oriental"]);
  });

  it("lit l'incident dans l'identifiant d'un canal d'opération", () => {
    expect(incidentOfChannel("i-inc-2616-l-chefs")).toBe("INC-2616");
    expect(incidentOfChannel("n-commandement")).toBeUndefined();
  });
});
