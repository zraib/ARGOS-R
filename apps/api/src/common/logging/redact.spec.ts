// ============================================================================
// IRIS — le journal des requêtes ne contient aucun jeton
//
// Une vraie requête passe par pino-http, configuré comme l'API : on lit ce
// qu'il écrit, et ni le jeton de l'en-tête `Authorization`, ni le cookie, ni
// un jeton passé dans l'adresse n'y figurent.
// ============================================================================

import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Writable } from "node:stream";
import pino from "pino";
import pinoHttp from "pino-http";
import { httpLogRedaction, LOG_CENSOR, maskUrl } from "@/common/logging/redact";

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJvcGNvbSJ9.c2lnbmF0dXJlLXNlY3JldGU";

describe("journal des requêtes — secrets masqués", () => {
  let server: Server;
  let lines: string[];

  beforeAll(async () => {
    lines = [];
    const sink = new Writable({
      write(chunk: Buffer, _enc, done) {
        lines.push(chunk.toString());
        done();
      },
    });
    const log = pinoHttp({ logger: pino(sink), autoLogging: true, ...httpLogRedaction() });
    server = createServer((req, res) => {
      log(req, res);
      res.setHeader("Set-Cookie", "session=secret-cookie");
      res.end("ok");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it("masque l'en-tête Authorization, le cookie et les jetons de l'adresse", async () => {
    const { port } = server.address() as AddressInfo;
    await new Promise<void>((resolve, reject) => {
      const req = request(
        { host: "127.0.0.1", port, path: `/api/comms/stream?tab=abc&token=${JWT}`, headers: { Authorization: `Bearer ${JWT}`, Cookie: "argos=secret-cookie" } },
        (res) => {
          res.resume();
          res.on("end", () => resolve());
        },
      );
      req.on("error", reject);
      req.end();
    });
    const written = lines.join("");
    expect(written).toContain("request completed");
    expect(written).not.toContain(JWT);
    expect(written).not.toContain("secret-cookie");
    expect(written).toContain(LOG_CENSOR);
    // Le reste de la requête reste lisible.
    expect(written).toContain("tab=abc");
  });

  it("masque les paramètres secrets d'une adresse, et eux seuls", () => {
    expect(maskUrl("/x?tab=1&access_token=abc&k=2")).toBe(`/x?tab=1&access_token=${LOG_CENSOR}&k=2`);
    expect(maskUrl("/x?Token=abc#frag")).toBe(`/x?Token=${LOG_CENSOR}#frag`);
    expect(maskUrl("/api/incidents?page=2")).toBe("/api/incidents?page=2");
  });
});
