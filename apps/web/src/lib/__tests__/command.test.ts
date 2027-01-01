import { describe, expect, it } from "vitest";
import { awaitingFar, commandGestures, farState, lacksLogistics, mayTakeFrom, nearestMilitary, noteRequired, pressingGesture, standingFar, tacticalPosts, unitChains, type CommandAccount } from "@/lib/command";
import { toDecide, type SignalsBoardView } from "@/lib/signals";
import type { Role } from "@/lib/roles";
import type { Incident, Mission, Unit } from "@/lib/types";

const act = (by = "x") => ({ by, byName: by, at: "2026-12-31T08:00:00Z" });
const incident = (over: Partial<Incident> = {}) => ({ id: "INC-1", st: "prog", ll: [-8, 31], ...over }) as Incident;
const far = (over: object = {}) => ({ activated: act("a.berrami"), seats: [{ matricule: "t.mansouri", name: "Gén. T. Mansouri", role: "far_chef" }], ...over });
const pct = (zone = "") => ({ id: `PCT-${zone || 1}`, zone, installed: act(), seats: [] });

/** Les droits du serveur sur le dispositif et la clôture, pour les rôles que ces règles distinguent. */
const RIGHTS: Partial<Record<Role, string[]>> = {
  coia: ["command:create", "command:update", "closure:update"],
  interieur: ["command:create", "closure:create", "closure:update"],
  strategic: ["closure:update"],
  far_chef: ["command:update", "closure:create"],
  pct_chef: ["closure:create"],
  wali: [],
};
const me = (role: Role, matricule = "moi"): CommandAccount => ({ role, matricule, can: (p) => !!RIGHTS[role]?.includes(p) });

describe("où en est le dispositif", () => {
  it("aucun, demandé, actif, fin proposée, terminé", () => {
    expect(farState(incident())).toBe("none");
    expect(farState(incident({ command: { requested: act() } }))).toBe("requested");
    expect(farState(incident({ command: { requested: act(), far: far() } }))).toBe("active");
    expect(farState(incident({ command: { far: far({ endProposed: act() }) } }))).toBe("end_proposed");
    expect(farState(incident({ command: { far: far({ endProposed: act(), ended: act() }) } }))).toBe("ended");
  });
  it("une demande ne reste pas en attente sur un incident clos", () => {
    expect(awaitingFar(incident({ command: { requested: act() } }))).toBe(true);
    expect(awaitingFar(incident({ st: "closed", command: { requested: act() } }))).toBe(false);
  });
  it("les PC tactiques d'un PC FAR terminé ne tiennent plus rien", () => {
    expect(tacticalPosts(incident({ command: { far: far(), tactical: [pct()] } }))).toHaveLength(1);
    expect(tacticalPosts(incident({ command: { far: far({ ended: act() }), tactical: [pct()] } }))).toHaveLength(0);
  });
});

describe("les gestes proposés", () => {
  it("le COIA active, le Ministère de l'Intérieur demande, le Wali ne fait ni l'un ni l'autre", () => {
    expect(commandGestures(incident(), me("coia"))[0]).toBe("activate");
    expect(commandGestures(incident(), me("interieur"))).toContain("request");
    expect(commandGestures(incident({ command: { requested: act() } }), me("interieur"))).not.toContain("request");
    expect(commandGestures(incident(), me("wali"))).toEqual([]);
  });
  it("le chef du PC FAR propose la fin, le COIA la décide", () => {
    const i = incident({ command: { far: far(), tactical: [pct()] } });
    expect(commandGestures(i, me("far_chef"))).toEqual(["tactical", "closure_proposal", "end_proposal"]);
    expect(commandGestures(i, me("coia"))).toEqual(["tactical", "end"]);
  });
  it("un seul geste ressort : celui que l'incident attend de ce compte", () => {
    const pressing = (i: Parameters<typeof commandGestures>[0], role: Role) => pressingGesture(i, commandGestures(i, me(role)));
    expect(pressing(incident(), "coia")).toBe("activate");
    expect(pressing(incident(), "interieur")).toBe("request");
    expect(pressing(incident({ command: { requested: act() } }), "interieur")).toBeNull();
    expect(pressing(incident({ command: { far: far() } }), "far_chef")).toBe("tactical");
    const held = { far: far(), tactical: [pct()] };
    expect(pressing(incident({ command: held }), "coia")).toBeNull();
    expect(pressing(incident({ command: held }), "pct_chef")).toBeNull();
    expect(pressing(incident({ command: { ...held, far: far({ endProposed: act() }) } }), "coia")).toBe("end");
    expect(pressing(incident({ command: held, closure: { proposed: act() } }), "strategic")).toBe("closure");
  });
  it("on ne valide pas sa propre clôture, mais on peut la renvoyer", () => {
    const i = incident({ command: { far: far(), tactical: [pct()] }, closure: { proposed: act("y.tazi") } });
    expect(commandGestures(i, me("strategic", "s.hakimi"))).toEqual(["closure", "closure_refusal"]);
    expect(commandGestures(i, me("strategic", "Y.Tazi"))).toEqual(["closure_refusal"]);
    expect(commandGestures(i, me("pct_chef"))).toEqual([]);
  });
  it("la clôture se fait toujours à deux : sans proposition, l'autorité ne clôt pas", () => {
    expect(commandGestures(incident(), me("strategic"))).toEqual([]);
    expect(commandGestures(incident({ command: { far: far(), tactical: [pct()] } }), me("strategic"))).toEqual([]);
    expect(commandGestures(incident(), me("far_chef"))).toEqual(["closure_proposal"]);
    expect(commandGestures(incident(), me("interieur"))).toEqual(["request", "closure_proposal"]);
    expect(noteRequired("closure_proposal", incident())).toBe(true);
    expect(noteRequired("closure", incident({ closure: { proposed: act() } }))).toBe(false);
  });
  it("un incident clos se rouvre, un incident archivé non", () => {
    expect(commandGestures(incident({ st: "closed" }), me("strategic"))).toEqual(["reopening"]);
    expect(commandGestures(incident({ st: "closed", archived: true }), me("strategic"))).toEqual([]);
  });
});

