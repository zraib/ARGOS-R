import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { CATALOG_SECTION_PERMISSION, CatalogService, type Catalog } from "@/modules/domain/catalog.service";
import { DomainService } from "@/modules/domain/domain.service";
import { ROLES, roleHasPermission, type Permission } from "@/shared/permissions";

// ============================================================================
// Catalogue — une route ouverte, un contenu qui suit les droits du compte.
//
// `GET /catalog` nourrit neuf écrans (moyens, abris, triage, dommages, ICS,
// ORSEC, plans, rapports, analytique). Chaque section n'est servie qu'à qui
// peut lire son module ; le tableau de bord général les lit toutes. Ce test
// tient les deux moitiés de la règle : un rôle reçoit ce à quoi il a droit, et
// rien d'autre.
// ============================================================================

const SECTIONS = Object.keys(CATALOG_SECTION_PERMISSION) as (keyof Catalog)[];

/** Une section rendue « fermée » : la même forme, sans contenu. */
function estVide(section: keyof Catalog, valeur: unknown): boolean {
  if (Array.isArray(valeur)) return valeur.length === 0;
  if (section === "triageFlow") return JSON.stringify(valeur) === JSON.stringify({ site: 0, evac: 0, hospital: 0 });
  if (section === "orsec") return (valeur as Catalog["orsec"]).org.length === 0 && (valeur as Catalog["orsec"]).planLevel === 0;
  if (section === "analytics") {
    const a = valeur as Catalog["analytics"];
    return a.incidentTrend.length === 0 && a.resourceUtil.length === 0 && a.hospitalSat.length === 0 && a.kpis.closedRate === null;
  }
  return false;
}

describe("Catalogue — filtré par les droits du lecteur", () => {
  const service = new CatalogService(new DomainService());
  const plein = service.all();

  it("le tableau de bord général ouvre toutes les sections", () => {
    expect(service.forReader((p) => p === "dashboard:view")).toEqual(plein);
  });

  it("sans aucune permission, toutes les sections sont rendues vides", () => {
    const rien = service.forReader(() => false);
    for (const section of SECTIONS) expect([section, estVide(section, rien[section])]).toEqual([section, true]);
  });

  it.each(SECTIONS)("la section « %s » s'ouvre avec la permission de son module, et elle seule", (section) => {
    const permission: Permission = CATALOG_SECTION_PERMISSION[section];
    const lu = service.forReader((p) => p === permission);
    expect(lu[section]).toEqual(plein[section]);
    for (const autre of SECTIONS) {
      if (CATALOG_SECTION_PERMISSION[autre] === permission) continue;
      expect([autre, estVide(autre, lu[autre])]).toEqual([autre, true]);
    }
  });
});

describe("GET /catalog — chaque rôle reçoit ses sections", () => {
  let app: INestApplication;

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

  it("servi à tout compte connecté, refusé sans jeton", async () => {
    await request(app.getHttpServer()).get("/api/catalog").expect(401);
  });

  it.each([...ROLES])("%s : une section fermée au rôle est vide", async (role) => {
    const http = request(app.getHttpServer());
    const jeton = (await http.post("/api/auth/dev-token").send({ username: `catalogue.${role}`, role }).expect(201)).body.access_token as string;
    const corps = (await http.get("/api/catalog").set({ Authorization: `Bearer ${jeton}` }).expect(200)).body as Catalog;
    const tout = roleHasPermission(role, "dashboard:view");
    for (const section of SECTIONS) {
      if (tout || roleHasPermission(role, CATALOG_SECTION_PERMISSION[section])) continue;
      expect([role, section, estVide(section, corps[section])]).toEqual([role, section, true]);
    }
  });
});
