import type { HazardKind, WatchLevel } from "@/modules/anticipation/domain/hazards";
import type { RegionOutlook } from "@/modules/anticipation/domain/outlook";
import { KEEP_CHANGES, emptyVigil, restoreVigil, watchRound, type VigilState } from "@/modules/anticipation/domain/vigil";

const at = (h: number) => new Date(Date.UTC(2027, 0, 1, h)).toISOString();
const see = (level: WatchLevel | null, hazard: HazardKind = "rain"): RegionOutlook[] => [
  { region: "Souss-Massa", population: 1, level, days: [], hazards: [{ hazard, level, days: [], peak: level !== null && level > 1 ? { date: "2027-01-03", from: "2027-01-03", province: "Taroudannt", measure: "rain", value: 60 } : null }] },
];
/** Enchaîne des passages ; rend les niveaux dont on a prévenu à chacun. */
const run = (...levels: (WatchLevel | null)[]) => {
  let state: VigilState = emptyVigil();
  const warned = levels.map((l, i) => {
    const r = watchRound(state, see(l), at(i));
    state = r.state;
    return r.warnings.map((w) => w.level)[0] ?? 0;
  });
  return { state, warned };
};

describe("La vigie", () => {
  it("le premier passage prend l'état sans inventer de changement, et prévient de ce qui est déjà haut", () => {
    const { state, warned } = run(3);
    expect(state.changes).toEqual([]);
    expect(warned).toEqual([3]);
  });

  it("prévient à la montée, une seule fois par épisode", () => {
    expect(run(1, 3, 3, 2, 3, 4, 3, 4).warned).toEqual([0, 3, 0, 0, 0, 4, 0, 0]);
  });

  it("un retour au vert ferme l'épisode", () => {
    expect(run(3, 1, 3).warned).toEqual([3, 0, 3]);
  });

  it("note chaque changement avec le jour et le lieu", () => {
    const { state } = run(1, 3, 1);
    expect(state.changes).toEqual([
      { at: at(2), region: "Souss-Massa", hazard: "rain", from: 3, to: 1 },
      { at: at(1), region: "Souss-Massa", hazard: "rain", from: 1, to: 3, date: "2027-01-03", province: "Taroudannt" },
    ]);
  });

  it("une source muette ne change rien", () => {
    const { state, warned } = run(3, null, 3);
    expect(state.changes).toEqual([]);
    expect(warned).toEqual([3, 0, 0]);
  });

  it("ne garde pas plus de changements que prévu, et relit ce qu'elle a écrit", () => {
    const { state } = run(...Array.from({ length: KEEP_CHANGES + 20 }, (_, i): WatchLevel => (i % 2 ? 2 : 1)));
    expect(state.changes).toHaveLength(KEEP_CHANGES);
    expect(restoreVigil(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(restoreVigil({ levels: { x: 9 }, changes: [{ at: "hier" }] })).toEqual(emptyVigil());
    expect(restoreVigil("abîmé")).toEqual(emptyVigil());
  });
});
