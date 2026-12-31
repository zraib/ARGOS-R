import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

// ============================================================================
// Qui tient quoi, vu par l'HTTP : la fiche d'une entité peut nommer son
// titulaire quel que soit le rôle qui la consulte (même exposition que
// l'annuaire).
// ============================================================================

describe("Comms — responsables", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());

  const token = async (username: string, role: string): Promise<string> => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return res.body.access_token as string;
  };
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  type Resp = { kind: string; entityId: string; role: string; matricule: string; nom: string; grade?: string };

  it("nomme le titulaire de chaque entité que le lecteur voit", async () => {
    const wali = await token("w.casa", "wali");
    const res = await base().get("/api/comms/responsables").set(auth(wali)).expect(200);
    // Le wali ne lit pas qui commande une unité militaire (ADR 0041) ; le COIA, si.
    expect((res.body as Resp[]).some((r) => r.entityId === "U2")).toBe(false);
    const list = (await base().get("/api/comms/responsables").set(auth(await token("a.berrami", "coia"))).expect(200)).body as Resp[];
    const u2 = list.find((r) => r.kind === "unit" && r.entityId === "U2");
    expect(u2).toMatchObject({ role: "resp_unit", matricule: "s.bennani", grade: "Commandant du génie" });
    // Un rôle déployable sans déploiement ne tient aucun poste d'incident.
    expect(list.some((r) => r.kind === "incident" && r.matricule === "s.bennani")).toBe(false);
    const h2 = list.find((r) => r.kind === "hospital" && r.entityId === "H2");
    expect(h2).toMatchObject({ role: "resp_hospital", matricule: "s.moutaouakil", nom: "Salma Moutaouakil" });
  });

  it("un compte déployé sur un incident tient son poste sur cet incident", async () => {
    const admin = await token("k.benjelloun", "superadmin");
    await base().post("/api/incidents/INC-2616/deployments").set(auth(admin)).send({ matricule: "s.bennani" }).expect((r) => {
      // Selon l'état du registre in-memory, 200/201 (posé) — jamais un refus.
      if (r.status >= 400) throw new Error(`déploiement refusé : ${r.status} ${JSON.stringify(r.body)}`);
    });
    const res = await base().get("/api/comms/responsables").set(auth(admin)).expect(200);
    const postes = (res.body as Resp[]).filter((r) => r.kind === "incident" && r.matricule === "s.bennani");
    expect(postes.map((p) => p.role).sort()).toEqual(["pct_chef", "pct_operations"]);
    expect(postes.every((p) => p.entityId === "INC-2616")).toBe(true);
  });
});
