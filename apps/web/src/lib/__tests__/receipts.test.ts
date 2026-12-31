import { describe, expect, it } from "vitest";
import { applyReceipt, readersOf, receiptState } from "@/lib/comms/receipts";
import { fil, membre, message } from "./comms-kit";

const vide = { read: {}, delivered: {} };

describe("accusés de lecture", () => {
  it("lit l'état d'un message pour le correspondant d'en face, quelle que soit la casse", () => {
    expect(receiptState(4, "H.Alami", vide)).toBe("sent");
    expect(receiptState(4, "H.Alami", { read: {}, delivered: { "h.alami": 5 } })).toBe("delivered");
    expect(receiptState(4, "H.Alami", { read: { "h.alami": 4 }, delivered: { "h.alami": 5 } })).toBe("read");
    // Un message arrivé après la marque n'est pas encore lu ; sans correspondant connu, rien de plus qu'« envoyé ».
    expect(receiptState(6, "h.alami", { read: { "h.alami": 4 }, delivered: { "h.alami": 5 } })).toBe("sent");
    expect(receiptState(4, undefined, { read: { "h.alami": 9 }, delivered: {} })).toBe("sent");
  });

  it("« lu par » : les membres qui ont atteint le message, sans son auteur ni ceux qui n'ont pas encore accepté", () => {
    const membres = [membre("a", "far_chef"), membre("B", "pct_chef"), membre("c", "far_operations"), membre("z", "coia", { basis: "invited" })];
    expect(readersOf(7, "a", membres, { read: { a: 9, b: 7, c: 6, z: 9 }, delivered: {} }).map((p) => p.matricule)).toEqual(["B"]);
  });

  it("lire, c'est avoir reçu ; un accusé en retard ne fait pas reculer la marque", () => {
    const lu = applyReceipt(fil([message(1)]), "H.Alami", "read", 5);
    expect(lu.read).toEqual({ "h.alami": 5 });
    expect(lu.delivered).toEqual({ "h.alami": 5 });
    expect(applyReceipt(lu, "h.alami", "delivered", 3)).toBe(lu);
    expect(applyReceipt(lu, "h.alami", "delivered", 8)).toMatchObject({ read: { "h.alami": 5 }, delivered: { "h.alami": 8 } });
  });
});
