import { describe, expect, it } from "vitest";
import { SMOKE_FULL_PX, SMOKE_HIDDEN_PX, smokeVisibility } from "@/lib/map/smoke";

// ============================================================================
// Fumée NRBC : elle se retire quand le gabarit ne fait plus que quelques
// dizaines de pixels à l'écran — une bouffée a une taille plancher, et le
// nuage déborderait alors du périmètre calculé : il se lirait comme une zone
// plus grande que la vraie. Éteinte, elle ne demande plus aucune image.
// ============================================================================

describe("visibilité de la fumée selon la taille du panache à l'écran", () => {
  it("absente sous le seuil, pleine au-delà", () => {
    expect(smokeVisibility(0)).toBe(0);
    expect(smokeVisibility(SMOKE_HIDDEN_PX)).toBe(0);
    expect(smokeVisibility(SMOKE_FULL_PX)).toBe(1);
    expect(smokeVisibility(10 * SMOKE_FULL_PX)).toBe(1);
  });

  it("fondu continu et croissant entre les deux", () => {
    const mi = smokeVisibility((SMOKE_HIDDEN_PX + SMOKE_FULL_PX) / 2);
    expect(mi).toBeCloseTo(0.5, 12);
    let prec = 0;
    for (let px = SMOKE_HIDDEN_PX; px <= SMOKE_FULL_PX; px += 4) {
      const v = smokeVisibility(px);
      expect(v).toBeGreaterThanOrEqual(prec);
      prec = v;
    }
  });
});
