import { describe, expect, it } from "vitest";
import { nextStep, stageOf, stagesOf, unitsAt, type OperationFacts } from "@/lib/operations/stages";
import type { CommandAccount } from "@/lib/command";
import type { Engagement } from "@/lib/store/shared";
import type { Incident } from "@/lib/types";

const NOW = Date.parse("2027-01-01T12:00:00Z");
const act = { at: "2027-01-01T08:00:00Z", by: "a", byName: "A" };
const op = (patch: object = {}) => ({ id: "INC-1", st: "prog", sev: "med", responders: { units: [], hospitals: [] }, ...patch }) as unknown as Incident;
const order = (unitId: string, state: Engagement["state"], onSite = false) =>
  ({ id: `M-${unitId}`, unitId, incidentId: "INC-1", reason: "", state, at: act.at, mission: { milestones: onSite ? [{ key: "on_site", at: act.at }] : [] } }) as unknown as Engagement;
const facts = (patch: Partial<OperationFacts> = {}): OperationFacts => ({ engagements: [], points: [], now: NOW, ...patch });
const chef = (role: string) => [{ matricule: role, name: role, role }];
const far = { activated: act, seats: chef("far_chef") };
const post = { id: "PCT-1", zone: "", installed: act, seats: chef("pct_chef") };
const farChief: CommandAccount = { role: "far_chef", matricule: "f", can: () => true };
const coia: CommandAccount = { role: "coia", matricule: "c", can: () => true };
const reader: CommandAccount = { role: "resp_unit", matricule: "r", can: () => false };

describe("les étapes d'une opération", () => {
  it("à l'alerte, tout reste à faire", () => {
    expect(stagesOf(op(), facts())).toEqual({ alert: "done", command: "todo", engage: "todo", conduct: "todo", close: "todo" });
    expect(stageOf(op(), facts())).toBe("command");
  });
  it("le dispositif est en place avec un PC tactique, en cours sans lui", () => {
    expect(stagesOf(op({ command: { far } }), facts()).command).toBe("now");
    expect(stagesOf(op({ command: { far, tactical: [post] } }), facts()).command).toBe("done");
    expect(stagesOf(op({ command: { requested: act } }), facts()).command).toBe("now");
  });
  it("sans PC FAR, le PC opérationnel conduit dès qu'il a engagé ; une opération critique attend encore l'avis du COIA", () => {
    const engaged = facts({ engagements: [order("U14", "in_progress", true)] });
    expect(stagesOf(op(), engaged).command).toBe("done");
    expect(stagesOf(op({ sev: "high" }), engaged).command).toBe("todo");
    expect(stagesOf(op({ command: { requested: act } }), engaged).command).toBe("now");
    // Close, le PC tactique parti ailleurs n'efface pas ce qui a été fait.
    expect(stagesOf(op({ st: "closed", command: { far } }), facts()).command).toBe("done");
  });
  it("une unité en route engage l'opération, arrivée elle la conduit", () => {
    const way = facts({ engagements: [order("U1", "issued")] });
    expect(stagesOf(op(), way).engage).toBe("now");
    expect(unitsAt(op(), way.engagements)).toEqual({ total: 1, onSite: 0, unanswered: 1 });
    const there = facts({ engagements: [order("U1", "in_progress", true)] });
    expect(stagesOf(op(), there).engage).toBe("done");
    expect(stageOf(op(), there)).toBe("conduct");
  });
  it("une clôture proposée, puis une opération close", () => {
    expect(stageOf(op({ closure: { proposed: act } }), facts())).toBe("close");
    const closed = op({ st: "closed", command: { far: { ...far, ended: act } } });
    expect(stagesOf(closed, facts())).toMatchObject({ command: "done", engage: "todo", conduct: "done", close: "done" });
    expect(stageOf(closed, facts())).toBe("close");
  });
});

