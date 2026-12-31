import { describe, expect, it } from "vitest";
import { sitrepPublished } from "@/lib/sitreps";

describe("comptes rendus de situation", () => {
  it("date lisible, sans inventer une date absente", () => {
    expect(sitrepPublished({ publishedAt: "pas une date" })).toBe("pas une date");
    expect(sitrepPublished({ publishedAt: "" })).toBe("—");
    expect(sitrepPublished({ publishedAt: "2026-11-30T08:15:00.000Z" })).toMatch(/30 nov\. 2026/);
  });
});
