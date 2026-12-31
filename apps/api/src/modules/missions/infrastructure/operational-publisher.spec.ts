import { Test } from "@nestjs/testing";
import { CommsService } from "@/modules/comms/application/comms.service";
import { DomainService } from "@/modules/domain/domain.service";
import { sideOfCorps } from "@/shared/sides";
import { CatalogService } from "@/modules/domain/catalog.service";
import { OperationalMissionEventPublisher } from "@/modules/missions/infrastructure/operational-mission-event.publisher";
import type { MissionSnapshot } from "@/modules/missions/domain/mission";
import type { MissionEvent } from "@/modules/missions/ports/mission-events.port";

// ============================================================================
// ARGOS — ce que la boucle rend VISIBLE (lot P1-a)
//
// Le lot S1 laissait les missions inertes. Ce test verrouille les trois effets
// qui les rendent visibles au commandement : la ligne de fil, le message dans
// le canal de l'incident, et la posture de l'unité qui suit ses jalons au lieu
// d'être ressaisie à la main.
// ============================================================================

function snap(over: Partial<MissionSnapshot> = {}): MissionSnapshot {
  return {
    id: "M-0001",
    kind: "order",
    incidentId: "INC-2613",
    label: "3e BG — renfort sur zone",
    from: { role: "pct_chef", userId: "c.pct_chef" },
    to: { role: "resp_unit", entity: "U2" },
    state: "issued",
    milestones: [],
    payload: { kind: "order", unitId: "U2" },
    issuedAt: "2026-08-30T09:00:00.000Z",
    updatedAt: "2026-08-30T09:00:00.000Z",
    ...over,
  };
}

const ev = (type: MissionEvent["type"], mission: MissionSnapshot): MissionEvent => ({
  type,
  mission,
  at: "2026-08-30T09:00:00.000Z",
});

async function build() {
  const comms = { report: jest.fn() };
  const mod = await Test.createTestingModule({
    providers: [DomainService, CatalogService, { provide: CommsService, useValue: comms }, OperationalMissionEventPublisher],
  }).compile();
  return {
    publisher: mod.get(OperationalMissionEventPublisher),
    domain: mod.get(DomainService),
    comms,
  };
}

describe("Publieur opérationnel — la boucle devient visible", () => {
  it("inscrit chaque transition dans le fil du poste de commandement", async () => {
    const { publisher, domain } = await build();
    const before = domain.listFeed().length;
    await publisher.publish(ev("mission.issued", snap()));
    const feed = domain.listFeed();
    expect(feed.length).toBe(before + 1);
    expect(feed[0].txt).toContain("M-0001");
    expect(feed[0].txt).toContain("ORDRE ÉMIS");
  });

  it("écrit l'ordre d'un moyen militaire dans le canal MILITAIRE de l'incident, celui d'un moyen civil dans le commun", async () => {
    const { publisher, domain, comms } = await build();
    const [militaire, civil] = [false, true].map((c) => domain.listUnits().find((u) => (sideOfCorps(u.corps) === "civil") === c)!);
    await publisher.publish(ev("mission.accepted", snap({ state: "accepted", payload: { kind: "order", unitId: militaire.id } })));
    expect(comms.report).toHaveBeenLastCalledWith("INC-2613", expect.stringContaining("ACCUSÉ RÉCEPTION"), "military");
    await publisher.publish(ev("mission.accepted", snap({ state: "accepted", payload: { kind: "order", unitId: civil.id } })));
    expect(comms.report).toHaveBeenLastCalledWith("INC-2613", expect.stringContaining("ACCUSÉ RÉCEPTION"), "joint");
  });

  it("porte le motif d'un refus jusque dans le fil — c'est ce qui le rend exploitable", async () => {
    const { publisher, domain } = await build();
    await publisher.publish(ev("mission.declined", snap({ state: "declined", reason: "Unité déjà engagée sur INC-2607" })));
    expect(domain.listFeed()[0].txt).toContain("Unité déjà engagée sur INC-2607");
  });

  it("la posture de l'unité SUIT les jalons au lieu d'être ressaisie", async () => {
    const { publisher, domain } = await build();
    const unit = domain.listUnits().find((u) => u.dispo === "ready")!;

    await publisher.publish(ev("mission.issued", snap({ state: "issued", payload: { kind: "order", unitId: unit.id } })));
    expect(domain.listUnits().find((u) => u.id === unit.id)?.dispo).toBe("standby");

    await publisher.publish(ev("mission.accepted", snap({ state: "accepted", payload: { kind: "order", unitId: unit.id } })));
    expect(domain.listUnits().find((u) => u.id === unit.id)?.dispo).toBe("standby");

    await publisher.publish(ev("mission.milestone", snap({
      state: "in_progress",
      milestones: [{ key: "en_route", at: "2026-08-30T09:03:00.000Z", by: "r.u2" }],
      payload: { kind: "order", unitId: unit.id },
    })));
    expect(domain.listUnits().find((u) => u.id === unit.id)?.dispo).toBe("deployed");

    await publisher.publish(ev("mission.completed", snap({ state: "completed", payload: { kind: "order", unitId: unit.id } })));
    expect(domain.listUnits().find((u) => u.id === unit.id)?.dispo).toBe("ready");
  });

  it("une diffusion qui échoue ne remonte JAMAIS d'erreur au métier", async () => {
    const { publisher } = await build();
    // Mission volontairement malformée : le publieur doit encaisser.
    await expect(
      publisher.publish(ev("mission.issued", snap({ incidentId: undefined as unknown as string }))),
    ).resolves.toBeUndefined();
  });
});
