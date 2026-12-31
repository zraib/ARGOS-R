// ============================================================================
// ARGOS — gate de sécurité du module « bons de travail »
//
// Le découplage vis-à-vis de la base ne relâche RIEN sur la sécurité : les
// routes passent par les mêmes gardes globales (JWT + RBAC default-deny) que le
// reste de l'API. Ce fichier le prouve de bout en bout, avec les comptes du jeu
// de démonstration : qui donne, qui exécute, qui l'apprend (ADR 0066).
// ============================================================================

import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { ApiPipe } from "@/common/pipes/api.pipe";
import { OrderService } from "@/modules/orders/application/order.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import type { WorkOrderNotice } from "@/modules/realtime/realtime.service";

const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const SEISME = "INC-2616";

describe("Bons de travail — qui donne, qui exécute, qui l'apprend", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = async (role: string, username: string) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const FAR = ["far_logistique", "f.alaoui"] as const;
  const PCT = ["pct_logistique", "y.sabri"] as const;
  const PCO = ["pco_logistique", "k.filali"] as const;
  /** Le 3e Bataillon du Génie : son responsable, et celui de son parc. */
  const GENIE = ["resp_unit", "s.bennani"] as const;
  const PARC = ["resp_equipment", "e.saidi"] as const;

  const open = async (who: readonly [string, string], over: object = {}) =>
    base().post("/api/orders").set(await as(...who)).send({ subject: "Purger le talus de la RP2010", unitId: "U2", priority: "urgent", sla: inHours(6), ...over });
  const step = async (who: readonly [string, string], id: string, body: object) => base().patch(`/api/orders/${id}/status`).set(await as(...who)).send(body);
  const told = (matricule: string, id: string) =>
    app.get(NoticesService).listFor(matricule).filter((n): n is WorkOrderNotice => n.kind === "work_order" && n.orderId === id).map((n) => n.step);

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ApiPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("refuse l'accès sans jeton (401), et à qui n'a rien à y faire (403)", async () => {
    await base().get("/api/orders").expect(401);
    await base().get("/api/orders").set(await as("resp_morgue", "j.bouzid")).expect(403);
    await base().get("/api/orders").set(await as("admin", "h.alami")).expect(200);
    expect((await open(["admin", "h.alami"])).status).toBe(403);
    // Le chef suit ce que sa cellule commande, sans le faire à sa place.
    await base().get("/api/orders").set(await as("far_chef", "t.mansouri")).expect(200);
    expect((await open(["far_chef", "t.mansouri"])).status).toBe(403);
  });

  it("la logistique donne un bon : l'unité et son parc l'apprennent, l'exécutent, et la logistique contrôle", async () => {
    const res = await open(FAR, { incidentId: SEISME });
    expect([res.status, res.body.status, res.body.unit]).toEqual([201, "approved", "3e Bataillon du Génie"]);
    const id = res.body.id as string;
    expect([told("s.bennani", id), told("e.saidi", id), told("f.alaoui", id)]).toEqual([["given"], ["given"], []]);

    const named = await base().patch(`/api/orders/${id}/assignee`).set(await as(...GENIE)).send({ assignee: "Adj. R. Rahmouni" }).expect(200);
    expect(named.body.status).toBe("assigned");
    expect((await step(GENIE, id, { status: "inprogress" })).status).toBe(200);
    expect((await step(GENIE, id, { status: "done" })).status).toBe(200);
    // Rendu : la logistique de l'opération, au PC FAR et au PC tactique, contrôle.
    expect([told("f.alaoui", id), told("y.sabri", id)]).toEqual([["done"], ["done"]]);
    expect((await step(GENIE, id, { status: "verified" })).status).toBe(403);
    expect((await step(PCT, id, { status: "inprogress" })).status).toBe(400);
    expect((await step(PCT, id, { status: "inprogress", note: "La chute de blocs continue" })).body.returnReason).toBe("La chute de blocs continue");
    expect(told("s.bennani", id)).toEqual(["returned", "given"]);
    expect((await step(GENIE, id, { status: "done" })).status).toBe(200);
    expect((await step(PCT, id, { status: "verified" })).body.status).toBe("verified");
    expect((await step(PCT, id, { status: "inprogress", note: "Non" })).status).toBe(409);
  });

  it("l'unité demande un travail pour elle-même ; la logistique l'approuve ou le refuse avec son motif", async () => {
    const res = await open(PARC, { subject: "Réparer la motopompe", incidentId: SEISME });
    expect([res.status, res.body.status]).toEqual([201, "requested"]);
    const id = res.body.id as string;
    expect([told("f.alaoui", id), told("s.bennani", id)]).toEqual([["requested"], []]);
    expect((await step(PARC, id, { status: "approved" })).status).toBe(403);
    await base().patch(`/api/orders/${id}/cancel`).set(await as(...FAR)).send({ reason: "Pièce indisponible" }).expect(200);
    expect(told("e.saidi", id)).toEqual(["cancelled"]);
    // Pour une autre unité que la sienne : non.
    expect((await open(PARC, { unitId: "U4" })).status).toBe(403);
  });

  it("chaque côté sert les siens ; un bon qui ne regarde pas le lecteur est introuvable", async () => {
    expect((await open(PCO)).status).toBe(403);
    expect((await open(FAR, { unitId: "U14" })).status).toBe(403);
    const civil = await open(PCO, { unitId: "U14", subject: "Réparer deux véhicules" });
    expect([civil.status, civil.body.status]).toEqual([201, "approved"]);
    await base().get(`/api/orders/${civil.body.id}`).set(await as(...FAR)).expect(404);
    await base().get(`/api/orders/${civil.body.id}`).set(await as(...GENIE)).expect(404);
    const seen = async (who: readonly [string, string]) => (await base().get("/api/orders").set(await as(...who)).expect(200)).body as { unitId: string }[];
    expect(new Set((await seen(GENIE)).map((o) => o.unitId))).toEqual(new Set(["U2"]));
    expect(new Set((await seen(PCO)).map((o) => o.unitId))).toEqual(new Set(["U14"]));
    expect((await seen(FAR)).some((o) => o.unitId === "U14")).toBe(false);
  });

  it("une échéance passée ou écrite à la main est refusée (400), un incident hors de portée introuvable (404)", async () => {
    expect((await open(FAR, { sla: "Aujourd'hui 14:00" })).status).toBe(400);
    expect((await open(FAR, { sla: inHours(-1) })).status).toBe(400);
    expect((await open(FAR, { incidentId: "INC-2614" })).status).toBe(404);
    await base().get("/api/orders/BT-0000").set(await as(...FAR)).expect(404);
  });

  it("l'opération que le lecteur ne voit pas se tait", async () => {
    const id = (await open(FAR, { incidentId: SEISME, unitId: "U4" })).body.id as string;
    const read = async (who: readonly [string, string]) => (await base().get(`/api/orders/${id}`).set(await as(...who)).expect(200)).body;
    expect((await read(PCT)).incidentId).toBe(SEISME);
    const other = await read(["far_logistique", "logistique.ailleurs"]);
    expect([other.incidentId, other.incidentElsewhere, "lateAlertedAt" in other]).toEqual([undefined, true, false]);
  });

  it("l'échéance passée, l'unité et la logistique sont prévenues une fois", async () => {
    const id = (await open(FAR, { incidentId: SEISME })).body.id as string;
    const orders = app.get(OrderService);
    jest.useFakeTimers({ now: Date.now() + 7 * 3_600_000, doNotFake: ["setTimeout", "setInterval", "setImmediate", "nextTick", "queueMicrotask"] });
    try {
      await orders.alertLate();
      await orders.alertLate();
    } finally {
      jest.useRealTimers();
    }
    expect([told("s.bennani", id), told("f.alaoui", id)]).toEqual([["late", "given"], ["late"]]);
  });

  it("expose les indicateurs de pilotage, chacun les siens", async () => {
    const res = await base().get("/api/orders/summary").set(await as(...GENIE)).expect(200);
    const list = await base().get("/api/orders").set(await as(...GENIE)).expect(200);
    expect(res.body.total).toBe(list.body.length);
    expect(res.body).toHaveProperty("byStatus.inprogress");
  });
});
