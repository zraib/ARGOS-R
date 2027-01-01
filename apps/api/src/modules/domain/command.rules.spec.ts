import {
  CommandInputError,
  CommandStateError,
  act,
  activateFar,
  attachFar,
  endFar,
  farActive,
  installTactical,
  proposeClosure,
  proposeEnd,
  refuseClosure,
  reopen,
  requestCommand,
  seatIn,
  seatOut,
  assertPostFor,
  seatRole,
  validateClosure,
} from "@/modules/domain/command.rules";
import type { CommandSeat, Incident } from "@/modules/domain/domain.types";

type Inc = Pick<Incident, "id" | "st" | "archived" | "command" | "closure">;
const inc = (over: Partial<Inc> = {}): Inc => ({ id: "INC-1", st: "open", ...over });
const by = (who: string, note?: string) => act(who, who.toUpperCase(), "2026-12-31T08:00:00.000Z", note);
const seat = (matricule: string, role: string): CommandSeat => ({ matricule, name: matricule, role });
const CHEF = seat("chef", "far_chef");
const PCT = seat("pct", "pct_chef");
const active = (over: Partial<Inc> = {}) => inc({ command: activateFar(inc(), by("coia"), [CHEF]), ...over });
const onGround = (over: Partial<Inc> = {}) => {
  const i = active();
  return { ...i, command: installTactical(i, i.command, by("coia"), "", [PCT]), ...over };
};

