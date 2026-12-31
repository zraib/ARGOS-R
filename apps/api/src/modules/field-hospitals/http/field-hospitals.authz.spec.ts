// ============================================================================
// IRIS — hôpitaux de campagne via HTTP : qui lit, qui déploie, pour quel
// établissement, et ce que devient la fiche
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { UsersService } from "@/modules/iam/users.service";

interface Field {
  id: string;
  hid: string;
  nom: string;
  kind: string;
  cap: number;
  occ: number;
  statut: string;
  reportedByName?: string;
  history?: { kind: string; by: string }[];
  seeded?: boolean;
}
interface Board {
  hospitalId: string;
  hospitalName: string;
  defaultKind: string;
  defaultLl: [number, number];
  fieldHospitals: Field[];
  canDeploy: boolean;
  canEdit: boolean;
  canRemove: boolean;
}

describe("Hôpitaux de campagne — droits, établissement et fiches via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const auth = async (role: string, username = `t-${role}`) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const directeur = () => auth("resp_hospital", "resp.hopital.h4");
  const board = async (who: Record<string, string>, hid: string, status = 200) =>
    (await base().get(`/api/hospitals/${hid}/field-hospitals`).set(who).expect(status)).body as Board;
  const network = async (who: Record<string, string>, status = 200) => (await base().get("/api/field-hospitals").set(who).expect(status)).body as Field[];

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    // Le directeur de l'Hôpital Militaire Avicenne (H4).
    app.get(UsersService).create("superadmin", "test", { matricule: "resp.hopital.h4", nom: "Sabri", roles: ["resp_hospital"], assignments: { hospital: "H4" } });
  });

  afterAll(async () => {
    await app.close();
  });

  it("sans session : 401 ; sans Hospinet : 403", async () => {
    await base().get("/api/field-hospitals").expect(401);
    await base().post("/api/hospitals/H4/field-hospitals").send({}).expect(401);
    for (const role of ["resp_unit", "resp_equipment", "resp_shelter"]) {
      await network(await auth(role), 403);
      await board(await auth(role), "H4", 403);
    }
  });

  it("le réseau : les hôpitaux ouverts de la démonstration, sans historique ni marqueur", async () => {
    for (const role of ["pct_chef", "pct_operations", "pct_securite", "strategic", "place_arme"]) {
      const list = await network(await auth(role));
      expect(list.map((f) => f.nom)).toEqual(["HCC Asni", "HCC Ouirgane", "HMC Amizmiz", "HMC Talat N'Yaaqoub", "HMC Taroudant"]);
      expect(list.some((f) => "history" in f || "seeded" in f)).toBe(false);
    }
    // Les civils n'y lisent que les leurs (ADR 0041).
    for (const role of ["pco_operations", "wali"]) expect((await network(await auth(role))).map((f) => f.nom)).toEqual(["HCC Asni", "HCC Ouirgane"]);
  });

  it("la fiche d'un établissement dit qui peut quoi : les cellules logistiques de leur côté, le directeur chez lui, l'administration retire", async () => {
    await board(await auth("pco_operations"), "H4", 404);
    expect(await board(await auth("strategic"), "H4")).toMatchObject({ hospitalName: "Hôpital Militaire Avicenne", defaultKind: "mil_field", canDeploy: false, canEdit: false, canRemove: false });
    // Le PC tactique tient les fiches ; déployer revient au PC FAR (réponse 52). Un hôpital civil relève du PC opérationnel.
    expect(await board(await auth("pct_logistique"), "H4")).toMatchObject({ canDeploy: false, canEdit: true, canRemove: false });
    expect(await board(await auth("far_logistique"), "H4")).toMatchObject({ canDeploy: true, canEdit: true, canRemove: false });
    expect(await board(await auth("coia"), "H4")).toMatchObject({ canDeploy: true, canEdit: false });
    expect(await board(await auth("far_logistique"), "HC072")).toMatchObject({ canDeploy: false, canEdit: false });
    expect(await board(await auth("pco_logistique"), "HC072")).toMatchObject({ canDeploy: true, canEdit: true, canRemove: false });
    expect(await board(await directeur(), "H4")).toMatchObject({ canDeploy: true, canEdit: true, canRemove: false });
    // Le directeur lit la fiche d'un autre établissement, sans pouvoir y agir.
    expect(await board(await directeur(), "HC072")).toMatchObject({ defaultKind: "civ_field", canDeploy: false, canEdit: false });
    expect(await board(await auth("admin"), "H4")).toMatchObject({ canDeploy: true, canEdit: true, canRemove: true });
    expect((await board(await auth("admin"), "H4")).fieldHospitals.map((f) => f.nom)).toEqual(["HMC Amizmiz", "HMC Talat N'Yaaqoub"]);
    await board(await auth("admin"), "H99", 404);
  });

  it("le directeur déploie et gère chez lui seulement ; la saisie est vérifiée", async () => {
    const d = await directeur();
    await base().post("/api/hospitals/HC072/field-hospitals").set(d).send({ nom: "Ailleurs", cap: 10, ll: [-8, 31] }).expect(403);
    // Un Responsable Hôpital sans établissement affecté n'agit nulle part.
    await base().post("/api/hospitals/H4/field-hospitals").set(await auth("resp_hospital")).send({ nom: "Ailleurs", cap: 10, ll: [-8, 31] }).expect(403);
    await base().post("/api/hospitals/H4/field-hospitals").set(d).send({ nom: "X", cap: 10 }).expect(400);
    await base().post("/api/hospitals/H4/field-hospitals").set(d).send({ nom: "X", cap: 10, ll: [-8, 31], occ: 11 }).expect(400);
    await base().post("/api/hospitals/H4/field-hospitals").set(d).send({ nom: "X", cap: 10, ll: [-8, 31], by: "quelqu'un" }).expect(400);
    await base().post("/api/hospitals/H4/field-hospitals").set(d).send({ nom: "hmc amizmiz", cap: 10, ll: [-8, 31] }).expect(409);

    const created = (await base().post("/api/hospitals/H4/field-hospitals").set(d).send({ nom: "HMC Imlil", cap: 30, ll: [-7.92, 31.14], statut: "partial" }).expect(201)).body as Board;
    const imlil = created.fieldHospitals.find((f) => f.nom === "HMC Imlil")!;
    expect(imlil).toMatchObject({ kind: "mil_field", statut: "partial", occ: 0, reportedByName: "Sabri" });
    expect(imlil.history).toEqual([expect.objectContaining({ kind: "deployed", by: "resp.hopital.h4" })]);
    expect((await network(await auth("pct_operations"))).some((f) => f.nom === "HMC Imlil")).toBe(true);
    expect((await network(await auth("pco_operations"))).some((f) => f.nom === "HMC Imlil")).toBe(false);

    // Occupation déclarée, puis repli refusé tant qu'il reste des patients.
    await base().patch(`/api/hospitals/H4/field-hospitals/${imlil.id}`).set(d).send({ occ: 12 }).expect(200);
    await base().patch(`/api/hospitals/H4/field-hospitals/${imlil.id}`).set(d).send({ occ: 31 }).expect(400);
    await base().patch(`/api/hospitals/H4/field-hospitals/${imlil.id}`).set(d).send({ statut: "closed" }).expect(409);
    await base().patch(`/api/hospitals/H4/field-hospitals/${imlil.id}`).set(d).send({}).expect(400);
    // Par le chemin d'un autre établissement, la fiche n'existe pas.
    await base().patch(`/api/hospitals/HC072/field-hospitals/${imlil.id}`).set(await auth("admin")).send({ occ: 1 }).expect(404);
    const closed = (await base().patch(`/api/hospitals/H4/field-hospitals/${imlil.id}`).set(d).send({ occ: 0, statut: "closed" }).expect(200)).body as Board;
    expect(closed.fieldHospitals.find((f) => f.id === imlil.id)).toMatchObject({ statut: "closed" });
    expect((await network(await auth("pco_operations"))).some((f) => f.nom === "HMC Imlil")).toBe(false);
    await base().patch(`/api/hospitals/H4/field-hospitals/${imlil.id}`).set(d).send({ occ: 2 }).expect(409);

    // Retirer est réservé à hospinet:archive.
    await base().delete(`/api/hospitals/H4/field-hospitals/${imlil.id}`).set(d).expect(403);
    await base().delete(`/api/hospitals/H4/field-hospitals/${imlil.id}`).set(await auth("pct_logistique")).expect(403);
    const after = (await base().delete(`/api/hospitals/H4/field-hospitals/${imlil.id}`).set(await auth("admin")).expect(200)).body as Board;
    expect(after.fieldHospitals.some((f) => f.id === imlil.id)).toBe(false);
  });

  it("lecteurs seuls : ni déploiement ni modification", async () => {
    for (const role of ["pco_operations", "pct_chef", "pct_operations", "strategic"]) {
      const who = await auth(role);
      await base().post("/api/hospitals/H4/field-hospitals").set(who).send({ nom: "Y", cap: 10, ll: [-8, 31] }).expect(403);
      await base().patch("/api/hospitals/H4/field-hospitals/FH-1").set(who).send({ occ: 1 }).expect(403);
    }
  });

  it("autonome : déployé sans établissement par la cellule logistique, lu par le réseau, jamais par un Responsable Hôpital", async () => {
    const vert = await auth("far_logistique", "cv.autonome");
    const vide = (await base().get("/api/field-hospitals/standalone").set(vert).expect(200)).body as Board;
    expect(vide).toMatchObject({ hospitalId: "", hospitalName: "", defaultKind: "mil_field", canDeploy: true, canEdit: true });
    const deployed = (await base()
      .post("/api/field-hospitals")
      .set(vert)
      .send({ nom: "HMC Ighil", cap: 40, ll: [-8.1, 31.05], kind: "mil_field" })
      .expect(201)).body as Board;
    const ighil = deployed.fieldHospitals.find((f) => f.nom === "HMC Ighil")!;
    expect(ighil).toMatchObject({ hid: "", kind: "mil_field", cap: 40, occ: 0, statut: "op" });
    expect(ighil.history?.[0]).toMatchObject({ kind: "deployed", by: "cv.autonome" });
    // Il est dans le réseau ouvert, comme les autres, sans établissement.
    expect((await network(await auth("pct_operations"))).find((f) => f.id === ighil.id)).toMatchObject({ hid: "" });
    // Le PC opérationnel déploie les siens, civils quoi qu'il demande ; un militaire n'y touche pas.
    const civil = await auth("pco_logistique", "k.filali");
    await base().post("/api/field-hospitals").set(civil).send({ nom: "HCC Refusé", cap: 10, ll: [-8, 31], kind: "mil_field" }).expect(403);
    const publics = (await base().post("/api/field-hospitals").set(civil).send({ nom: "HCC Tafza", cap: 20, ll: [-8.1, 31.2] }).expect(201)).body as Board;
    const tafza = publics.fieldHospitals.find((f) => f.nom === "HCC Tafza")!;
    expect(tafza).toMatchObject({ kind: "civ_field" });
    await base().patch(`/api/field-hospitals/${tafza.id}`).set(vert).send({ occ: 1 }).expect(403);
    await base().patch(`/api/field-hospitals/${ighil.id}`).set(civil).send({ occ: 1 }).expect(404);
    await base().patch(`/api/field-hospitals/${tafza.id}`).set(civil).send({ statut: "closed" }).expect(200);
    // Le Responsable Hôpital le lit mais n'y écrit pas : il n'est pas le sien.
    const dir = await directeur();
    expect((await base().get("/api/field-hospitals/standalone").set(dir).expect(200)).body).toMatchObject({ canDeploy: false, canEdit: false, canRemove: false });
    await base().post("/api/field-hospitals").set(dir).send({ nom: "HCC Autre", cap: 10, ll: [-8, 31] }).expect(403);
    await base().patch(`/api/field-hospitals/${ighil.id}`).set(dir).send({ occ: 3 }).expect(403);
    // La Cellule opérations lit, n'écrit pas.
    await base().post("/api/field-hospitals").set(await auth("pco_operations")).send({ nom: "HCC Autre", cap: 10, ll: [-8, 31] }).expect(403);
    // Déclarer l'occupation, puis un nom déjà porté : 409 ; un rattaché par ce chemin : 404.
    const reported = (await base().patch(`/api/field-hospitals/${ighil.id}`).set(vert).send({ occ: 12 }).expect(200)).body as Board;
    expect(reported.fieldHospitals.find((f) => f.id === ighil.id)).toMatchObject({ occ: 12 });
    await base().post("/api/field-hospitals").set(vert).send({ nom: "hmc ighil", cap: 10, ll: [-8, 31] }).expect(409);
    const rattache = (await network(vert)).find((f) => f.hid === "H4")!;
    await base().patch(`/api/field-hospitals/${rattache.id}`).set(vert).send({ statut: "partial" }).expect(404);
    // Retirer : l'Administration (`hospinet:archive`), pas l'équipe logistique.
    await base().delete(`/api/field-hospitals/${ighil.id}`).set(vert).expect(403);
    const left = (await base().delete(`/api/field-hospitals/${ighil.id}`).set(await auth("admin")).expect(200)).body as Board;
    expect(left.fieldHospitals.some((f) => f.id === ighil.id)).toBe(false);
  });

  it("ADR 0040 : le Responsable d'un hôpital de campagne tient LE SIEN, rattaché ou autonome, et aucun autre", async () => {
    const reseau = await network(await auth("admin"));
    const [sien, autre] = reseau.filter((f) => f.hid);
    app.get(UsersService).create("superadmin", "test", { matricule: "resp.campagne", nom: "Zerouali", roles: ["resp_field_hospital"], assignments: { field_hospital: sien.id } });
    const lui = await auth("resp_field_hospital", "resp.campagne");
    const fiche = (await base().get(`/api/field-hospitals/${sien.id}/record`).set(lui).expect(200)).body as { field: Field; hospitalName: string; canEdit: boolean };
    expect(fiche).toMatchObject({ canEdit: true, field: { id: sien.id, hid: sien.hid } });
    expect(fiche.hospitalName).not.toBe("");
    const apres = (await base().patch(`/api/field-hospitals/${sien.id}/record`).set(lui).send({ occ: 1 }).expect(200)).body as { field: Field };
    expect(apres.field).toMatchObject({ occ: 1 });
    await base().patch(`/api/field-hospitals/${sien.id}/record`).set(lui).send({ occ: 99_999 }).expect(400);
    // Il désigne son directeur, comme tout responsable le sien (ADR 0035) ; son réseau et le retrait de la fiche se décident au-dessus de lui.
    await base().patch(`/api/field-hospitals/${sien.id}/record`).set(lui).send({ kind: sien.kind === "civ_field" ? "mil_field" : "civ_field" }).expect(403);
    await base().patch(`/api/field-hospitals/${sien.id}/record`).set(lui).send({ lead: "resp.campagne" }).expect(200);
    expect(fiche).toMatchObject({ canRemove: false });

    // Un autre : il le lit, comme tout le réseau, il n'y écrit pas.
    expect((await base().get(`/api/field-hospitals/${autre.id}/record`).set(lui).expect(200)).body).toMatchObject({ canEdit: false });
    await base().patch(`/api/field-hospitals/${autre.id}/record`).set(lui).send({ occ: 1 }).expect(403);
    // Ni l'établissement de rattachement, ni sa liste, ni un déploiement.
    await base().patch(`/api/hospitals/${sien.hid}/field-hospitals/${sien.id}`).set(lui).send({ occ: 2 }).expect(403);
    await base().patch(`/api/hospitals/${sien.hid}`).set(lui).send({ occ: 2 }).expect(403);
    await base().post("/api/field-hospitals").set(lui).send({ nom: "HMC Second", cap: 10, ll: [-8, 31] }).expect(403);
    expect(await board(lui, sien.hid)).toMatchObject({ canDeploy: false, canEdit: false });

    // Chaque cellule logistique tient ceux de son côté ; un Responsable Hôpital, par sa route seulement.
    const cellule = autre.kind === "civ_field" ? await auth("pco_logistique", "k.filali") : await auth("far_logistique", "far.log");
    await base().patch(`/api/field-hospitals/${autre.id}/record`).set(cellule).send({ occ: 2 }).expect(200);
    const dir = await directeur();
    await base().patch(`/api/field-hospitals/${sien.id}/record`).set(dir).send({ occ: 2 }).expect(403);
    const droits = async (qui: Record<string, string>, fid: string) => (await base().get(`/api/field-hospitals/${fid}/record`).set(qui).expect(200)).body as { canEdit: boolean; canRemove: boolean };
    for (const f of reseau.filter((x) => x.hid)) expect((await droits(dir, f.id)).canEdit).toBe(f.hid === "H4");
    expect(await droits(await auth("admin"), sien.id)).toMatchObject({ canEdit: true, canRemove: true });
    await base().get("/api/field-hospitals/FH-999/record").set(lui).expect(404);
  });

  it("ADR 0048 : un hôpital de campagne qui a son responsable n'est tenu que par lui ; les autres le replient ou lui désignent un directeur", async () => {
    const users = app.get(UsersService);
    const militaires = (await network(await auth("admin"))).filter((f) => f.kind === "mil_field" && f.hid);
    const [tenu, libre] = [true, false].map((held) => militaires.find((f) => users.holdersOf("field_hospital", f.id).length > 0 === held)!);
    const logistique = await auth("far_logistique", "far.log");
    const lit = async (qui: Record<string, string>, fid: string) => (await base().get(`/api/field-hospitals/${fid}/record`).set(qui).expect(200)).body as { canEdit: boolean; field: Field & { canKeep: boolean; lead?: { matricule: string } } };
    expect(await lit(logistique, tenu.id)).toMatchObject({ canEdit: true, field: { canKeep: false } });
    expect(await lit(logistique, libre.id)).toMatchObject({ canEdit: true, field: { canKeep: true } });
    for (const contenu of [{ occ: 3 }, { cap: 80 }, { note: "Vu à la radio" }, { specialties: [] }, { statut: "partial", occ: 3 }]) {
      await base().patch(`/api/field-hospitals/${tenu.id}/record`).set(logistique).send(contenu).expect(403);
      await base().patch(`/api/hospitals/${tenu.hid}/field-hospitals/${tenu.id}`).set(logistique).send(contenu).expect(403);
    }
    await base().patch(`/api/field-hospitals/${tenu.id}/record`).set(logistique).send({ statut: "partial" }).expect(200);
    await base().patch(`/api/field-hospitals/${tenu.id}/record`).set(logistique).send({ lead: "" }).expect(200);
    await base().patch(`/api/field-hospitals/${libre.id}/record`).set(logistique).send({ occ: 3 }).expect(200);
    // Son personnel aussi se tient chez lui.
    const effectif = (await base().get(`/api/field-hospitals/${tenu.id}/members`).set(logistique).expect(200)).body as { canAdd: boolean; canEdit: boolean };
    expect(effectif).toMatchObject({ canAdd: false, canEdit: false });
    // L'Administration garde la main sur toutes les fiches.
    expect(await lit(await auth("admin"), tenu.id)).toMatchObject({ canEdit: true, field: { canKeep: true } });
  });

  it("ADR 0072 : le COIA suit ce qu'il a déployé, sans écrire ses lits ; le réseau se change à l'Administration", async () => {
    const coia = await auth("coia");
    const admin = await auth("admin");
    type Fiche = { canEdit: boolean; canRemove: boolean; field: Field & { canKeep: boolean; incidentId?: string; lead?: { matricule: string } } };
    const suit = (qui: Record<string, string>, fid: string, body: object, status = 200) => base().patch(`/api/field-hospitals/${fid}/deployment`).set(qui).send(body).expect(status);
    const pose = (await base().post("/api/field-hospitals").set(coia).send({ nom: "HMC Tahannaout", cap: 40, ll: [-8.0, 31.35], incidentId: "INC-2616" }).expect(201)).body as Board;
    const { id } = pose.fieldHospitals.find((f) => f.nom === "HMC Tahannaout")!;
    const lu = async () => (await base().get(`/api/field-hospitals/${id}/record`).set(coia).expect(200)).body as Fiche;

    // Personne ne le tient encore : le COIA le suit, il n'en déclare pas les lits pour autant.
    expect(await lu()).toMatchObject({ canEdit: true, canRemove: false, field: { canKeep: false, incidentId: "INC-2616" } });
    await suit(coia, id, { incidentId: "" });
    expect((await lu()).field).not.toHaveProperty("incidentId");
    await suit(coia, id, { incidentId: "INC-2616", lead: "s.moutaouakil" });
    expect((await lu()).field).toMatchObject({ incidentId: "INC-2616", lead: { matricule: "s.moutaouakil" } });
    await suit(coia, id, { statut: "closed" });
    expect((await lu()).field).toMatchObject({ statut: "closed" });
    await suit(coia, id, { statut: "op" });
    await suit(coia, id, { occ: 3 }, 400);
    await suit(coia, id, { kind: "civ_field" }, 400);
    await base().patch(`/api/field-hospitals/${id}/record`).set(coia).send({ occ: 3 }).expect(403);
    await suit(coia, "FH-999", { statut: "partial" }, 404);

    // Un hôpital de campagne civil ne regarde pas le COIA ; un militaire ne regarde pas le PC opérationnel.
    const civil = (await network(admin)).find((f) => f.kind === "civ_field")!;
    await suit(coia, civil.id, { statut: "partial" }, 403);
    const pco = await auth("pco_logistique", "k.filali");
    await suit(pco, civil.id, { statut: "partial" });
    await suit(pco, id, { statut: "partial" }, 404);
    // Ni la logistique du PC tactique, qui ne déploie pas, ni un responsable, qui a sa fiche.
    await suit(await auth("pct_logistique"), id, { statut: "partial" }, 403);
    await suit(await directeur(), id, { statut: "partial" }, 403);

    // Passer du réseau militaire au réseau civil change qui le voit et qui le tient.
    const logistique = await auth("far_logistique", "far.log");
    await base().patch(`/api/field-hospitals/${id}/record`).set(logistique).send({ kind: "civ_field" }).expect(403);
    await base().patch(`/api/field-hospitals/${id}/record`).set(logistique).send({ kind: "mil_field", occ: 2 }).expect(200);
    await base().patch(`/api/field-hospitals/${id}/record`).set(admin).send({ kind: "civ_field" }).expect(200);
    await base().delete(`/api/field-hospitals/${id}`).set(admin).expect(200);
  });

  it("ADR 0049 : l'opération servie se choisit parmi celles que le compte voit, et se tait aux autres", async () => {
    const admin = await auth("admin");
    const logistique = await auth("far_logistique", "far.log");
    const lit = async (qui: Record<string, string>, fid: string) => (await base().get(`/api/field-hospitals/${fid}/record`).set(qui).expect(200)).body as { field: Field & { incidentId?: string; incidentElsewhere?: boolean } };
    const [fh] = (await network(admin)).filter((f) => f.kind === "mil_field");
    const change = (qui: Record<string, string>, body: object, status = 200) => base().patch(`/api/field-hospitals/${fh.id}/record`).set(qui).send(body).expect(status);

    await change(admin, { incidentId: "INC-9999" }, 404);
    await change(admin, { incidentId: "" });
    expect((await lit(admin, fh.id)).field).not.toHaveProperty("incidentId");
    await change(admin, { incidentId: "INC-2616" });
    expect((await lit(admin, fh.id)).field).toMatchObject({ incidentId: "INC-2616" });
    expect((await base().get("/api/incidents/INC-2616/care-chain").set(admin).expect(200)).body.sites).toEqual(expect.arrayContaining([expect.objectContaining({ id: fh.id, named: true })]));

    // Un PC FAR qui ne conduit pas cette opération sait que l'hôpital est pris, pas pour quoi ; il ne l'y rattache pas non plus.
    for (const vu of [(await lit(logistique, fh.id)).field, (await network(logistique)).find((f) => f.id === fh.id)]) {
      expect(vu).toMatchObject({ incidentElsewhere: true });
      expect(vu).not.toHaveProperty("incidentId");
    }
    await change(logistique, { incidentId: "INC-2616" }, 404);
  });
});