describe("composer et suivre", () => {
  it("un PC FAR qui en conduit déjà un autre ne se propose qu'une fois", () => {
    const list = [incident({ id: "A", command: { far: far() } }), incident({ id: "B", command: { far: far({ leadId: "A" }) } }), incident({ id: "C" })];
    expect(standingFar(list, "C").map((i) => i.id)).toEqual(["A"]);
    expect(standingFar(list, "A")).toEqual([]);
  });
  it("seules les unités militaires libres se proposent, la plus proche d'abord", () => {
    const u = (id: string, lat: number, corps: string, dispo = "ready") => ({ id, ll: [-8, lat], corps, dispo }) as unknown as Unit;
    const near = nearestMilitary([u("loin", 34, "far"), u("pres", 31.1, "far"), u("civile", 31, "pc"), u("engagee", 31, "far", "deployed"), u("ordre", 31, "far")], incident(), new Set(["ordre"]));
    expect(near.map((x) => x.id)).toEqual(["pres", "loin"]);
  });
  it("la chaîne d'une unité garde son dernier ordre et sa dernière tâche, sans les refus", () => {
    const m = (id: string, kind: "order" | "task", at: string, state: string) => ({ id, state, issuedAt: at, payload: { kind, unitId: "U2" } }) as unknown as Mission;
    const chain = unitChains([m("3", "task", "2026-12-31T10:00:00Z", "issued"), m("1", "order", "2026-12-31T08:00:00Z", "accepted"), m("4", "task", "2026-12-31T11:00:00Z", "declined")]).get("U2");
    expect(chain?.order?.id).toBe("1");
    expect(chain?.task?.id).toBe("3");
  });
});

describe("prendre une unité qu'une fiche nomme sans ordre", () => {
  it("la Place d'Armes ne la retire pas à un PC FAR qui conduit ; les autres, si", () => {
    const led = incident({ command: { far: far() } } as Partial<Incident>);
    expect(mayTakeFrom("place_arme", led)).toBe(false);
    expect(mayTakeFrom("place_arme", incident())).toBe(true);
    expect(mayTakeFrom("far_chef", led)).toBe(true);
  });
});

describe("signalements à trancher", () => {
  const s = (id: string, by: string, state: string) => ({ id, by, state }) as SignalsBoardView["signals"][number];
  const board = { signals: [s("SIG-1", "w.casa", "pending"), s("SIG-2", "o.chraibi", "pending"), s("SIG-3", "w.casa", "rejected")], canSend: true, canDecide: true };
  it("en attente, et jamais les siens", () => {
    expect(toDecide(board, "O.Chraibi").map((x) => x.id)).toEqual(["SIG-1"]);
    expect(toDecide({ ...board, canDecide: false }, "a.berrami")).toEqual([]);
    expect(toDecide(null, "a.berrami")).toEqual([]);
  });
});

describe("une opération sans logistique", () => {
  const act = { at: "2027-01-01T08:00:00Z", by: "a.berrami", name: "COIA" };
  const seat = (role: string) => ({ matricule: role, name: role, role });
  const led = (far: string[], tactical: string[] = [], extra = {}) =>
    ({ st: "prog", archived: false, command: { far: { activated: act, seats: far.map(seat), ...extra }, tactical: [{ id: "PCT-1", zone: "", installed: act, seats: tactical.map(seat) }] } }) as unknown as Incident;

  it("se voit quand ni le PC FAR ni ses PC tactiques n'en ont une", () => {
    expect(lacksLogistics(led(["far_chef", "far_operations"], ["pct_chef"]))).toBe(true);
    expect(lacksLogistics(led(["far_chef", "far_logistique"]))).toBe(false);
    expect(lacksLogistics(led(["far_chef"], ["pct_chef", "pct_logistique"]))).toBe(false);
  });
  it("ne se dit pas d'un PC FAR qui conduit depuis un autre incident, ni sans PC FAR", () => {
    expect(lacksLogistics(led([], [], { leadId: "INC-1" }))).toBe(false);
    expect(lacksLogistics({ st: "prog", archived: false } as Incident)).toBe(false);
  });
});
