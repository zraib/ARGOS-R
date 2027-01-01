// ============================================================================
// ARGOS — tests unitaires d'OrderService
//
// Ces tests SONT la démonstration de l'inversion des dépendances : ils
// exercent l'intégralité des cas d'usage sans base de données, sans Docker,
// sans conteneur NestJS et sans le moindre `import` d'infrastructure. Le
// service est instancié à la main avec cinq doublures qui implémentent les
// ports. Si un jour il fallait démarrer Postgres pour lancer ce fichier, c'est
// que le découplage aurait été rompu.
// ============================================================================

import { OrderService, type OrderActor } from "@/modules/orders/application/order.service";
import { OrderNotFoundError, OrderOverlapError, OrderRightError, OrderTransitionError, OrderValidationError } from "@/modules/orders/domain/order-errors";
import type { OrderSnapshot } from "@/modules/orders/domain/order";
import type { Clock } from "@/modules/orders/ports/clock.port";
import type { OrderIdGenerator } from "@/modules/orders/ports/order-id.port";
import type { OrderEvent, OrderEventPublisher } from "@/modules/orders/ports/order-events.port";
import type { OrderQuery, OrderRepository } from "@/modules/orders/ports/order-repository.port";
import type { OrderUnits } from "@/modules/orders/ports/order-units.port";

/** Doublure de dépôt : une Map. Substituable à n'importe quel adaptateur réel. */
class FakeOrderRepository implements OrderRepository {
  readonly items = new Map<string, OrderSnapshot>();
  saveCalls = 0;

  async findById(id: string): Promise<OrderSnapshot | null> {
    return this.items.get(id) ?? null;
  }

  async findAll(q: OrderQuery = {}): Promise<OrderSnapshot[]> {
    return [...this.items.values()].filter((o) => (q.unitId === undefined || o.unitId === q.unitId) && (q.incidentId === undefined || o.incidentId === q.incidentId));
  }

  async lastSequence(): Promise<number> {
    return [...this.items.keys()].reduce((max, id) => Math.max(max, parseInt(id.replace(/\D/g, ""), 10) || 0), 0);
  }

  async save(order: OrderSnapshot): Promise<void> {
    this.saveCalls += 1;
    this.items.set(order.id, order);
  }
}

/** Une horloge qu'on avance à la main. */
class HandClock implements Clock {
  constructor(private at = new Date("2026-08-09T06:15:00.000Z")) {}
  now(): Date {
    return this.at;
  }
  pass(hours: number): void {
    this.at = new Date(this.at.getTime() + hours * 3_600_000);
  }
}

class FixedIdGenerator implements OrderIdGenerator {
  private seq = 1000;
  async next(): Promise<string> {
    this.seq += 1;
    return `BT-${this.seq}`;
  }
}

class RecordingPublisher implements OrderEventPublisher {
  readonly events: OrderEvent[] = [];
  async publish(event: OrderEvent): Promise<void> {
    this.events.push(event);
  }
}

const UNITS: OrderUnits = {
  find: (id) =>
    ({
      U2: { name: "3e Bataillon du Génie", side: "military" as const, requestsOnly: false },
      U4: { name: "2e Groupe Logistique", side: "military" as const, requestsOnly: false },
      U7: { name: "2e Groupement d'Intervention", side: "civil" as const, requestsOnly: false },
      U12: { name: "Compagnie de Montagne", side: "military" as const, requestsOnly: true },
    })[id],
};

const LOG: OrderActor = { username: "f.alaoui", desk: "logistics", sides: ["military"] };
const CIVIL: OrderActor = { username: "k.filali", desk: "logistics", sides: ["civil"] };
const GENIE: OrderActor = { username: "s.bennani", desk: "unit", unitId: "U2" };

