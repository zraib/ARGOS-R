import { describe, expect, it } from "vitest";
import { MOYENS_FR } from "@/lib/i18n/areas/moyens.fr";
import { FR_DICT } from "@/lib/i18n/translations.fr";
import { mergeNotice, noticeText, noticeTime, unseenNotices } from "@/lib/notices";
import type { Notice } from "@/lib/types";

const n = (id: string): Notice => ({ id, at: "2026-09-10T08:05:00Z", kind: "incident_declared", incidentId: "INC-1", titre: "Crue", region: "Casablanca-Settat", ll: [-7.6, 33.58], sev: "medium", type: "flood" });

describe("alertes adressées", () => {
  it("ne compte que celles qui n'ont pas été ouvertes", () => {
    expect(unseenNotices([n("a"), n("b"), n("c")], ["b"]).map((x) => x.id)).toEqual(["a", "c"]);
  });
  it("une alerte reçue se place en tête, jamais deux fois", () => {
    const base = [n("a")];
    expect(mergeNotice(base, n("b")).map((x) => x.id)).toEqual(["b", "a"]);
    expect(mergeNotice(base, n("a")).map((x) => x.id)).toEqual(["a"]);
  });
  it("l'heure se lit en local, et un horodatage illisible ne casse rien", () => {
    expect(noticeTime("2026-09-10T08:05:00")).toBe("08:05");
    expect(noticeTime("n'importe quoi")).toBe("—");
  });
  it("une demande de moyens dit qui demande ; sa réponse dit laquelle", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", needId: "REQ-1", incidentId: "INC-1", label: "Deux citernes" };
    const dit = (n: Notice) => noticeText(n, FR_DICT, MOYENS_FR.notice);
    expect(dit({ ...base, kind: "means_requested", urgency: "high", from: "civil", byName: "A. Naciri" })).toEqual({ title: "Deux citernes", what: "Le PC opérationnel demande un moyen", detail: "A. Naciri" });
    expect(dit({ ...base, kind: "means_answered", outcome: "refused", detail: "Déjà engagées" }).what).toBe("Demande refusée : Déjà engagées");
    expect(dit(n("a"))).toMatchObject({ title: "Crue", detail: "Casablanca-Settat" });
  });
});
