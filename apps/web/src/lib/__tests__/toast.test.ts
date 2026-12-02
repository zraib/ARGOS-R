import { describe, expect, it } from "vitest";
import { toastDuration } from "@/lib/store/shared";

// Un toast reste le temps d'être lu : court pour une confirmation, plus long
// pour une phrase qui explique un refus, jamais indéfiniment.
describe("durée d'un toast", () => {
  it("une confirmation courte reste quatre secondes", () => {
    expect(toastDuration("Enregistré")).toBe(4000);
  });
  it("une phrase longue reste plus longtemps, en proportion", () => {
    const phrase = "Le serveur a refusé la déclaration : votre rôle ne permet pas ce geste. Le formulaire est conservé.";
    expect(toastDuration(phrase)).toBe(1500 + phrase.length * 65);
    expect(toastDuration(phrase)).toBeGreaterThan(4000);
  });
  it("jamais plus de douze secondes", () => {
    expect(toastDuration("x".repeat(600))).toBe(12000);
  });
});
