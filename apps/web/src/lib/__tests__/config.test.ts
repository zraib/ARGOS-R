import { describe, expect, it } from "vitest";
import { liveSimEnabled } from "@/lib/config";

describe("liveSimEnabled — pas d'événements inventés en production", () => {
  it("est coupée dans une construction de production", () => {
    expect(liveSimEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(liveSimEnabled({ NODE_ENV: "production", NEXT_PUBLIC_DEMO_SIM: "" })).toBe(false);
  });

  it("reste active en développement", () => {
    expect(liveSimEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(liveSimEnabled({})).toBe(true);
  });

  it("obéit à NEXT_PUBLIC_DEMO_SIM dans les deux sens", () => {
    expect(liveSimEnabled({ NODE_ENV: "production", NEXT_PUBLIC_DEMO_SIM: "on" })).toBe(true);
    expect(liveSimEnabled({ NODE_ENV: "development", NEXT_PUBLIC_DEMO_SIM: "OFF" })).toBe(false);
  });
});
