// ============================================================================
// IRIS — liste nominative et parc de véhicules via HTTP : qui lit, qui
// inscrit, dans quelle entité (unité, hôpital, abri, morgue), et ce que
// devient la fiche
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { UsersService } from "@/modules/iam/users.service";

interface Event {
  kind: string;
  by: string;
  fromName?: string;
  toName?: string;
  to?: string;
}
interface Card {
  id: string;
  holderKind: string;
  holderId: string;
  status: string;
  engagement: { engagementId: string; incidentId: string } | null;
  note: string;
  history: Event[];
  seeded?: boolean;
}
interface Member extends Card {
  matricule: string;
  nom: string;
  category: string;
  skills: string[];
}
interface Vehicle extends Card {
  plate: string;
  kind: string;
}
interface Rights {
  holderKind: string;
  holderId: string;
  holderName: string;
  canAdd: boolean;
  canEdit: boolean;
  canRemove: boolean;
  holders: { id: string; name: string }[];
}
type Members = Rights & { declared: number; members: Member[] };
type Vehicles = Rights & { vehicles: Vehicle[] };

describe("Liste nominative et parc de véhicules — droits, unité et fiches via HTTP", () => {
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
  const unite = () => auth("resp_unit", "resp.unite.u2");
  const parc = () => auth("resp_equipment", "resp.parc.u2");
  const members = async (who: Record<string, string>, unitId: string, status = 200) =>
    (await base().get(`/api/units/${unitId}/members`).set(who).expect(status)).body as Members;
  const vehicles = async (who: Record<string, string>, unitId: string, status = 200) =>
    (await base().get(`/api/units/${unitId}/vehicles`).set(who).expect(status)).body as Vehicles;

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    // Le commandant et le responsable du parc du 3e Bataillon du Génie (U2).
    const users = app.get(UsersService);
    users.create("superadmin", "test", { matricule: "resp.unite.u2", nom: "Tazi", roles: ["resp_unit"], assignments: { unit: "U2" } });
    users.create("superadmin", "test", { matricule: "resp.parc.u2", nom: "Fikri", roles: ["resp_equipment"], assignments: { equipment: "U2" } });
  });

  afterAll(async () => {
    await app.close();
  });

  it("sans session : 401 ; le catalogue ne sert plus de liste nominative", async () => {
    await base().get("/api/units/U2/members").expect(401);
    await base().post("/api/units/U2/vehicles").send({}).expect(401);
    const catalog = await base().get("/api/catalog").set(await auth("admin")).expect(200);
    expect(catalog.body).not.toHaveProperty("roster");
  });

  it("liste nominative : lue par qui tient ou engage le personnel, le Responsable Unité seulement pour la sienne", async () => {
    for (const role of ["admin", "coia", "far_operations", "pct_logistique", "pct_chef", "pct_operations"]) expect((await members(await auth(role), "U2")).members.length).toBeGreaterThan(0);
    // Aucun civil ne lit la liste nominative d'une unité militaire.
    for (const role of ["strategic", "place_arme", "interieur", "resp_equipment", "resp_hospital"]) await members(await auth(role), "U2", 403);
    // Ceux qui engagent les unités civiles lisent les leurs ; une unité militaire n'existe pas pour eux.
    for (const role of ["wali", "pco_operations"]) {
      expect((await members(await auth(role), "U1")).holders.map((h) => h.id)).not.toContain("U2");
      await members(await auth(role), "U2", 404);
    }
    const mine = await members(await unite(), "U2");
    // Le chef d'unité tient la liste de SON unité (ADR 0034) : il inscrit, modifie et retire.
    expect(mine).toMatchObject({ holderKind: "unit", holderName: "3e Bataillon du Génie", declared: 365, canAdd: true, canEdit: true, canRemove: true });
    await members(await unite(), "U4", 403);
    // Un Responsable Unité sans unité affectée ne lit rien.
    await members(await auth("resp_unit"), "U2", 403);
    await members(await auth("admin"), "U99", 404);
  });

  it("la démonstration : les personnes de l'unité, déployées d'abord (engagées au séisme), sans marqueur", async () => {
    const view = await members(await auth("pct_logistique"), "U2");
    expect(view.members.map((m) => m.matricule)).toEqual(["MLE-20604", "MLE-20560", "MLE-21027", "MLE-20958"]);
    expect(view.members[0].history.at(-1)).toMatchObject({ kind: "status", to: "deployed" });
    // l'équipe logistique sans déploiement ne voit pas le séisme : la personne est prise, l'incident se tait.
    expect(view.members[0].engagement).toMatchObject({ incidentId: "", incidentLabel: "Une autre opération", mission: "", engagementId: expect.stringMatching(/^AF-\d+$/) });
    expect((await members(await auth("superadmin"), "U2")).members[0].engagement).toMatchObject({ incidentId: "INC-2616" });
    expect(view.members[2]).toMatchObject({ category: "technical", engagement: null });
    expect(view.members[2].skills).toContain("Évaluation de bâtiments");
    expect(view.members.every((m) => m.seeded === undefined)).toBe(true);
    expect(view).toMatchObject({ canAdd: true, canEdit: true, canRemove: false });
    expect((await members(await auth("superadmin"), "U2")).canRemove).toBe(true);
  });

  it("l'équipe logistique inscrit, modifie et mute ; l'administration et le chef d'unité aussi, ce dernier dans SA seule unité", async () => {
    const vert = await auth("pct_logistique", "cv.alaoui");
    const added = (await base().post("/api/units/U2/members").set(vert).send({ matricule: "mle-30001", nom: "K. Naciri", grade: "Sgt.", fonction: "Sapeur" }).expect(201)).body as Members;
    const k = added.members.find((m) => m.matricule === "MLE-30001")!;
    expect(k).toMatchObject({ status: "available", holderKind: "unit", holderId: "U2", category: "rescue" });
    expect(k.history[0]).toMatchObject({ kind: "added", by: "cv.alaoui" });
    // Matricule déjà porté, casse ignorée : 409 ; saisie invalide : 400.
    await base().post("/api/units/U4/members").set(vert).send({ matricule: "MLE-30001", nom: "Autre" }).expect(409);
    await base().post("/api/units/U2/members").set(vert).send({ matricule: "M-2" }).expect(400);
    await base().post("/api/units/U2/members").set(vert).send({ matricule: "M-2", nom: "B", status: "away" }).expect(400);
    await base().post("/api/units/U2/members").set(vert).send({ matricule: "M-2", nom: "B", by: "quelqu'un" }).expect(400);
    // L'administration inscrit partout ; le chef d'unité dans la sienne, pas dans celle d'à côté (ADR 0034).
    const admin = await auth("admin");
    const parAdmin = (await base().post("/api/units/U4/members").set(admin).send({ matricule: "M-3", nom: "C" }).expect(201)).body as Members;
    expect(parAdmin).toMatchObject({ canAdd: true, canEdit: true, canRemove: true });
    const chef = await unite();
    const parChef = (await base().post("/api/units/U2/members").set(chef).send({ matricule: "M-4", nom: "D", fonction: "Sapeur" }).expect(201)).body as Members;
    const d = parChef.members.find((m) => m.matricule === "M-4")!;
    expect(d.history[0]).toMatchObject({ kind: "added", by: "resp.unite.u2" });
    await base().patch(`/api/units/U2/members/${d.id}`).set(chef).send({ status: "rest" }).expect(200);
    await base().post("/api/units/U4/members").set(chef).send({ matricule: "M-5", nom: "E" }).expect(403);
    // Il retire de SA liste une fiche saisie par erreur, pas de celle d'un autre ; l'équipe logistique ne retire rien.
    await base().delete(`/api/units/U2/members/${d.id}`).set(vert).expect(403);
    await base().delete(`/api/units/U4/members/PE-6`).set(chef).expect(403);
    const erreur = ((await base().post("/api/units/U2/members").set(chef).send({ matricule: "M-ERR", nom: "Saisie par erreur" }).expect(201)).body as Members).members.find((m) => m.matricule === "M-ERR")!;
    expect(((await base().delete(`/api/units/U2/members/${erreur.id}`).set(chef).expect(200)).body as Members).members.some((m) => m.id === erreur.id)).toBe(false);

    await base().patch(`/api/units/U2/members/${k.id}`).set(vert).send({ status: "deployed" }).expect(200);
    const moved = (await base().patch(`/api/units/U2/members/${k.id}`).set(vert).send({ holderId: "U4" }).expect(200)).body as Members;
    expect(moved.members.some((m) => m.id === k.id)).toBe(false);
    const there = (await members(vert, "U4")).members.find((m) => m.id === k.id)!;
    expect(there.history.map((e) => e.kind)).toEqual(["added", "status", "transferred"]);
    expect(there.history[2]).toMatchObject({ fromName: "3e Bataillon du Génie", toName: "2e Groupe Logistique" });
    // Elle n'est plus dans U2 : par ce chemin, introuvable ; une unité inconnue aussi.
    await base().patch(`/api/units/U2/members/${k.id}`).set(vert).send({ status: "rest" }).expect(404);
    await base().patch(`/api/units/U4/members/${k.id}`).set(vert).send({ holderId: "U99" }).expect(404);
    // L'ancien nom du champ n'est plus accepté.
    await base().patch(`/api/units/U4/members/${k.id}`).set(vert).send({ unitId: "U2" }).expect(400);
    await base().patch(`/api/units/U4/members/${k.id}`).set(vert).send({}).expect(400);

    // Retirer une fiche : l'administration (droits complets, ADR 0034) et le
    // Super Administrateur ; ni l'équipe logistique ni le chef d'unité.
    await base().delete(`/api/units/U4/members/${k.id}`).set(vert).expect(403);
    const left = (await base().delete(`/api/units/U4/members/${k.id}`).set(await auth("superadmin")).expect(200)).body as Members;
    expect(left.members.some((m) => m.id === k.id)).toBe(false);
    const m3 = parAdmin.members.find((m) => m.matricule === "M-3")!;
    const apres = (await base().delete(`/api/units/U4/members/${m3.id}`).set(admin).expect(200)).body as Members;
    expect(apres.members.some((m) => m.id === m3.id)).toBe(false);
  });

  it("parc de véhicules : lu par qui voit l'équipement ; le Responsable Équipement n'écrit que dans le sien", async () => {
    for (const role of ["admin", "coia", "far_operations", "pct_chef", "pct_logistique", "place_arme"]) await vehicles(await auth(role), "U2");
    // Un responsable est militaire ou civil comme l'entité qu'il tient ; sans entité, il ne lit rien des militaires.
    for (const who of [await unite(), await parc()]) await vehicles(who, "U2");
    for (const role of ["resp_unit", "resp_equipment", "wali", "pco_logistique"]) await vehicles(await auth(role), "U2", 404);
    for (const role of ["strategic", "interieur", "pco_technique", "resp_hospital", "resp_shelter"]) await vehicles(await auth(role), "U2", 403);
    const demo = await vehicles(await auth("far_operations"), "U2");
    expect(demo.vehicles[0]).toMatchObject({ status: "engaged" });
    expect(demo).toMatchObject({ canAdd: false, canEdit: false, canRemove: false });
    expect(await vehicles(await parc(), "U2")).toMatchObject({ canAdd: true, canEdit: true, canRemove: true });
    expect(await vehicles(await parc(), "U4")).toMatchObject({ canAdd: false, canEdit: false });
    expect(await vehicles(await auth("admin"), "U4")).toMatchObject({ canAdd: true, canEdit: true, canRemove: true });

    const p = await parc();
    const added = (await base().post("/api/units/U2/vehicles").set(p).send({ plate: "21-9001", kind: "ambulance", model: "Ambulance tout-terrain" }).expect(201)).body as Vehicles;
    const v = added.vehicles.find((x) => x.plate === "21-9001")!;
    expect(v.history[0].by).toBe("resp.parc.u2");
    await base().post("/api/units/U4/vehicles").set(p).send({ plate: "21-9002", kind: "light" }).expect(403);
    await base().post("/api/units/U4/vehicles").set(await auth("admin")).send({ plate: "21-9001", kind: "light" }).expect(409);
    await base().post("/api/units/U2/vehicles").set(p).send({ plate: "21-9003" }).expect(400);
    await base().post("/api/units/U2/vehicles").set(await auth("far_operations")).send({ plate: "21-9004", kind: "light" }).expect(403);

    const parked = (await base().patch(`/api/units/U2/vehicles/${v.id}`).set(p).send({ status: "maintenance" }).expect(200)).body as Vehicles;
    expect(parked.vehicles.find((x) => x.id === v.id)?.history.at(-1)).toMatchObject({ kind: "status", to: "maintenance" });
    // Il réaffecte un véhicule de SON parc vers un autre ; il ne retire un véhicule que du sien.
    await base().patch(`/api/units/U2/vehicles/${v.id}`).set(p).send({ holderId: "U5" }).expect(200);
    expect((await vehicles(p, "U5")).vehicles.some((x) => x.id === v.id)).toBe(true);
    await base().patch(`/api/units/U5/vehicles/${v.id}`).set(p).send({ status: "available" }).expect(403);
    await base().delete(`/api/units/U5/vehicles/${v.id}`).set(p).expect(403);
    await base().delete(`/api/units/U5/vehicles/${v.id}`).set(await auth("admin")).expect(200);
    expect((await vehicles(p, "U5")).vehicles.some((x) => x.id === v.id)).toBe(false);
  });

  it("hôpitaux, abris et morgues tiennent aussi leur personnel et leurs véhicules, avec les droits de leur module", async () => {
    const users = app.get(UsersService);
    users.create("superadmin", "test", { matricule: "resp.h4", nom: "Idrissi", roles: ["resp_hospital"], assignments: { hospital: "H4" } });
    users.create("superadmin", "test", { matricule: "resp.ab01", nom: "Ouali", roles: ["resp_shelter"], assignments: { shelter: "AB-01" } });
    const h4 = await auth("resp_hospital", "resp.h4");
    const ab = await auth("resp_shelter", "resp.ab01");

    // Hôpital : la démonstration, puis le responsable inscrit dans le sien, pas ailleurs.
    const staff = (await base().get("/api/hospitals/H4/members").set(h4).expect(200)).body as Members;
    expect(staff).toMatchObject({ holderKind: "hospital", holderId: "H4", canAdd: true, canEdit: true, canRemove: true });
    expect(staff.members.some((m) => m.category === "medical")).toBe(true);
    expect(staff.holders.every((h) => /^H/.test(h.id))).toBe(true);
    const added = (await base().post("/api/hospitals/H4/members").set(h4).send({ matricule: "H4-9001", nom: "Dr N. Berrada", category: "medical", spec: "Chirurgie orthopédique", skills: ["Damage control"], phone: "4402" }).expect(201)).body as Members;
    expect(added.members.find((m) => m.matricule === "H4-9001")).toMatchObject({ category: "medical", skills: ["Damage control"] });
    await base().post("/api/hospitals/H5/members").set(h4).send({ matricule: "H5-9001", nom: "X" }).expect(403);
    await base().get("/api/hospitals/H5/members").set(h4).expect(403);
    await base().post("/api/hospitals/H4/vehicles").set(h4).send({ plate: "SAN-9001", kind: "ambulance", model: "Ambulance type C" }).expect(201);
    await base().post("/api/hospitals/H4/members").set(await auth("pco_operations")).send({ matricule: "H4-9002", nom: "Y" }).expect(403);
    expect((await base().get("/api/hospitals/H4/members").set(await auth("pct_operations")).expect(200)).body).toMatchObject({ canAdd: false });
    await base().get("/api/hospitals/H4/members").set(await auth("pco_operations")).expect(404);
    await base().get("/api/hospitals/H99/members").set(await auth("admin")).expect(404);
    // Un hôpital n'a pas d'unité : la même fiche n'est pas trouvée par le chemin d'une autre nature.
    await base().get("/api/hospitals/U2/members").set(await auth("admin")).expect(404);

    // Abri : le responsable de l'abri tient ses équipes ; le responsable d'une autre nature ne les lit pas.
    const team = (await base().post("/api/shelters/AB-01/members").set(ab).send({ matricule: "AB-9001", nom: "S. Lahlou", fonction: "Gestionnaire de site" }).expect(201)).body as Members;
    expect(team.members.find((m) => m.matricule === "AB-9001")?.category).toBe("support");
    await base().get("/api/shelters/AB-01/members").set(await auth("resp_unit")).expect(403);
    await base().get("/api/shelters/AB-01/members").set(await auth("pct_logistique")).expect(200);
    await base().get("/api/shelters/AB-01/members").set(await auth("pct_chef")).expect(200);

    // Morgue : lue par le commandement, tenue par son responsable et l'administration.
    const morgue = (await base().get("/api/morgues/M2/members").set(await auth("admin")).expect(200)).body as Members;
    expect(morgue).toMatchObject({ holderKind: "morgue", canAdd: true, canRemove: true });
    expect(morgue.members.every((m) => m.category === "forensic" || m.category === "support" || m.category === "technical")).toBe(true);
    await base().post("/api/morgues/M2/members").set(await auth("pct_chef")).send({ matricule: "M2-9001", nom: "Z" }).expect(403);
  });

  it("un hôpital de campagne et une morgue mobile tiennent les leurs : leur responsable n'en crée pas d'autre", async () => {
    const hmc = await auth("resp_field_hospital", "n.zerouali");
    const equipe = (await base().get("/api/field-hospitals/FH-1/members").set(hmc).expect(200)).body as Members;
    expect(equipe).toMatchObject({ holderKind: "field_hospital", holderName: "HMC Amizmiz", canAdd: true, canEdit: true, canRemove: true });
    expect(equipe.members.length).toBeGreaterThan(3);
    const plus = (await base().post("/api/field-hospitals/FH-1/members").set(hmc).send({ matricule: "HMC-9001", nom: "Dr I. Alaoui", category: "medical" }).expect(201)).body as Members;
    expect(plus.members.some((m) => m.matricule === "HMC-9001")).toBe(true);
    await base().post("/api/field-hospitals/FH-1/vehicles").set(hmc).send({ plate: "HMC-9009", kind: "ambulance", model: "Ambulance légère" }).expect(201);
    await base().get("/api/field-hospitals/FH-2/members").set(hmc).expect(403);
    await base().post("/api/hospitals/H4/members").set(hmc).send({ matricule: "HMC-9002", nom: "X" }).expect(403);
    // Déployer un hôpital de campagne reste un acte de commandement.
    await base().post("/api/field-hospitals").set(hmc).send({ nom: "HMC de trop", cap: 10, ll: [-8, 31] }).expect(403);

    const mobile = await auth("resp_mobile_morgue", "a.sefrioui");
    expect((await base().get("/api/morgues/MM1/members").set(mobile).expect(200)).body).toMatchObject({ holderKind: "morgue", canAdd: true });
    await base().get("/api/morgues/M3/members").set(mobile).expect(403);
  });
});
