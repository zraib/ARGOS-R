import { describe, expect, it } from "vitest";
import { floatingChannels, isOnline, maxOpenWindows, orderConversations, windowOffset, withOpened } from "@/lib/chat";
import { canal, dernier } from "./comms-kit";

const dm = (id: string, last?: number) => canal(id, { kind: "direct", last: last ? dernier(last) : undefined });

const chans = [
  canal("n-commandement"),
  dm("dm-a_moi", 2),
  dm("dm-b_moi", 10),
  canal("p-1", { kind: "private", name: "Piste" }),
  canal("p-2", { kind: "private", name: "Fermé", closed: true }),
  canal("dm-c_d", { kind: "direct", basis: "observer" }),
];

describe("conversations flottantes", () => {
  it("retient les conversations directes et les canaux privés dont on est membre, pas ceux du dispositif, ni les fermés, ni les échanges des autres", () => {
    expect(floatingChannels(chans).map((c) => c.id)).toEqual(["dm-a_moi", "dm-b_moi", "p-1"]);
  });

  it("ordonne : fenêtres ouvertes d'abord, puis la plus récemment active", () => {
    expect(orderConversations(floatingChannels(chans), ["p-1"]).map((c) => c.id)).toEqual(["p-1", "dm-b_moi", "dm-a_moi"]);
    expect(orderConversations(floatingChannels(chans), []).map((c) => c.id)).toEqual(["dm-b_moi", "dm-a_moi", "p-1"]);
  });

  it("la présence est la connexion", () => {
    const online = [{ matricule: "A", role: "pct_chef", sessions: 1, since: "" }];
    expect(isOnline("a", online)).toBe(true);
    expect(isOnline("b", online)).toBe(false);
    expect(isOnline(undefined, online)).toBe(false);
  });

  it("une fenêtre sur téléphone, sinon ce que la largeur permet entre les boutons et la réserve", () => {
    expect(maxOpenWindows(375)).toBe(1);
    // 1024 − 92 − 420 = 512 → une fenêtre de 332 px.
    expect(maxOpenWindows(1024)).toBe(1);
    // 1440 − 512 = 928 → deux fenêtres.
    expect(maxOpenWindows(1440)).toBe(2);
    // Jamais plus de quatre.
    expect(maxOpenWindows(4000)).toBe(4);
  });

  it("place les fenêtres à partir de la colonne des boutons, sans se chevaucher", () => {
    expect(windowOffset(0, 1440)).toBe(84);
    expect(windowOffset(1, 1440)).toBe(84 + 332);
    expect(windowOffset(0, 375)).toBe(76);
    // Sans Copilot, le bouton des conversations prend le coin : les fenêtres s'alignent sur la marge.
    expect(windowOffset(0, 1440, false)).toBe(24);
    expect(windowOffset(0, 375, false)).toBe(16);
    expect(maxOpenWindows(1024, false)).toBe(1);
  });

  it("ouvrir met en tête et ne garde que les plus récentes", () => {
    expect(withOpened(["a", "b"], "c", 2)).toEqual(["c", "a"]);
    expect(withOpened(["a", "b"], "b", 3)).toEqual(["b", "a"]);
    expect(withOpened([], "a", 0)).toEqual(["a"]);
  });
});