describe("Dispositif militaire — qui commande, depuis quand", () => {
  it("le Ministère demande, le COIA active : la demande reste inscrite", () => {
    const asked = inc({ command: requestCommand(inc(), by("mi", "Trois communes touchées")) });
    const command = activateFar(asked, by("coia"), [CHEF]);
    expect(command.requested?.note).toBe("Trois communes touchées");
    expect(farActive({ command })).toBe(true);
    expect(() => requestCommand(asked, by("mi"))).toThrow(CommandStateError);
    expect(() => requestCommand({ ...asked, command }, by("mi"))).toThrow(/conduit déjà/);
  });

  it("un PC s'active avec son chef, une seule fois, sur une opération ouverte", () => {
    expect(() => activateFar(inc(), by("coia"), [seat("x", "far_logistique")])).toThrow(CommandInputError);
    expect(() => activateFar(active(), by("coia"), [CHEF])).toThrow(CommandStateError);
    expect(() => activateFar(inc({ st: "closed" }), by("coia"), [CHEF])).toThrow(/close/);
  });

  it("un PC FAR déjà activé prend un incident de plus, sans chaîne de renvois", () => {
    const lead = active();
    const second = inc({ id: "INC-2", command: attachFar(inc({ id: "INC-2" }), lead, by("coia")) });
    expect(second.command?.far).toMatchObject({ leadId: "INC-1", seats: [CHEF] });
    expect(() => attachFar(inc({ id: "INC-3" }), second, by("coia"))).toThrow(CommandStateError);
    expect(() => attachFar(inc(), inc({ id: "INC-9" }), by("coia"))).toThrow(CommandStateError);
  });

  it("un PC tactique par zone ; le second se nomme", () => {
    expect(() => installTactical(inc(), undefined, by("coia"), "", [PCT])).toThrow(/le COIA l'active d'abord/);
    const i = onGround();
    expect(i.command?.tactical?.map((t) => t.id)).toEqual(["PCT-1"]);
    expect(() => installTactical(i, i.command, by("chef"), " ", [seat("p2", "pct_chef")])).toThrow(CommandInputError);
    const two = installTactical(i, i.command, by("chef"), "Amizmiz", [seat("p2", "pct_chef")]);
    expect(two.tactical?.map((t) => [t.id, t.zone])).toEqual([["PCT-1", ""], ["PCT-2", "Amizmiz"]]);
    expect(() => installTactical({ ...i, command: two }, two, by("chef"), "AMIZMIZ", [seat("p3", "pct_chef")])).toThrow(/tient déjà la zone/);
  });

  it("le chef propose la fin, le COIA y met fin ; sans proposition il dit pourquoi", () => {
    const i = active();
    expect(() => endFar(i, by("coia"))).toThrow(CommandInputError);
    expect(endFar(i, by("coia", "Relève par la région voisine")).far?.ended?.by).toBe("coia");
    const proposed = { ...i, command: proposeEnd(i, by("chef")) };
    expect(() => proposeEnd(proposed, by("chef"))).toThrow(CommandStateError);
    const ended = { ...proposed, command: endFar(proposed, by("coia")) };
    expect(farActive(ended)).toBe(false);
    // Un nouveau tour repart de zéro : la demande d'avant ne reste pas en attente.
    expect(activateFar(ended, by("coia"), [CHEF])).toEqual({ far: { activated: by("coia"), seats: [CHEF] } });
  });

  it("la composition suit les officiers envoyés ou retirés par un autre chemin", () => {
    expect(seatIn(inc(), seat("x", "pct_operations"), by("coia"))).toBeUndefined();
    expect(seatIn(inc(), CHEF, by("coia"))?.far?.seats).toEqual([CHEF]);
    const far = active();
    expect(seatIn(far, CHEF, by("coia"))).toBeUndefined();
    const ground = { ...far, command: seatIn(far, PCT, by("coia")) };
    expect(ground.command?.tactical?.[0]).toMatchObject({ id: "PCT-1", zone: "", seats: [PCT] });
    expect(() => seatRole(ground, ["pct_chef"])).toThrow(/nommez la zone/);
    expect(seatRole(ground, ["pct_chef", "pct_operations"])).toBe("pct_operations");
    expect(seatRole(far, ["pct_operations", "pct_chef"])).toBe("pct_chef");
    expect(seatRole(far, ["resp_shelter"])).toBeUndefined();
    // Sans PC tactique, une équipe n'a pas de poste à tenir ; un chef, si.
    expect(() => assertPostFor(far, "pct_operations")).toThrow(/désignez d'abord son chef/);
    expect(() => assertPostFor(far, "pct_chef")).not.toThrow();
    expect(() => assertPostFor(ground, "pct_operations")).not.toThrow();
    // Celui qui désigne peut nommer le poste et le PC tactique.
    expect(() => seatRole(far, ["pct_operations"], { role: "pct_securite" })).toThrow(CommandInputError);
    expect(() => seatRole(ground, ["pct_operations"], { postId: "PCT-9" })).toThrow(/PC tactique inconnu/);
    const two = { ...ground, command: installTactical(ground, ground.command, by("chef"), "Amizmiz", [seat("p2", "pct_chef")]) };
    expect(seatIn(two, seat("ops", "pct_operations"), by("chef"), "PCT-2")?.tactical?.map((t) => t.seats.length)).toEqual([1, 2]);
    const full = { ...ground, command: seatIn(ground, seat("ops", "pct_operations"), by("pct")) };
    expect(full.command?.tactical?.[0].seats).toHaveLength(2);
    expect(seatOut(full, "ops")?.tactical?.[0].seats).toEqual([PCT]);
    expect(seatOut(ground, "pct")?.tactical).toEqual([]);
    // Le chef parti, un autre reprend le PC tactique que ses équipes tiennent encore.
    const headless = { ...full, command: seatOut(full, "pct") };
    expect(seatRole(headless, ["pct_chef"])).toBe("pct_chef");
    expect(seatIn(headless, seat("p2", "pct_chef"), by("coia"))?.tactical).toMatchObject([{ id: "PCT-1", seats: [{ matricule: "ops" }, { matricule: "p2" }] }]);
  });
});

describe("Clôture — l'un propose, l'autre valide", () => {
  it("le terrain propose avec un état, l'autorité valide ou renvoie avec une raison", () => {
    const i = onGround();
    expect(() => proposeClosure(i, by("pct"))).toThrow(CommandInputError);
    const asked = { ...i, closure: proposeClosure(i, by("pct", "Dernier secteur fouillé")) };
    expect(() => proposeClosure(asked, by("ops", "encore"))).toThrow(CommandStateError);
    expect(() => refuseClosure(asked, by("coia"))).toThrow(CommandInputError);
    expect(refuseClosure(asked, by("coia", "Deux disparus à retrouver"))).toEqual({ refused: by("coia", "Deux disparus à retrouver") });
    expect(() => validateClosure(asked, by("pct"))).toThrow(/ne la valide pas/);
    expect(validateClosure(asked, by("coia")).validated?.by).toBe("coia");
  });

  it("toujours à deux, qu'un PC tactique tienne le terrain ou non", () => {
    expect(() => validateClosure(onGround(), by("coia", "fini"))).toThrow(/se propose d'abord/);
    expect(() => validateClosure(inc(), by("mi", "Fausse alerte"))).toThrow(/se propose d'abord/);
  });

  it("rouvrir se motive, et pas depuis les archives", () => {
    expect(() => reopen(inc(), by("coia", "x"))).toThrow(CommandStateError);
    expect(() => reopen(inc({ st: "closed", archived: true }), by("coia", "x"))).toThrow(/archivé/);
    expect(() => reopen(inc({ st: "closed" }), by("coia"))).toThrow(CommandInputError);
    expect(reopen(inc({ st: "closed", closure: { validated: by("coia") } }), by("coia", "Réplique"))).toEqual({});
  });
});
