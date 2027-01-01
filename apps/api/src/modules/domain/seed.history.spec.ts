import { SEED_UNITS } from "@/modules/domain/seed.data";
import { PAST_ENGAGEMENTS, lastSeen, pastIncidents } from "@/modules/domain/seed.history";
import { demoMissions } from "@/modules/missions/infrastructure/demo-missions";

// ============================================================================
// L'année passée de la démonstration : close, archivée, et à sa saison.
// ============================================================================

const NOW = new Date(2027, 0, 12, 9, 0);
const past = pastIncidents({ by: "s.guerraoui", byName: "Samir Guerraoui" }, NOW);

describe("démonstration — l'année écoulée", () => {
  it("un jour du calendrier tombe à sa dernière occurrence, jamais dans les dix derniers jours", () => {
    expect(lastSeen("07-24 16:05", NOW)).toEqual(new Date(2026, 6, 24, 16, 5));
    expect(lastSeen("01-01 08:00", NOW)).toEqual(new Date(2027, 0, 1, 8, 0));
    expect(lastSeen("01-09 03:30", NOW)).toEqual(new Date(2026, 0, 9, 3, 30));
  });

  it("chaque opération est close, archivée, signée et a sa leçon", () => {
    expect(past.length).toBeGreaterThan(20);
    for (const i of past) {
      expect({ id: i.id, st: i.st, archived: i.archived, seeded: i.seeded }).toEqual({ id: i.id, st: "closed", archived: true, seeded: true });
      expect(Date.parse(i.closedAt!)).toBeGreaterThan(Date.parse(i.createdAt!));
      expect(Date.parse(i.closedAt!)).toBeLessThan(NOW.getTime());
      expect(i.closure?.validated?.note).toBeTruthy();
    }
  });

  it("les unités existent, sont nommées sur la fiche, et leurs pas se suivent jusqu'à la clôture", () => {
    for (const e of PAST_ENGAGEMENTS) {
      expect(SEED_UNITS.map((u) => u.id)).toContain(e.unitId);
      expect(past.find((i) => i.id === e.incidentId)?.responders?.units).toContain(e.unitId);
      const steps = [0, e.issued, e.accepted, e.enRoute, e.onSite, e.completed];
      expect({ id: e.incidentId, steps }).toEqual({ id: e.incidentId, steps: [...steps].sort((a, b) => a - b) });
    }
  });

  it("chaque engagement devient un ordre terminé", () => {
    const missions = demoMissions(past, NOW);
    expect(missions).toHaveLength(PAST_ENGAGEMENTS.length);
    expect(new Set(missions.map((m) => m.state))).toEqual(new Set(["completed"]));
  });
});
