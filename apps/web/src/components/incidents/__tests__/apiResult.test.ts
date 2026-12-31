import { describe, expect, it } from "vitest";
import { apiAttempt, apiOutcome, failureMessage } from "@/components/incidents/apiResult";

const answer = (status: number) => Promise.resolve({ response: { ok: status >= 200 && status < 300, status } });

describe("apiOutcome", () => {
  it("rend « ok » sur une réponse 2xx, avec ou sans corps", async () => {
    expect(await apiOutcome(answer(200))).toBe("ok");
    expect(await apiOutcome(answer(201))).toBe("ok");
    expect(await apiOutcome(answer(204))).toBe("ok");
  });

  it("rend « denied » sur un 403, même si le client ne rapporte aucune erreur", async () => {
    const sansErreur = Promise.resolve({ data: undefined, error: undefined, response: { ok: false, status: 403 } });
    expect(await apiOutcome(sansErreur)).toBe("denied");
  });

  it("rend « rejected » sur les autres refus", async () => {
    expect(await apiOutcome(answer(400))).toBe("rejected");
    expect(await apiOutcome(answer(404))).toBe("rejected");
    expect(await apiOutcome(answer(422))).toBe("rejected");
    expect(await apiOutcome(answer(500))).toBe("rejected");
  });

  it("rend « offline » quand l'appel lève (liaison tombée), sans lever lui-même", async () => {
    expect(await apiOutcome(Promise.reject(new TypeError("Failed to fetch")))).toBe("offline");
  });
});

describe("failureMessage", () => {
  const dict = {
    denied: "{action} — action refusée.",
    rejected: "{action} — demande rejetée.",
    offline: "{action} — serveur injoignable.",
  };

  it("nomme le geste tenté dans la phrase de l'issue", () => {
    expect(failureMessage(dict, "denied", "Archiver")).toBe("Archiver — action refusée.");
    expect(failureMessage(dict, "rejected", "Archiver")).toBe("Archiver — demande rejetée.");
    expect(failureMessage(dict, "offline", "Archiver")).toBe("Archiver — serveur injoignable.");
  });

  it("dit la raison du serveur quand l'état des choses l'interdit (409), et elle seule", async () => {
    const refus = (status: number) => Promise.resolve({ error: { message: "U4 sert déjà INC-1." }, response: { ok: false, status } });
    const { outcome, said } = await apiAttempt(refus(409));
    expect([outcome, said]).toEqual(["rejected", "U4 sert déjà INC-1."]);
    expect(failureMessage(dict, "rejected", "Modifier", said)).toBe("U4 sert déjà INC-1.");
    expect(await apiAttempt(refus(400))).toEqual({ outcome: "rejected" });
    expect(await apiAttempt(refus(403))).toEqual({ outcome: "denied" });
  });
});
