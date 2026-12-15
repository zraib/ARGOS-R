import "reflect-metadata";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

// ============================================================================
// Le certificat de l'autorité de la station (ADR 0031) se télécharge AVANT
// toute connexion : c'est lui qui permet au poste d'ouvrir la station sans
// avertissement. Rien d'autre que ce certificat public ne doit sortir.
// ============================================================================

const PEM = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n";
const URL = "/api/station/iris-autorite.crt";

describe("Autorité de la station", () => {
  let app: INestApplication;
  let dir: string;
  const before = process.env.STATION_CA_FILE;

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    dir = mkdtempSync(join(tmpdir(), "iris-ca-"));
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    await app.init();
  });
  afterEach(() => {
    if (before === undefined) delete process.env.STATION_CA_FILE;
    else process.env.STATION_CA_FILE = before;
  });
  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("se télécharge sans jeton, avec le type que les téléphones reconnaissent", async () => {
    const file = join(dir, "iris-autorite.crt");
    writeFileSync(file, PEM);
    process.env.STATION_CA_FILE = file;
    const res = await request(app.getHttpServer()).get(URL).expect(200).buffer(true).parse((r, done) => {
      const parts: Buffer[] = [];
      r.on("data", (c: Buffer) => parts.push(c));
      r.on("end", () => done(null, Buffer.concat(parts)));
    });
    expect(res.headers["content-type"]).toBe("application/x-x509-ca-cert");
    expect((res.body as Buffer).toString("utf8")).toBe(PEM);
  });

  it("une station sans autorité propre (HTTP, certificat public) répond 404", async () => {
    delete process.env.STATION_CA_FILE;
    await request(app.getHttpServer()).get(URL).expect(404);
    process.env.STATION_CA_FILE = join(dir, "absent.crt");
    await request(app.getHttpServer()).get(URL).expect(404);
  });

  it("un fichier qui n'est pas un certificat seul n'est jamais servi", async () => {
    const file = join(dir, "melange.pem");
    writeFileSync(file, `-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----\n${PEM}`);
    process.env.STATION_CA_FILE = file;
    await request(app.getHttpServer()).get(URL).expect(404);
  });
});
