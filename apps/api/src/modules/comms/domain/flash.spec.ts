import { append, emptyCommsState, erase } from "@/modules/comms/domain/conversations";
import { acknowledge, FLASH_MAX, flashTo, pendingFlashes, readFlash } from "@/modules/comms/domain/flash";

const AT = "2026-12-31T10:00:00.000Z";
const flash = (to: string[]) => append(emptyCommsState(), "x", { at: AT, author: "chef", who: "Chef", initials: "CH", txt: "Évacuez la zone nord.", flash: flashTo(["chef", ...to], "CHEF") });

describe("message Flash", () => {
  it("s'adresse aux autres membres, une fois chacun, et refuse de partir sans destinataire", () => {
    expect(flashTo(["Chef", "a", "A", "b"], "chef")).toEqual({ to: ["a", "b"], acks: {} });
    expect(() => flashTo(["chef"], "CHEF")).toThrow(/destinataire/);
  });

  it("se lit d'un coup d'œil : ni vide, ni long", () => {
    expect(readFlash("  Évacuez.  ")).toBe("Évacuez.");
    expect(() => readFlash("   ")).toThrow();
    expect(() => readFlash("x".repeat(FLASH_MAX + 1))).toThrow(/500/);
  });

  it("attend chacun jusqu'à son accusé, dont la première heure fait foi", () => {
    const { state, message } = flash(["a", "B"]);
    expect(pendingFlashes(state, "b")).toHaveLength(1);
    const one = acknowledge(state, "x", message.id, "b", AT);
    expect(pendingFlashes(one, "B")).toEqual([]);
    expect(pendingFlashes(one, "a")).toHaveLength(1);
    expect(acknowledge(one, "x", message.id, "B", "2026-12-31T11:00:00.000Z")).toBe(one);
  });

  it("ne se laisse pas accuser par qui n'en est pas destinataire, l'auteur compris", () => {
    const { state, message } = flash(["a"]);
    for (const who of ["chef", "z"]) expect(() => acknowledge(state, "x", message.id, who, AT)).toThrow(/n'attend pas/);
  });

  it("supprimé par son auteur, il n'attend plus personne", () => {
    const { state, message } = flash(["a"]);
    const gone = erase(state, "x", message.id, "chef", AT);
    expect(pendingFlashes(gone, "a")).toEqual([]);
    expect(() => acknowledge(gone, "x", message.id, "a", AT)).toThrow(/supprimé/);
  });
});