describe("ce que l'opération attend", () => {
  it("rien, une fois close et son PC FAR fini", () => expect(nextStep(op({ st: "closed" }), facts(), coia)).toBeNull());
  it("close, son PC FAR encore debout : au COIA d'y mettre fin", () => {
    expect(nextStep(op({ st: "closed", command: { far } }), facts(), coia)).toEqual({ key: "dissolve", gesture: "end", pressing: true });
    expect(nextStep(op({ st: "closed", command: { far } }), facts(), reader)).toEqual({ key: "dissolve", pressing: true });
  });
  it("une clôture proposée passe devant tout", () => {
    expect(nextStep(op({ closure: { proposed: act } }), facts(), coia)).toEqual({ key: "closure", gesture: "closure", pressing: true });
    expect(nextStep(op({ closure: { proposed: act } }), facts(), reader)).toEqual({ key: "closure", pressing: true });
  });
  it("un PC FAR quand il est demandé, ou quand l'opération est critique", () => {
    expect(nextStep(op({ command: { requested: act } }), facts(), coia)).toEqual({ key: "activate", gesture: "activate", pressing: true });
    expect(nextStep(op({ sev: "high" }), facts(), coia)?.key).toBe("activate");
    expect(nextStep(op(), facts(), coia)?.key).toBe("units");
  });
  it("critique mais déjà servie : à envisager, sans presser", () => {
    expect(nextStep(op({ sev: "high" }), facts(), coia)?.pressing).toBe(true);
    expect(nextStep(op({ sev: "high" }), facts({ engagements: [order("U1", "in_progress", true)] }), coia)).toMatchObject({ key: "activate", pressing: false });
  });
  it("la fin du PC FAR proposée attend le COIA", () => {
    expect(nextStep(op({ command: { far: { ...far, endProposed: act }, tactical: [post] } }), facts(), coia)).toEqual({ key: "end", gesture: "end", pressing: true });
  });
  it("après la fin du PC FAR, on n'en redemande pas un", () => {
    expect(nextStep(op({ sev: "high", command: { far: { ...far, ended: act } } }), facts(), coia)?.key).toBe("units");
  });
  it("un PC resté sans chef passe avant le reste, et le geste va à qui le désigne", () => {
    const orphan = op({ command: { far: { ...far, seats: [] }, tactical: [post] } });
    expect(nextStep(orphan, facts(), coia)).toEqual({ key: "far_chief", pressing: true, seat: { role: "far_chef" } });
    expect(nextStep(orphan, facts(), farChief)).toEqual({ key: "far_chief", pressing: true });
    expect(stagesOf(orphan, facts()).command).toBe("now");
    const ground = op({ command: { far, tactical: [{ ...post, seats: [] }] } });
    expect(nextStep(ground, facts(), farChief)).toEqual({ key: "pct_chief", pressing: true, seat: { role: "pct_chef", postId: "PCT-1" } });
    expect(nextStep(ground, facts(), reader)).toEqual({ key: "pct_chief", pressing: true });
    // Le PC FAR d'une autre opération se complète là-bas, pas ici.
    expect(nextStep(op({ command: { far: { ...far, seats: [], leadId: "INC-9" }, tactical: [post] } }), facts(), coia)?.key).toBe("units");
  });
  it("le PC tactique, puis les unités, puis leur réponse, puis le point", () => {
    expect(nextStep(op({ command: { far } }), facts(), coia)?.key).toBe("tactical");
    const led = op({ command: { far, tactical: [post] } });
    expect(nextStep(led, facts(), coia)?.key).toBe("units");
    expect(nextStep(led, facts({ engagements: [order("U1", "issued")] }), coia)?.key).toBe("answer");
    const at = facts({ engagements: [order("U1", "in_progress", true)] });
    expect(nextStep(led, at, coia)?.key).toBe("point");
    expect(nextStep(led, { ...at, points: [{ incidentId: "INC-1", at: "2027-01-01T11:00:00Z" }] }, coia)?.key).toBe("conduct");
    expect(nextStep(led, { ...at, points: [{ incidentId: "INC-1", at: "2027-01-01T11:00:00Z", nextAt: "2027-01-01T11:30:00Z" }] }, coia)?.key).toBe("point");
  });
});

describe("vu d'un compte civil", () => {
  const led = op({ command: { far, tactical: [post] } });
  const civil = facts({ civil: true });
  it("sans unité visible, la suite n'est ni faite ni à faire : on s'arrête à la dernière étape connue", () => {
    for (const o of [led, op(), op({ command: { far } }), op({ sev: "high" })]) {
      expect(stagesOf(o, civil)).toMatchObject({ engage: "unseen", conduct: "unseen", close: "todo" });
      expect(stageOf(o, civil)).toBe("command");
    }
    // Ce que tous voient reste dit : une clôture proposée, une opération close.
    expect(stageOf(op({ closure: { proposed: act } }), civil)).toBe("close");
    expect(stagesOf(op({ st: "closed" }), civil)).toMatchObject({ engage: "unseen", conduct: "done", close: "done" });
  });
  it("il ne lit pas qu'il manque des unités, mais qui conduit ou ce que les civils ont à voir", () => {
    expect(nextStep(led, civil, reader)).toEqual({ key: "conduct", pressing: false, led: true });
    expect(nextStep(op(), civil, reader)).toEqual({ key: "units_civil", pressing: true });
    // Un militaire, lui, voit tout : il manque bien des unités.
    expect(nextStep(led, facts(), reader)?.key).toBe("units");
    expect(nextStep(op(), facts(), reader)?.key).toBe("units");
  });
  it("il ne réclame pas au PC FAR un point que celui-ci a pu écrire au COIA", () => {
    const seen = { engagements: [order("U7", "in_progress", true)] };
    expect(nextStep(led, facts(seen), reader)?.key).toBe("point");
    expect(nextStep(led, facts({ ...seen, civil: true }), reader)).toEqual({ key: "conduct", pressing: false, led: true });
  });
  it("avec ses unités, il suit l'opération comme tout le monde", () => {
    const seen = facts({ civil: true, engagements: [order("U7", "in_progress", true)] });
    expect(stageOf(op(), seen)).toBe("conduct");
    expect(nextStep(op(), seen, reader)).toEqual({ key: "conduct", pressing: false });
  });
});
