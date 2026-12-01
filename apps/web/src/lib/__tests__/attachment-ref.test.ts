import { describe, expect, it } from "vitest";
import { attachmentRef } from "@/lib/api-client";

// La fiche rendue par le versement porte l'empreinte, l'auteur et la date ;
// l'API refuse ces champs dans un message. Seuls les quatre champs attendus
// doivent partir, sinon l'envoi d'une pièce jointe échoue en 400.
describe("attachmentRef", () => {
  it("ne garde que id, name, mime et bytes", () => {
    const uploaded = { id: "a1", name: "plan.pdf", mime: "application/pdf", bytes: 2048, sha256: "ab12", by: "h.alami", at: "2026-12-01T08:00:00Z" };
    expect(attachmentRef(uploaded)).toEqual({ id: "a1", name: "plan.pdf", mime: "application/pdf", bytes: 2048 });
  });
});