describe("OrderService — cas d'usage des bons de travail", () => {
  let repo: FakeOrderRepository;
  let events: RecordingPublisher;
  let clock: HandClock;
  let service: OrderService;

  const DUE = "2026-08-09T14:00:00.000Z";
  const give = (over: Partial<Parameters<OrderService["create"]>[0]> = {}, by: OrderActor = LOG) =>
    service.create({ subject: "Déblaiement RP2010", unitId: "U2", priority: "high", sla: DUE, ...over }, by);
  const done = async () => {
    const { id } = await give({ assignee: "Adj. R. Rahmouni" });
    await service.changeStatus(id, "inprogress", GENIE);
    await service.changeStatus(id, "done", GENIE);
    return id;
  };

  beforeEach(() => {
    repo = new FakeOrderRepository();
    events = new RecordingPublisher();
    clock = new HandClock();
    // Instanciation directe : aucune infrastructure, aucun conteneur DI.
    service = new OrderService(repo, clock, new FixedIdGenerator(), events, UNITS);
  });

  it("donné par la logistique, un bon est approuvé d'office ; assigné si l'exécutant est connu", async () => {
    const order = await give();
    expect(order).toMatchObject({ id: "BT-1001", status: "approved", unit: "3e Bataillon du Génie", unitId: "U2", openedBy: "f.alaoui", sla: DUE, created: "2026-08-09T06:15:00.000Z" });
    expect(await repo.findById("BT-1001")).toEqual(order);
    expect((await give({ assignee: "Cne. A. Kabbaj" })).status).toBe("assigned");
  });

  it("demandé par l'unité, il attend la logistique", async () => {
    const { id, status } = await give({}, GENIE);
    expect(status).toBe("requested");
    await expect(service.changeStatus(id, "approved", GENIE)).rejects.toBeInstanceOf(OrderRightError);
    expect((await service.changeStatus(id, "approved", LOG)).status).toBe("approved");
  });

  it("publie un événement métier après écriture", async () => {
    await give();
    expect(events.events).toHaveLength(1);
    expect(events.events[0]).toMatchObject({ type: "order.created", actor: "f.alaoui" });
  });

  it("refuse un objet vide (erreur de domaine, pas HTTP)", async () => {
    await expect(give({ subject: "   " })).rejects.toBeInstanceOf(OrderValidationError);
    expect(repo.saveCalls).toBe(0);
  });

  it("une échéance est un moment à venir", async () => {
    await expect(give({ sla: "Demain 10:00" })).rejects.toThrow("une date et une heure");
    await expect(give({ sla: "2026-08-09T05:00:00.000Z" })).rejects.toThrow("déjà passée");
  });

  it("un bon va à une unité du registre, du côté de celui qui le donne", async () => {
    await expect(give({ unitId: "U99" })).rejects.toBeInstanceOf(OrderValidationError);
    await expect(give({ unitId: "U7" })).rejects.toThrow("PC opérationnel");
    await expect(give({}, CIVIL)).rejects.toThrow("PC FAR");
    expect((await give({ unitId: "U7" }, CIVIL)).status).toBe("approved");
    await expect(give({ unitId: "U4" }, GENIE)).rejects.toBeInstanceOf(OrderRightError);
  });

  it("la Gendarmerie Royale demande un travail ; on ne le lui donne pas", async () => {
    await expect(give({ unitId: "U12" })).rejects.toThrow("hiérarchie");
    const montagne: OrderActor = { username: "z.lahlou", desk: "unit", unitId: "U12" };
    expect((await give({ unitId: "U12" }, montagne)).status).toBe("requested");
  });

  it("suit le cycle complet, chacun à sa place", async () => {
    const { id } = await give();
    expect((await service.assign(id, "Adj. R. Rahmouni", GENIE)).status).toBe("assigned");
    await service.changeStatus(id, "inprogress", GENIE);
    await service.changeStatus(id, "done", GENIE);
    await expect(service.changeStatus(id, "verified", GENIE)).rejects.toBeInstanceOf(OrderRightError);
    expect((await service.changeStatus(id, "verified", LOG)).status).toBe("verified");
  });

  it("un contrôle refusé dit ce qui est à reprendre, et la remarque tombe quand le travail est rendu", async () => {
    const id = await done();
    await expect(service.changeStatus(id, "inprogress", LOG)).rejects.toBeInstanceOf(OrderValidationError);
    await expect(service.changeStatus(id, "inprogress", GENIE, "Encore")).rejects.toBeInstanceOf(OrderRightError);
    expect(await service.changeStatus(id, "inprogress", LOG, "Le talus n'est pas purgé")).toMatchObject({ status: "inprogress", returnReason: "Le talus n'est pas purgé" });
    expect((await service.changeStatus(id, "done", GENIE)).returnReason).toBeUndefined();
  });

  it("interdit un saut d'étape, et de commencer sans exécutant", async () => {
    const { id } = await give();
    await expect(service.changeStatus(id, "done", LOG)).rejects.toBeInstanceOf(OrderTransitionError);
    await expect(service.changeStatus(id, "assigned", LOG)).rejects.toBeInstanceOf(OrderValidationError);
  });

  it("gèle un bon vérifié (état terminal)", async () => {
    const id = await done();
    await service.changeStatus(id, "verified", LOG);
    await expect(service.amend(id, { priority: "low" }, LOG)).rejects.toBeInstanceOf(OrderTransitionError);
    await expect(service.cancel(id, "trop tard", LOG)).rejects.toBeInstanceOf(OrderTransitionError);
  });

  it("l'unité retire ou corrige sa demande ; un bon donné n'est plus à elle", async () => {
    const mine = await give({}, GENIE);
    expect((await service.amend(mine.id, { priority: "urgent" }, GENIE)).priority).toBe("urgent");
    expect(await service.cancel(mine.id, "Réparé sur place", GENIE)).toMatchObject({ status: "cancelled", cancelReason: "Réparé sur place" });
    expect(events.events.at(-1)).toMatchObject({ type: "order.cancelled", before: { status: "requested" } });
    const given = await give();
    await expect(service.amend(given.id, { priority: "low" }, GENIE)).rejects.toBeInstanceOf(OrderRightError);
    await expect(service.cancel(given.id, "Non", GENIE)).rejects.toBeInstanceOf(OrderRightError);
    await expect(service.cancel(given.id, "  ", LOG)).rejects.toBeInstanceOf(OrderValidationError);
  });

  it("changer d'unité rend le bon à désigner ; le travail commencé ne change plus de mains", async () => {
    const { id } = await give({ assignee: "Adj. R. Rahmouni" });
    expect(await service.amend(id, { unitId: "U4" }, LOG)).toMatchObject({ unit: "2e Groupe Logistique", unitId: "U4", assignee: "", status: "approved" });
    await expect(service.getById(id, GENIE)).rejects.toBeInstanceOf(OrderNotFoundError);
    const started = await give({ assignee: "Adj. R. Rahmouni" });
    await service.changeStatus(started.id, "inprogress", GENIE);
    await expect(service.amend(started.id, { unitId: "U4" }, LOG)).rejects.toBeInstanceOf(OrderTransitionError);
  });

  it("un lieu à remettre en état n'a qu'un travail en cours ; changé d'opération, le bon ne le répare plus", async () => {
    const { id } = await give({ incidentId: "INC-1", damageId: "EV-1" });
    await expect(give({ incidentId: "INC-1", damageId: "EV-1" })).rejects.toBeInstanceOf(OrderOverlapError);
    expect((await give({ incidentId: "INC-1", damageId: "EV-2" })).damageId).toBe("EV-2");
    await service.cancel(id, "Le pont est remplacé par un gué", LOG);
    const next = await give({ incidentId: "INC-1", damageId: "EV-1" });
    expect((await service.repairs()).map((o) => o.damageId).sort()).toEqual(["EV-1", "EV-2"]);
    expect((await service.amend(next.id, { incidentId: "INC-1" }, LOG)).damageId).toBe("EV-1");
    expect(await service.amend(next.id, { incidentId: "INC-2" }, LOG)).not.toHaveProperty("damageId");
  });

  it("chacun ne lit que les bons qui le regardent", async () => {
    await give();
    await give({ unitId: "U4" });
    await give({ unitId: "U7" }, CIVIL);
    expect((await service.list(LOG)).map((o) => o.unitId)).toEqual(["U2", "U4"]);
    expect((await service.list(GENIE)).map((o) => o.unitId)).toEqual(["U2"]);
    expect((await service.list(CIVIL)).map((o) => o.unitId)).toEqual(["U7"]);
    expect(await service.list({ ...GENIE, unitId: undefined })).toEqual([]);
    await expect(service.getById("BT-0000", LOG)).rejects.toBeInstanceOf(OrderNotFoundError);
  });

  it("« en retard » : l'échéance est passée et le travail n'est pas fini", async () => {
    await give({ priority: "urgent" });
    await give({ sla: "2026-08-10T14:00:00.000Z" });
    await done();
    expect((await service.summary(LOG)).overdue).toBe(0);
    clock.pass(9);
    expect(await service.summary(LOG)).toMatchObject({ total: 3, open: 2, overdue: 1, byStatus: { done: 1 } });
  });

  it("le retard est signalé une fois par échéance", async () => {
    const { id, updatedAt } = await give();
    clock.pass(9);
    expect(await service.alertLate()).toBe(1);
    expect(events.events.at(-1)).toMatchObject({ type: "order.late", order: { id, updatedAt } });
    expect(await service.alertLate()).toBe(0);
    await service.amend(id, { sla: "2026-08-09T18:00:00.000Z" }, LOG);
    expect(await service.alertLate()).toBe(0);
    clock.pass(4);
    expect(await service.alertLate()).toBe(1);
  });

  it("une opération close arrête le travail commandé pour elle ; celui qui est rendu reste à vérifier", async () => {
    const running = await give({ incidentId: "INC-1" });
    const elsewhere = await give();
    const { id } = await give({ incidentId: "INC-1", assignee: "Adj. R. Rahmouni" });
    await service.changeStatus(id, "inprogress", GENIE);
    await service.changeStatus(id, "done", GENIE);
    expect(await service.closeIncident("INC-1", "Opération close.", "a.berrami")).toBe(1);
    expect(await repo.findById(running.id)).toMatchObject({ status: "cancelled", cancelReason: "Opération close." });
    expect((await repo.findById(elsewhere.id))?.status).toBe("approved");
    expect((await service.openOn("INC-1")).map((x) => x.order.id)).toEqual([id]);
  });

  it("un bon d'avant, au texte libre, se lit encore, n'est jamais en retard, et reçoit une vraie échéance", async () => {
    await repo.save({ id: "BT-9", subject: "Motopompe", unit: "3e BG", assignee: "", priority: "urgent", status: "approved", sla: "Aujourd'hui 14:00", created: "06:15", updatedAt: "2026-08-01T00:00:00.000Z" });
    clock.pass(100);
    expect((await service.summary(LOG)).overdue).toBe(0);
    expect((await service.amend("BT-9", { sla: "Aujourd'hui 14:00", priority: "high" }, LOG)).sla).toBe("Aujourd'hui 14:00");
    expect(await service.amend("BT-9", { unitId: "U2", sla: "2026-08-20T14:00:00.000Z" }, LOG)).toMatchObject({ unitId: "U2", sla: "2026-08-20T14:00:00.000Z" });
  });
});
