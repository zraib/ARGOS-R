// ============================================================================
// IRIS — la porte de l'exercice, devant un vrai serveur HTTP
// ============================================================================

import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import request from "supertest";
import { exerciseProxy, EXERCISE_PREFIX } from "@/modules/exercises/infrastructure/world.proxy";

const listen = (s: Server) => new Promise<number>((ok) => s.listen(0, "127.0.0.1", () => ok((s.address() as AddressInfo).port)));

describe("Porte de l'exercice", () => {
  const seen: { method?: string; url?: string; auth?: string; body: string }[] = [];
  let world: Server;
  let port: number | undefined;
  let active = true;
  const app = express();
  app.use(EXERCISE_PREFIX, exerciseProxy({ port: () => port, holderOf: async (t: string) => (t === "bon" ? "a.berrami" : undefined) }, { isActive: () => active }));
  app.use((_req, res) => void res.status(418).send("le réel"));
  const ask = (path: string, token = "bon") => request(app).get(`${EXERCISE_PREFIX}${path}`).set("Authorization", `Bearer ${token}`);

  beforeAll(async () => {
    world = createServer((req: IncomingMessage, res) => {
      let body = "";
      req.on("data", (c: Buffer) => (body += c.toString()));
      req.on("end", () => {
        seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
        res.setHeader("Access-Control-Allow-Origin", "https://ailleurs");
        res.setHeader("X-Total", "3");
        res.setHeader("Content-Type", "application/json");
        res.statusCode = 201;
        res.end(JSON.stringify({ monde: "exercice" }));
      });
    });
    port = await listen(world);
  });
  afterAll(() => new Promise<void>((ok) => world.close(() => ok())));

  it("passe la demande telle quelle, et rend la réponse sans ses règles d'origine", async () => {
    const res = await request(app).post(`${EXERCISE_PREFIX}/api/incidents?x=1`).set("Authorization", "Bearer bon").send({ titre: "Séisme" }).expect(201);
    expect(res.body).toEqual({ monde: "exercice" });
    expect(res.headers["x-total"]).toBe("3");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(seen.at(-1)).toEqual({ method: "POST", url: "/api/incidents?x=1", auth: "Bearer bon", body: '{"titre":"Séisme"}' });
  });

  it("n'ouvre ni sans jeton, ni avec celui du réel, ni à un compte suspendu", async () => {
    const before = seen.length;
    expect((await request(app).get(`${EXERCISE_PREFIX}/api/incidents`).expect(401)).body.code).toBe("exercise_pass");
    expect((await ask("/api/incidents", "réel").expect(401)).body.code).toBe("exercise_pass");
    active = false;
    await ask("/api/incidents").expect(401);
    active = true;
    expect(seen).toHaveLength(before);
  });

  it("garde les comptes au réel", async () => {
    const before = seen.length;
    expect((await request(app).post(`${EXERCISE_PREFIX}/api/iam/users`).set("Authorization", "Bearer bon").send({}).expect(403)).body.code).toBe("exercise_real_only");
    expect(seen).toHaveLength(before);
  });

  it("dit que l'exercice est fermé, ou qu'il ne répond plus", async () => {
    const was = port;
    port = undefined;
    expect((await ask("/api/incidents").expect(503)).body.code).toBe("exercise_closed");
    port = 1;
    expect((await ask("/api/incidents").expect(503)).body.code).toBe("exercise_closed");
    port = was;
  });
});
