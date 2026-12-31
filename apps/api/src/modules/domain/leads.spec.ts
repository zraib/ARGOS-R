// ============================================================================
// IRIS — le responsable de chaque capacité, les besoins d'un abri en liste,
// les spécialités d'un hôpital de campagne (ADR 0035), vus par l'HTTP
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { UsersService } from "@/modules/iam/users.service";
import { DomainService } from "@/modules/domain/domain.service";
import { leadLabel } from "@/shared/leads";
import { splitShelterNeeds } from "@/shared/shelter-needs";

type Lead = { matricule: string; nom: string; grade?: string; at: string };
type Resp = { kind: string; entityId: string; role: string; matricule: string; nom: string };

describe("Responsables désignés, besoins et spécialités (ADR 0035)", () => {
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
  const admin = () => auth("superadmin", "k.benjelloun");
  const responsables = async () => (await base().get("/api/comms/responsables").set(await admin()).expect(200)).body as Resp[];

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    const users = app.get(UsersService);
    // Un futur commandant, sans rôle de responsable : la désignation ne lui en donne aucun.
    users.create("superadmin", "test", { matricule: "c.lead", nom: "Lahlou", prenom: "Omar", grade: "Colonel", roles: ["pct_chef"] });
    users.create("superadmin", "test", { matricule: "c.suspendu", nom: "Absent", roles: ["pct_chef"] });
    const suspendu = users.list().find((u) => u.matricule === "c.suspendu");
    if (suspendu) users.setActive("superadmin", suspendu.id, false);
  });

  afterAll(async () => {
    await app.close();
  });

  it("le nom lu sur la fiche ne répète pas le grade quand le nom le porte déjà", () => {
    expect(leadLabel({ nom: "Omar Lahlou", grade: "Colonel" })).toBe("Colonel Omar Lahlou");
    expect(leadLabel({ nom: "Cdt. S. Bennani", grade: "Commandant" })).toBe("Cdt. S. Bennani");
    expect(leadLabel({ nom: "S. Bennani" })).toBe("S. Bennani");
  });

  it("les comptes proposés : tous les comptes actifs, ceux qui n'ont pas encore ouvert leur session compris, jamais un suspendu", async () => {
    const list = (await base().get("/api/leads/candidates").set(await auth("pct_logistique")).expect(200)).body as { matricule: string; roles: string[] }[];
    const ids = list.map((c) => c.matricule);
    expect(ids).toContain("c.lead");
    expect(ids).toContain("n.fassi"); // jamais connecté
    expect(ids).not.toContain("c.suspendu");
    expect(ids).not.toContain("m.zraib"); // le superadmin reste invisible aux autres rôles
    await base().get("/api/leads/candidates").expect(401);
  });

  it("une unité créée avec son commandant : la fiche le garde et `cmdt` en reprend le nom ; le compte ne gagne aucun rôle", async () => {
    const res = await base()
      .post("/api/units")
      .set(await admin())
      .send({ nom: "Unité test commandant", ville: "Rabat", eff: 80, dispo: "ready", readiness: 90, corps: "pc", x: 196, y: 148, ll: [-6.84, 34.02], lead: "C.LEAD" })
      .expect(201);
    expect(res.body.lead).toMatchObject({ matricule: "c.lead", nom: "Omar Lahlou", grade: "Colonel" });
    expect(res.body.cmdt).toBe("Colonel Omar Lahlou");
    const compte = app.get(UsersService).list().find((u) => u.matricule === "c.lead");
    expect(compte?.roles).toEqual(["pct_chef"]);
    expect(compte?.assignments?.unit).toBeUndefined();

    // « Qui tient quoi » le nomme, sous son rôle (il ne tient pas celui de responsable d'unité).
    const row = (await responsables()).find((r) => r.kind === "unit" && r.entityId === res.body.id);
    expect(row).toMatchObject({ matricule: "c.lead", role: "pct_chef" });
  });

  it("sans commandant : un tiret ; un matricule inconnu ou suspendu est refusé, et rien n'est créé", async () => {
    const sans = await base()
      .post("/api/units")
      .set(await admin())
      .send({ nom: "Unité test sans commandant", ville: "Fès", eff: 50, dispo: "standby", readiness: 70, corps: "far", x: 268, y: 140, ll: [-5.0, 34.03] })
      .expect(201);
    expect(sans.body.cmdt).toBe("—");
    expect(sans.body.lead).toBeUndefined();
    const avant = app.get(DomainService).listUnits().length;
    for (const lead of ["inconnu", "c.suspendu"]) {
      await base()
        .post("/api/units")
        .set(await admin())
        .send({ nom: `Unité refusée ${lead}`, ville: "Fès", eff: 50, dispo: "standby", readiness: 70, x: 268, y: 140, ll: [-5.0, 34.03], lead })
        .expect(400);
    }
    expect(app.get(DomainService).listUnits().length).toBe(avant);
  });

  it("le responsable se désigne plus tard, se remplace et se retire par la mise à jour de la fiche — et le désigné passe avant le compte rattaché", async () => {
    // U2 : s.bennani lui est rattaché (responsable d'unité).
    const avant = (await responsables()).find((r) => r.kind === "unit" && r.entityId === "U2");
    expect(avant?.matricule).toBe("s.bennani");
    const pose = await base().patch("/api/units/U2").set(await admin()).send({ lead: "c.lead" }).expect(200);
    expect((pose.body.lead as Lead).matricule).toBe("c.lead");
    expect(pose.body.cmdt).toBe("Colonel Omar Lahlou");
    const apres = (await responsables()).find((r) => r.kind === "unit" && r.entityId === "U2");
    expect(apres?.matricule).toBe("c.lead");

    const retire = await base().patch("/api/units/U2").set(await admin()).send({ lead: "" }).expect(200);
    expect(retire.body.lead).toBeUndefined();
    expect(retire.body.cmdt).toBe("—");
    const ensuite = (await responsables()).find((r) => r.kind === "unit" && r.entityId === "U2");
    expect(ensuite?.matricule).toBe("s.bennani");
  });

  it("un responsable d'unité ne désigne que pour la sienne", async () => {
    const fassi = await auth("resp_unit", "n.fassi"); // rattaché à U3
    await base().patch("/api/units/U2").set(fassi).send({ lead: "c.lead" }).expect(403);
    const own = await base().patch("/api/units/U3").set(fassi).send({ lead: "n.fassi" }).expect(200);
    expect((own.body.lead as Lead).matricule).toBe("n.fassi");
  });

  it("hôpital, abri, site mortuaire et morgue mobile : le directeur ou le responsable à la création", async () => {
    const who = await admin();
    const h = await base()
      .post("/api/hospitals")
      .set(who)
      .send({ nom: "Hôpital test directeur", ville: "Rabat", kind: "mil", lits: 10, rea: 2, staff: 10, amb: 1, heli: 0, x: 196, y: 148, ll: [-6.84, 34.02], lead: "s.moutaouakil" })
      .expect(201);
    expect((h.body.lead as Lead).matricule).toBe("s.moutaouakil");

    const ab = await base()
      .post("/api/shelters")
      .set(who)
      .send({ nom: "Abri test responsable", ville: "Asni", kind: "dur", building: "ecole", capacity: 120, needItems: ["couvertures", "eau", "eau"].slice(0, 2), needs: "Lait sans lactose", lead: "c.lead" })
      .expect(201);
    expect(ab.body.needItems).toEqual(["eau", "couvertures"]); // dans l'ordre de la liste
    expect(ab.body.needs).toBe("Lait sans lactose");
    expect((ab.body.lead as Lead).matricule).toBe("c.lead");

    const mm = await base()
      .post("/api/morgues/mobile")
      .set(who)
      .send({ nom: "Morgue mobile test", capacity: 12, site: "Près d'Amizmiz", ll: [-8.23, 31.24], incidentId: "INC-2616", lead: "c.lead" })
      .expect(201);
    expect((mm.body.lead as Lead).matricule).toBe("c.lead");
    const rows = (await responsables()).filter((r) => r.matricule === "c.lead").map((r) => `${r.kind}:${r.entityId}`);
    expect(rows).toEqual(expect.arrayContaining([`shelter:${ab.body.id}`, `morgue:${mm.body.id}`]));
  });

  it("les besoins d'un abri : une valeur hors de la liste est refusée ; la liste se change par la mise à jour", async () => {
    const who = await admin();
    await base().post("/api/shelters").set(who).send({ nom: "Abri refusé", ville: "Asni", kind: "dur", capacity: 50, needItems: ["piscine"] }).expect(400);
    const up = await base().patch("/api/shelters/AB-03").set(who).send({ needItems: ["psy", "vivres"] }).expect(200);
    expect(up.body.needItems).toEqual(["vivres", "psy"]);
  });

  it("un texte libre de besoins se lit en liste, le reste demeure en remarque", () => {
    expect(splitShelterNeeds("Couvertures, eau")).toEqual({ needItems: ["eau", "couvertures"], needs: "—" });
    expect(splitShelterNeeds("Vivres, tentes, médical")).toEqual({ needItems: ["vivres", "tentes", "medical"], needs: "—" });
    expect(splitShelterNeeds("Lait et couches; groupe électrogène / interprète")).toEqual({ needItems: ["eclairage", "enfance"], needs: "interprète" });
    expect(splitShelterNeeds("Réseau téléphonique")).toEqual({ needItems: [], needs: "Réseau téléphonique" });
    expect(splitShelterNeeds("—")).toEqual({ needItems: [], needs: "—" });
  });

  it("les abris de démonstration portent leurs besoins en liste", async () => {
    const list = (await base().get("/api/shelters").set(await admin()).expect(200)).body as { id: string; needItems: string[]; needs: string }[];
    expect(list.find((s) => s.id === "AB-02")).toMatchObject({ needItems: ["vivres", "tentes", "medical"], needs: "—" });
  });

  it("un hôpital de campagne : ses spécialités et son directeur, au déploiement puis par la mise à jour ; refusés hors du référentiel", async () => {
    const who = await auth("pct_logistique");
    const board = await base()
      .post("/api/field-hospitals")
      .set(who)
      .send({ nom: "HC test spécialités", cap: 40, ll: [-8.1, 31.1], specialties: ["rea", "urgences"], lead: "c.lead" })
      .expect(201);
    const fh = (board.body.fieldHospitals as { id: string; nom: string; specialties: string[]; lead?: Lead }[]).find((f) => f.nom === "HC test spécialités");
    expect(fh?.specialties).toEqual(["urgences", "rea"]);
    expect(fh?.lead?.matricule).toBe("c.lead");
    await base().post("/api/field-hospitals").set(who).send({ nom: "HC refusé", cap: 10, ll: [-8.1, 31.1], specialties: ["astrologie"] }).expect(400);

    const changed = await base().patch(`/api/field-hospitals/${fh?.id}`).set(who).send({ specialties: ["maternite"], lead: "" }).expect(200);
    const after = (changed.body.fieldHospitals as { id: string; specialties: string[]; lead?: Lead; history: { kind: string; fields?: string[] }[] }[]).find((f) => f.id === fh?.id);
    expect(after?.specialties).toEqual(["maternite"]);
    expect(after?.lead).toBeUndefined();
    expect(after?.history.at(-1)).toMatchObject({ kind: "changed", fields: ["specialties", "lead"] });

    // Le réseau (carte, orientation) porte les spécialités.
    const network = (await base().get("/api/field-hospitals").set(who).expect(200)).body as { nom: string; specialties: string[] }[];
    expect(network.find((f) => f.nom === "HMC Amizmiz")?.specialties).toEqual(["urgences", "rea", "chirurgie", "orthopedie"]);
  });

  it("le directeur d'un hôpital de campagne figure dans « qui tient quoi »", async () => {
    const who = await auth("pct_logistique");
    const board = await base().post("/api/field-hospitals").set(who).send({ nom: "HC test directeur", cap: 20, ll: [-8.2, 31.2], lead: "s.moutaouakil" }).expect(201);
    const fh = (board.body.fieldHospitals as { id: string; nom: string }[]).find((f) => f.nom === "HC test directeur");
    const row = (await responsables()).find((r) => r.kind === "field_hospital" && r.entityId === fh?.id);
    expect(row).toMatchObject({ matricule: "s.moutaouakil", role: "resp_hospital" });
  });
});
