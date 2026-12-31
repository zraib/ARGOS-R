import { describe, expect, it } from "vitest";
import { sitrepPublished, sitrepRef } from "@/lib/sitreps";

describe("comptes rendus de situation", () => {
  it("référence numérotée et date lisible, sans inventer une date absente", () => {
    expect(sitrepRef({ number: 7 })).toBe("SITREP-007");
    expect(sitrepRef({ number: 1234 })).toBe("SITREP-1234");
    expect(sitrepPublished({ publishedAt: "pas une date" })).toBe("pas une date");
    expect(sitrepPublished({ publishedAt: "" })).toBe("—");
    expect(sitrepPublished({ publishedAt: "2026-11-30T08:15:00.000Z" })).toMatch(/30 nov\. 2026/);
  });
});
