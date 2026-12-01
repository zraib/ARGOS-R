import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DOMAIN_RELOAD_MS, throttledReload } from "@/lib/realtime/throttle";

// Une rafale de changements poussés par le flux ne doit pas faire relire le
// domaine (18 requêtes) à chaque événement : une relecture tout de suite, puis
// une seule à la fin de la fenêtre — et la dernière n'est jamais perdue.
describe("throttledReload", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("relit tout de suite, puis une seule fois à la fin d'une rafale", () => {
    const reload = vi.fn();
    const go = throttledReload(reload, () => Date.now());
    go();
    expect(reload).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 10; i++) go();
    expect(reload).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DOMAIN_RELOAD_MS);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("deux événements espacés donnent deux relectures immédiates", () => {
    const reload = vi.fn();
    const go = throttledReload(reload, () => Date.now());
    go();
    vi.advanceTimersByTime(DOMAIN_RELOAD_MS + 1);
    go();
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
