import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DomainService } from "@/modules/domain/domain.service";
import { unitsNamedOn } from "@/modules/domain/domain.service";
import type { Incident } from "@/modules/domain/domain.types";
import { SEED_INCIDENTS } from "@/modules/domain/seed.data";
import { Mission, type MissionSnapshot } from "@/modules/missions/domain/mission";
import { demoMissions } from "@/modules/missions/infrastructure/demo-missions";
import { DemoOrdersRegistrar } from "@/modules/missions/infrastructure/demo-orders.registrar";
import { InMemoryMissionRepository } from "@/modules/missions/infrastructure/in-memory-mission.repository";
import { SequentialMissionIdGenerator } from "@/modules/missions/infrastructure/sequential-mission-id.generator";

// Une unité que la fiche nomme a reçu un ordre (ADR 0071) : la démonstration
// n'y fait pas exception (ADR 0080).

const at = (incidentId: string, minutes: number) => new Date(Date.parse(SEED_INCIDENTS.find((i) => i.id === incidentId)!.createdAt!) + minutes * 60_000);

describe("ordres de démonstration", () => {
  const saved = { ...process.env };
  /** L'heure de la station ; les minuteries restent les vraies. */
  const clock = (now: Date) => jest.useFakeTimers({ now, doNotFake: ["nextTick", "setImmediate", "clearImmediate", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "queueMicrotask", "performance", "hrtime"] });
  beforeEach(() => {
    process.env.SEED_DEMO_DATA = "on";
    clock(at("INC-2616", 1200));
  });
  afterEach(() => {
    process.env = { ...saved };
    jest.useRealTimers();
  });

  function station(incidents: Incident[] = SEED_INCIDENTS, repo = new InMemoryMissionRepository()) {
    const domain = { findIncident: (id: string) => incidents.find((i) => i.id === id) } as unknown as DomainService;
    return { repo, start: () => new DemoOrdersRegistrar(domain, repo, new SequentialMissionIdGenerator(repo)).onApplicationBootstrap() };
  }

  it("chaque unité qu'une fiche nomme a son ordre, ouvert tant que l'opération l'est", async () => {
    const { repo, start } = station();
    await start();
    const orders = await repo.findAll({ kind: "order" });
    for (const incident of SEED_INCIDENTS) {
      const mine = orders.filter((m) => m.incidentId === incident.id);
      expect(mine.map((m) => m.to.entity).sort()).toEqual([...unitsNamedOn(incident)].sort());
      expect(mine.every((m) => (m.state === "completed") === (incident.st === "closed"))).toBe(true);
    }
  });

  it("aucun pas n'est dans le futur, et chaque ordre se relit comme un vrai", () => {
    for (const minutes of [0, 10, 50, 100, 240, 900]) {
      const now = at("INC-2616", minutes);
      for (const m of demoMissions(SEED_INCIDENTS, now)) {
        const times = [m.issuedAt, m.acceptedAt, m.updatedAt, m.arrival?.at, ...m.milestones.map((s) => s.at)].filter((t): t is string => !!t);
        expect(times.every((t) => Date.parse(t) <= now.getTime())).toBe(true);
        expect(times.every((t) => t >= m.issuedAt && t <= m.updatedAt)).toBe(true);
        const { seeded, ...bare } = { ...m, id: "M-0001" };
        expect(seeded).toBe(true);
        expect(Mission.restore(bare).snapshot()).toEqual(bare);
      }
    }
  });

  it("un redémarrage n'en ajoute pas, et fait franchir les pas que l'heure a rendus passés", async () => {
    const { repo, start } = station();
    clock(at("INC-2616", 12));
    await start();
    const before = (await repo.findAll({ incidentId: "INC-2616" })).map((m) => [m.id, m.state]);
    expect(before).toEqual([[expect.any(String), "accepted"]]);
    jest.setSystemTime(at("INC-2616", 300));
    await start();
    const after = await repo.findAll({ incidentId: "INC-2616" });
    expect(after.find((m) => m.id === before[0][0])?.state).toBe("in_progress");
    const total = (await repo.findAll()).length;
    await start();
    expect((await repo.findAll()).length).toBe(total);
  });

  it("ce qu'un opérateur a fait reste : un ordre touché, une unité retirée de la fiche, une unité partie ailleurs", async () => {
    const { repo, start } = station();
    await start();
    const u2 = (await repo.findAll({ kind: "order", toEntity: "U2" }))[0];
    const { seeded: _, ...touched } = u2;
    await repo.save({ ...touched, state: "cancelled", reason: "Relevée" });
    await start();
    expect(await repo.findById(u2.id)).toEqual({ ...touched, state: "cancelled", reason: "Relevée" });
    expect(await repo.findAll({ kind: "order", toEntity: "U2", incidentId: "INC-2616" })).toHaveLength(1);

    const without = SEED_INCIDENTS.map((i) => (i.id === "INC-2614" ? { ...i, responders: { units: [], hospitals: [] } } : i));
    const other = station(without, new InMemoryMissionRepository());
    const elsewhere: MissionSnapshot = { ...touched, id: "M-0001", incidentId: "INC-2612", state: "accepted", to: { role: "resp_unit", entity: "U4" }, payload: { kind: "order", unitId: "U4" } };
    await other.repo.save(elsewhere);
    await other.start();
    const past = new Set(SEED_INCIDENTS.filter((i) => i.archived).map((i) => i.id));
    const orders = (await other.repo.findAll({ kind: "order" })).filter((m) => !past.has(m.incidentId ?? ""));
    expect(orders.some((m) => m.to.entity === "U1")).toBe(false);
    expect(orders.filter((m) => m.to.entity === "U4").map((m) => m.incidentId)).toEqual(["INC-2612"]);
  });

  it("SEED_DEMO_DATA=off : rien n'est semé, et ce qui l'était s'efface", async () => {
    process.env.STATE_SNAPSHOT = "on";
    process.env.DEV_DATA_DIR = mkdtempSync(join(tmpdir(), "iris-ordres-"));
    let Repo!: typeof InMemoryMissionRepository;
    let store!: typeof import("@/common/dev-store");
    jest.isolateModules(() => {
      Repo = (require("@/modules/missions/infrastructure/in-memory-mission.repository") as { InMemoryMissionRepository: typeof InMemoryMissionRepository }).InMemoryMissionRepository;
      store = require("@/common/dev-store") as typeof store;
    });
    const first = new Repo();
    const own = { ...demoMissions(SEED_INCIDENTS, new Date())[0], id: "M-0099", seeded: undefined };
    await station(SEED_INCIDENTS, first).start();
    await first.save(own);
    await store.flushDevState();
    process.env.SEED_DEMO_DATA = "off";
    const second = new Repo();
    await station(SEED_INCIDENTS, second).start();
    expect((await second.findAll()).map((m) => m.id)).toEqual(["M-0099"]);
  });
});
