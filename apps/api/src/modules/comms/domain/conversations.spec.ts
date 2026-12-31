import {
  answerInvitation, append, close, createPrivate, directId, dropIncident, emptyCommsState, erase, invite, leave, mark, MESSAGE_MAX, openDirect, readText, remove, rename, restoreCommsState,
  unreadOf, type CommsState,
} from "@/modules/comms/domain/conversations";
import { CommsForbiddenError, CommsInputError, CommsNotFoundError, CommsStateError } from "@/modules/comms/domain/errors";

const AT = "2026-12-31T12:00:00.000Z";
const say = (state: CommsState, channelId: string, author: string, txt = "…") => append(state, channelId, { at: AT, author, who: author, initials: "XX", txt }).state;
const open = (invited = ["b", "c"]) => createPrivate(emptyCommsState(), { id: "p-1", name: "  Piste   d'Aghbar ", owner: "a", audience: "military", invite: invited, at: AT });

describe("Communication — messages", () => {
  it("numérote sur toute la station, sans jamais reprendre un numéro", () => {
    const s = say(say(emptyCommsState(), "x", "a"), "y", "b");
    expect(s.messages.y[0].id).toBe(2);
    // Un état relu d'une sauvegarde repart du plus grand numéro, même si le compteur manquait.
    expect(restoreCommsState({ messages: s.messages }).lastId).toBe(2);
  });

  it("l'auteur supprime le sien : le message reste dans l'état, marqué ; celui d'un autre se refuse", () => {
    const s = say(emptyCommsState(), "x", "A.Berrami", "à retirer");
    expect(() => erase(s, "x", 1, "b", AT)).toThrow(CommsForbiddenError);
    const after = erase(s, "x", 1, "a.berrami", AT);
    expect(after.messages.x[0]).toMatchObject({ txt: "à retirer", deletedAt: AT });
    expect(() => erase(after, "x", 1, "a.berrami", AT)).toThrow(CommsStateError);
    expect(() => erase(s, "x", 9, "a.berrami", AT)).toThrow(CommsNotFoundError);
  });

  it("une ligne écrite par IRIS ne se supprime pas", () => {
    const s = append(emptyCommsState(), "x", { at: AT, who: "IRIS", initials: "IR", txt: "PC FAR activé" }).state;
    expect(() => erase(s, "x", 1, "a", AT)).toThrow(CommsForbiddenError);
  });

  it("compte les non lus des autres, ni les siens ni les supprimés ; un repère ne recule pas", () => {
    let s = say(say(say(emptyCommsState(), "x", "a"), "x", "b"), "x", "b");
    expect(unreadOf(s, "a", "x")).toBe(2);
    s = erase(s, "x", 3, "b", AT);
    expect(unreadOf(s, "a", "x")).toBe(1);
    const read = mark(s.read, "A", "x", 2);
    expect(unreadOf({ ...s, read }, "a", "x")).toBe(0);
    expect(mark(read, "a", "x", 1)).toBe(read);
  });

  it("refuse un message vide sans fichier, et un message trop long", () => {
    expect(() => readText("   ", false)).toThrow(CommsInputError);
    expect(readText("   ", true)).toBe("");
    expect(() => readText("x".repeat(MESSAGE_MAX + 1), false)).toThrow(CommsInputError);
  });
});

describe("Communication — conversation directe", () => {
  it("s'ouvre une fois pour deux, dans les deux sens et quelle que soit la casse", () => {
    const { state, direct } = openDirect(emptyCommsState(), "w.casa", "S.Bennani", AT);
    expect(direct.id).toBe(directId("s.bennani", "W.CASA"));
    expect(openDirect(state, "s.bennani", "w.casa", AT)).toMatchObject({ created: false, direct: { id: direct.id } });
    expect(() => openDirect(state, "w.casa", "W.Casa", AT)).toThrow(CommsInputError);
  });
});

describe("Communication — canal privé", () => {
  it("naît avec des invitations, pas des membres", () => {
    const { channel } = open(["b", "B", "a", "c"]);
    expect(channel).toMatchObject({ name: "Piste d'Aghbar", members: ["a"], owner: "a" });
    expect(channel.invited.map((i) => i.matricule)).toEqual(["b", "c"]);
    expect(() => open([])).toThrow(CommsInputError);
  });

  it("on n'entre qu'en acceptant ; décliner rend l'invitation", () => {
    const { state } = open();
    const yes = answerInvitation(state, "p-1", "b", true);
    expect(yes.channel.members).toEqual(["a", "b"]);
    const no = answerInvitation(yes.state, "p-1", "c", false);
    expect(no.channel).toMatchObject({ members: ["a", "b"], invited: [] });
    expect(() => answerInvitation(no.state, "p-1", "c", true)).toThrow(CommsNotFoundError);
  });

  it("celui qui tient le canal invite, retire, renomme et ferme ; un autre membre non", () => {
    const { state } = answerInvitation(open().state, "p-1", "b", true);
    for (const act of [() => invite(state, "p-1", "b", ["d"], AT), () => remove(state, "p-1", "b", "a"), () => rename(state, "p-1", "b", "x"), () => close(state, "p-1", "b", AT)]) {
      expect(act).toThrow(CommsForbiddenError);
    }
    expect(invite(state, "p-1", "a", ["b", "d"], AT).invited).toEqual(["d"]);
    expect(remove(state, "p-1", "a", "b")).toMatchObject({ wasMember: true, channel: { members: ["a"] } });
    expect(remove(state, "p-1", "a", "c")).toMatchObject({ wasMember: false, channel: { invited: [] } });
    const shut = close(state, "p-1", "a", AT);
    expect(shut.channel).toMatchObject({ closedAt: AT, invited: [], members: ["a", "b"] });
    expect(() => invite(shut.state, "p-1", "a", ["d"], AT)).toThrow(CommsStateError);
  });

  it("celui qui le tient et part le laisse au plus ancien membre ; le dernier parti le ferme", () => {
    const { state } = answerInvitation(open().state, "p-1", "b", true);
    const first = leave(state, "p-1", "a", AT);
    expect(first).toMatchObject({ handedTo: "b", channel: { owner: "b", members: ["b"] } });
    expect(leave(first.state, "p-1", "b", AT).channel).toMatchObject({ members: [], invited: [], closedAt: AT });
  });

  it("un incident supprimé emporte ses canaux, et eux seuls", () => {
    let s = say(emptyCommsState(), "i-inc-1-commun", "a");
    s = say(say(s, "i-inc-1-l-chefs", "a"), "i-inc-12-commun", "a");
    expect(Object.keys(dropIncident(s, "INC-1").messages)).toEqual(["i-inc-12-commun"]);
  });
});
