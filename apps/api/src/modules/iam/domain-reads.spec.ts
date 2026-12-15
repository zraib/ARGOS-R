import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { ROLES, roleHasPermission, type Permission } from "@/shared/permissions";

// ============================================================================
// Lectures du domaine — la permission que chaque route exige.
//
// À l'ouverture d'une session, le poste relit dix-neuf routes d'un coup. Il
// n'envoie que celles que le rôle actif peut lire, d'après une table recopiée
// de ce côté-ci (`DOMAIN_READS`, apps/web/src/lib/store/slices/domain.ts) : les
// deux paquets ne s'importent pas, ce test tient l'accord. Si une route change
// de permission ici sans que la table suive, le poste se priverait d'une
// lecture permise — ou enverrait une requête vouée au refus.
// ============================================================================

/** Route relue par le poste → permission exigée (`null` : tout compte connecté). */
const LECTURES: [string, Permission | null][] = [
  ["/api/incidents", "incidents:view"],
  ["/api/units", "teams:view"],
  ["/api/hospitals", "hospinet:view"],
  ["/api/field-hospitals", "hospinet:view"],
  ["/api/feed", "dashboard:view"],
  ["/api/dispatch/queue", "dispatch:view"],
  ["/api/dispatch/movements", "dispatch:view"],
  ["/api/catalog", null],
  ["/api/comms", "comms:view"],
  ["/api/reference", null],
  ["/api/incident-types", "incidents:view"],
  ["/api/dashboard/stats", "dashboard:view"],
  ["/api/sub-incident-types", "subincidents:view"],
  ["/api/comms/responsables", "comms:view"],
  ["/api/comms/notices", "comms:view"],
  ["/api/posts", "map:view"],
  ["/api/shelters", "shelters:view"],
  ["/api/morgues", "morgue:view"],
  ["/api/analytics", "analytics:view"],
];

describe("Lectures du domaine — une permission par route, celle que le poste recopie", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const jetons = new Map<string, string>();

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    for (const role of ROLES) {
      const res = await base().post("/api/auth/dev-token").send({ username: `lecteur.${role}`, role }).expect(201);
      jetons.set(role, res.body.access_token as string);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  const CAS = LECTURES.map(([route, permission]) => [route, permission ?? "aucune permission (tout compte connecté)", permission] as const);

  it.each(CAS)("GET %s — %s : servie à qui la détient, refusée (403) aux autres", async (route, _libelle, permission) => {
    for (const role of ROLES) {
      const attendu = permission === null || roleHasPermission(role, permission) ? 200 : 403;
      const res = await base().get(route).set({ Authorization: `Bearer ${jetons.get(role)}` });
      expect([role, res.status]).toEqual([role, attendu]);
    }
  });

  it("`/iam/me` donne au poste les permissions qui décident de ces lectures", async () => {
    for (const role of ROLES) {
      const res = await base().get("/api/iam/me").set({ Authorization: `Bearer ${jetons.get(role)}` }).expect(200);
      const permissions = res.body.permissions as string[] | "*";
      for (const [, permission] of LECTURES) {
        if (permission === null) continue;
        const detenue = permissions === "*" || permissions.includes(permission);
        expect([role, permission, detenue]).toEqual([role, permission, roleHasPermission(role, permission)]);
      }
    }
  });
});
