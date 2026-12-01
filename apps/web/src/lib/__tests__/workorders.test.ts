import { describe, expect, it } from "vitest";
import { canCancelOrder, isOrderClosed, nextOrderSteps, stepNeedsAssignee } from "@/lib/workorders";
import { hasPermission } from "@/lib/permissions";

// L'écran des bons de travail ne propose que les gestes que le serveur
// accepterait ; il ne montre un bouton qu'au compte qui détient la permission.
describe("bons de travail — étapes proposées", () => {
  it("suit le cycle de vie du domaine, l'annulation ayant son propre geste", () => {
    expect(nextOrderSteps("requested")).toEqual(["approved"]);
    expect(nextOrderSteps("approved")).toEqual(["assigned"]);
    expect(nextOrderSteps("done")).toEqual(["verified", "inprogress"]);
    expect(nextOrderSteps("verified")).toEqual([]);
  });

  it("un bon clos n'est plus annulable ni modifiable", () => {
    expect(isOrderClosed("verified")).toBe(true);
    expect(isOrderClosed("cancelled")).toBe(true);
    expect(canCancelOrder("done")).toBe(false);
    expect(canCancelOrder("inprogress")).toBe(true);
  });

  it("exige un exécutant avant « assigné »", () => {
    expect(stepNeedsAssignee({ assignee: "" }, "assigned")).toBe(true);
    expect(stepNeedsAssignee({ assignee: "  " }, "inprogress")).toBe(true);
    expect(stepNeedsAssignee({ assignee: "Adj. X" }, "assigned")).toBe(false);
    expect(stepNeedsAssignee({ assignee: "" }, "approved")).toBe(false);
  });
});

describe("permissions — masquer un geste refusé", () => {
  it("joker, liste ou inconnues", () => {
    expect(hasPermission("*", "workorders:create")).toBe(true);
    expect(hasPermission(["workorders:view", "workorders:create"], "workorders:create")).toBe(true);
    expect(hasPermission(["workorders:view"], "workorders:update")).toBe(false);
    expect(hasPermission(null, "workorders:view")).toBe(false);
  });
});
