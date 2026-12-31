import { describe, expect, it } from "vitest";
import { COMMS_FR } from "@/lib/i18n/areas/comms.fr";
import { channelFullName, channelName, groupChannels, incidentChannel, matching, membersByPost, mergeThread, passes, planOf, threadLines, withMessage } from "@/lib/comms/channels";
import { canal, dernier, fil, membre, message } from "./comms-kit";

const m = { comms: COMMS_FR };
const op = { incidentId: "INC-1", incidentTitle: "Crue de l'Ourika" };

const commun = canal("i-inc-1-commun", { kind: "common", key: "common", audience: "joint", ...op, unread: 1, last: dernier(3) });
const militaire = canal("i-inc-1-militaire", { kind: "military", key: "military", ...op, unread: 2, last: dernier(8) });
const pct = canal("i-inc-1-pct-1", { kind: "post", key: "pct", zone: "Vallée haute", ...op });
const liaison = canal("i-inc-1-l-operations", { kind: "liaison", key: "liaison_operations", audience: "joint", ...op, roles: ["pco_operations", "pct_operations", "far_operations"] });
const close = canal("i-inc-9-commun", { kind: "common", key: "common", incidentId: "INC-9", closed: true, last: dernier(40) });
const reseau = canal("n-commandement", { key: "command" });
const prive = canal("p-1", { kind: "private", name: "Piste d'Aghbar", last: dernier(5) });
const direct = canal("dm-a_b", { kind: "direct", person: { matricule: "b", nom: "Bennani", initials: "BB", grade: "Cne", role: "pct_chef", side: "military" }, last: dernier(2) });
const observe = canal("dm-c_d", { kind: "direct", basis: "observer", canWrite: false, name: "Chraibi, Drissi" });
const tous = [direct, observe, close, pct, liaison, prive, militaire, reseau, commun];

describe("nom d'un canal", () => {
  it("celui qu'on lui a donné, celui de la personne, ou celui de sa place dans le dispositif", () => {
    expect(channelName(prive, m)).toBe("Piste d'Aghbar");
    expect(channelName(direct, m)).toBe("Cne Bennani");
    expect(channelName(militaire, m)).toBe(COMMS_FR.names.military);
    expect(channelName(pct, m)).toBe(`${COMMS_FR.names.pct} · Vallée haute`);
  });
  it("hors de sa rubrique, un canal d'opération dit laquelle", () => {
    expect(channelFullName(militaire, m)).toBe(`${COMMS_FR.names.military} · INC-1`);
    expect(channelFullName(prive, m)).toBe("Piste d'Aghbar");
  });
});

describe("rangement", () => {
  it("les canaux d'une opération ensemble, dans l'ordre du dispositif ; les closes à la fin", () => {
    const g = groupChannels(tous);
    expect(g.operations.map((o) => o.incidentId)).toEqual(["INC-1", "INC-9"]);
    expect(g.operations[0].channels.map((c) => c.key)).toEqual(["common", "military", "pct", "liaison_operations"]);
    expect(g.operations[0].unread).toBe(3);
    expect(g.operations[1].closed).toBe(true);
    expect(g.networks).toEqual([reseau]);
    expect(g.privates).toEqual([prive]);
    expect(g.directs).toEqual([direct]);
  });
  it("les échanges des autres, lus au titre du contrôle, ne se mêlent pas aux siens", () => {
    expect(groupChannels(tous).observed).toEqual([observe]);
  });
  it("filtre par nature et par non-lus", () => {
    expect(tous.filter((c) => passes(c, "unread"))).toEqual([militaire, commun]);
    expect(tous.filter((c) => passes(c, "private"))).toEqual([prive]);
    expect(tous.filter((c) => passes(c, "all"))).toHaveLength(tous.length);
  });
  it("cherche sans accent ni casse, dans le nom, l'opération et la personne", () => {
    expect(matching(tous, "OURIKA militaire", m)).toEqual([militaire]);
    expect(matching(tous, "bennani", m)).toEqual([direct]);
    expect(matching(tous, "  ", m)).toHaveLength(tous.length);
  });
  it("joindre un civil sur une opération passe par le canal commun, un militaire par le canal militaire", () => {
    expect(incidentChannel(tous, "INC-1", "civil")).toBe(commun);
    expect(incidentChannel(tous, "INC-1", "military")).toBe(militaire);
    // Un collaborateur civil ne voit pas le canal militaire : le commun reste le seul chemin.
    expect(incidentChannel([commun], "INC-1", "military")).toBe(commun);
    expect(incidentChannel(tous, "INC-7", "military")).toBeUndefined();
  });
});

describe("plan de transmissions", () => {
  it("met chaque cellule d'une liaison dans la colonne de son PC", () => {
    const plan = planOf(groupChannels(tous).operations[0]);
    expect(plan.common).toBe(commun);
    expect(plan.military).toBe(militaire);
    expect(plan.far).toBeUndefined();
    expect(plan.pcts).toEqual([pct]);
    expect(plan.liaisons).toEqual([{ channel: liaison, cells: { pco: ["pco_operations"], pct: ["pct_operations"], far: ["far_operations"] } }]);
  });
  it("range les membres par poste, et garde ceux d'un rôle inconnu", () => {
    const g = membersByPost([membre("a", "pct_chef"), membre("b", "far_chef"), membre("c", "inconnu"), membre("d", "pct_operations")], ["far", "pct"]);
    expect(g.map((x) => [x.key, x.members.map((p) => p.matricule)])).toEqual([["far", ["b"]], ["pct", ["a", "d"]], ["other", ["c"]]]);
  });
});

describe("fil", () => {
  it("n'écrit l'auteur qu'à la première phrase, et marque une seule fois ce qui n'est pas lu", () => {
    const l = threadLines([message(1), message(2), message(3, { author: "moi", who: "Moi" }), message(4), message(20)], "MOI", 2);
    expect(l.map((x) => x.newDay)).toEqual([true, false, false, false, false]);
    // Le message 20 vient seize minutes après : l'auteur se récrit.
    expect(l.map((x) => x.head)).toEqual([true, false, true, true, true]);
    // Mon propre message n'est jamais « non lu ».
    expect(l.map((x) => x.firstUnread)).toEqual([false, false, false, true, false]);
  });
  it("un événement ne porte pas d'auteur au-dessus, et coupe la prise de parole", () => {
    const l = threadLines([message(1), message(2, { event: "joined" }), message(3)], "moi", 0);
    expect(l.map((x) => x.head)).toEqual([true, false, true]);
  });
  it("relire garde les messages plus anciens déjà chargés, et ceux arrivés entre-temps", () => {
    const prev = fil([message(1), message(2), message(3), message(6)], { more: false });
    const next = fil([message(3, { txt: "relu" }), message(4)], { more: true });
    const r = mergeThread(prev, next);
    expect(r.messages.map((x) => x.id)).toEqual([1, 2, 3, 4, 6]);
    expect(r.messages[2].txt).toBe("relu");
    expect(r.more).toBe(false);
  });
  it("après une longue coupure, un trou fait repartir de la lecture du serveur", () => {
    const next = fil([message(30), message(31)], { more: true });
    expect(mergeThread(fil([message(1), message(2)]), next)).toBe(next);
  });
  it("un message effacé remplace celui qu'il était, à sa place", () => {
    expect(withMessage([message(1), message(3)], message(2)).map((x) => x.id)).toEqual([1, 2, 3]);
    const r = withMessage([message(1), message(3)], message(1, { txt: "", deletedAt: "2026-09-10T11:00:00Z" }));
    expect(r.map((x) => !!x.deletedAt)).toEqual([true, false]);
  });
});
