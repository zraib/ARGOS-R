// ============================================================================
// IRIS — un abri rattaché à l'incident dont il accueille les sinistrés
// (ADR 0036), vu par l'HTTP : rattacher, détacher, taire l'incident hors de
// portée, le montrer sur le tableau de bord de l'opération.
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { DomainService } from "@/modules/domain/domain.service";
import { servingForReader } from "@/modules/domain/incident-reach";

type ShelterRow = { id: string; nom: string; incidentId?: string; incidentElsewhere?: boolean; occupants: number };

describe("Abris rattachés à un incident (ADR 0036)", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const token = async (username: string, role: string) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const su = () => token("m.zraib", "superadmin");
  const QUAKE = "INC-2616"; // Séisme d'Al Haouz — Marrakech-Safi
  const CHOLERA = "INC-2620"; // Zagora — Drâa-Tafilalet
  const open = async (body: Record<string, unknown>, status: number) =>
    base().post("/api/shelters").set(await su()).send({ nom: "Gymnase d'essai", ville: "Amizmiz", kind: "dur", building: "autre", capacity: 200, ...body }).expect(status);
  const shelters = async (who: Record<string, string>) => (await base().get("/api/shelters").set(who).expect(200)).body as ShelterRow[];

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

  it("un abri s'ouvre pour une opération : il la nomme, l'ouverture entre dans son fil et sur son tableau de bord", async () => {
    const res = await open({ nom: "Gymnase Amizmiz", incidentId: QUAKE }, 201);
    const sh = res.body as ShelterRow;
    expect(sh.incidentId).toBe(QUAKE);

    const dash = await base().get(`/api/incidents/${QUAKE}/dashboard`).set(await su()).expect(200);
    expect(dash.body.engagement.shelters).toEqual(expect.arrayContaining([expect.objectContaining({ id: sh.id, nom: "Gymnase Amizmiz", capacity: 200, occupants: 0 })]));
    expect((dash.body.timeline as { txt: string }[]).some((e) => e.txt.includes("abri ouvert pour l'opération : Gymnase Amizmiz"))).toBe(true);
  });

  it("un incident inconnu est refusé, et rien n'est créé", async () => {
    const avant = (await shelters(await su())).length;
    await open({ nom: "Abri fantôme", incidentId: "INC-9999" }, 404);
    expect((await shelters(await su())).length).toBe(avant);
  });

  it("le rattachement se change et se retire ; un identifiant inconnu n'écrit rien du reste", async () => {
    const sh = (await open({ nom: "Salle polyvalente Asni" }, 201)).body as ShelterRow;
    expect(sh.incidentId).toBeUndefined();

    const lie = await base().patch(`/api/shelters/${sh.id}`).set(await su()).send({ incidentId: QUAKE }).expect(200);
    expect(lie.body.incidentId).toBe(QUAKE);

    const change = await base().patch(`/api/shelters/${sh.id}`).set(await su()).send({ incidentId: CHOLERA }).expect(200);
    expect(change.body.incidentId).toBe(CHOLERA);
    const fil = (await base().get(`/api/incidents/${QUAKE}/dashboard`).set(await su()).expect(200)).body.timeline as { txt: string }[];
    expect(fil.some((e) => e.txt.includes("abri détaché de l'opération : Salle polyvalente Asni"))).toBe(true);

    await base().patch(`/api/shelters/${sh.id}`).set(await su()).send({ incidentId: "INC-9999", occupants: 40 }).expect(404);
    const relu = (await shelters(await su())).find((x) => x.id === sh.id);
    expect(relu).toMatchObject({ incidentId: CHOLERA, occupants: 0 });

    const detache = await base().patch(`/api/shelters/${sh.id}`).set(await su()).send({ incidentId: "" }).expect(200);
    expect(detache.body.incidentId).toBeUndefined();
  });

  it("un lecteur qui ne voit pas l'opération lit l'abri, pas l'incident (liste et catalogue)", async () => {
    const sh = (await open({ nom: "Internat Ouirgane", incidentId: QUAKE }, 201)).body as ShelterRow;
    // Un commandant tactique sans déploiement ne voit aucune opération.
    const pct_chef = await token("t.sans-operation", "pct_chef");
    const lu = (await shelters(pct_chef)).find((x) => x.id === sh.id);
    expect(lu?.incidentId).toBeUndefined();
    expect(lu?.incidentElsewhere).toBe(true);
    const catalogue = (await base().get("/api/catalog").set(pct_chef).expect(200)).body.shelters as ShelterRow[];
    expect(catalogue.find((x) => x.id === sh.id)).toMatchObject({ incidentElsewhere: true });
    expect(catalogue.find((x) => x.id === sh.id)?.incidentId).toBeUndefined();
    // L'administration, elle, voit tout.
    expect((await shelters(await su())).find((x) => x.id === sh.id)?.incidentId).toBe(QUAKE);
  });

  it("le responsable d'un abri voit l'opération que son abri sert, et ne rattache pas à une opération qu'il ne voit pas", async () => {
    const sh = (await open({ nom: "Foyer d'essai Zagora", ville: "Zagora", incidentId: CHOLERA }, 201)).body as ShelterRow;
    await base()
      .post("/api/iam/users")
      .set(await su())
      .send({ matricule: "r.abri", nom: "Essai", roles: ["resp_shelter"], assignments: { shelter: sh.id } })
      .expect(201);
    const resp = await token("r.abri", "resp_shelter");
    expect((await shelters(resp)).find((x) => x.id === sh.id)?.incidentId).toBe(CHOLERA);
    // Casablanca (INC-2612) n'est ni dans sa région ni servie par son abri : même 404 qu'un inconnu.
    await base().patch(`/api/shelters/${sh.id}`).set(resp).send({ incidentId: "INC-2612" }).expect(404);
    // Détacher reste à sa main.
    const detache = await base().patch(`/api/shelters/${sh.id}`).set(resp).send({ incidentId: "" }).expect(200);
    expect(detache.body.incidentId).toBeUndefined();
  });

  it("l'abri reste quand son incident est supprimé ; il perd seulement son rattachement", async () => {
    const domain = app.get(DomainService);
    const sh = (await open({ nom: "Abri de la vallée", incidentId: "INC-2621" }, 201)).body as ShelterRow;
    await domain.deleteIncident("INC-2621", "m.zraib");
    const relu = domain.listShelters().find((x) => x.id === sh.id);
    expect(relu).toBeDefined();
    expect(relu?.incidentId).toBeUndefined();
  });

  it("la démonstration rattache les abris d'Al Haouz au séisme, sauf le stade de Tahannaout", () => {
    const demo = app.get(DomainService).listShelters().filter((s) => s.seeded);
    if (demo.length === 0) return; // sans jeu de démonstration, rien à lire
    expect(demo.filter((s) => s.incidentId === QUAKE).map((s) => s.id)).toEqual(["AB-01", "AB-02", "AB-03", "AB-05", "AB-06"]);
    expect(demo.find((s) => s.id === "AB-04")?.incidentId).toBeUndefined();
  });

  it("taire l'incident ne touche pas la fiche elle-même", () => {
    const fiche = { id: "AB-99", incidentId: "INC-1" };
    expect(servingForReader(fiche, () => false)).toEqual({ id: "AB-99", incidentElsewhere: true });
    expect(servingForReader(fiche, () => true)).toBe(fiche);
    expect(fiche).toEqual({ id: "AB-99", incidentId: "INC-1" });
  });
});
