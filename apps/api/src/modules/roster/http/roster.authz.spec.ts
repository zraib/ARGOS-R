// ============================================================================
// IRIS — liste nominative et parc de véhicules via HTTP : qui lit, qui
// inscrit, sur quelle unité, et ce que devient la fiche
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
  unitId: string;
  status: string;
  note: string;
  history: Event[];
  seeded?: boolean;
}
interface Member extends Card {
  matricule: string;
  nom: string;
}
interface Vehicle extends Card {
  plate: string;
  kind: string;
}
interface Rights {
  unitId: string;
  unitName: string;
  canAdd: boolean;
  canEdit: boolean;
  canRemove: boolean;
  units: { unitId: string; name: string }[];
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

  it("liste nominative : lue par qui tient le personnel, le Responsable Unité seulement pour la sienne", async () => {
    for (const role of ["admin", "greencell"]) expect((await members(await auth(role), "U2")).members.length).toBeGreaterThan(0);
    for (const role of ["opcom", "tacom", "bluecell", "strategic", "resp_equipment", "resp_hospital"]) await members(await auth(role), "U2", 403);
    const mine = await members(await unite(), "U2");
    expect(mine).toMatchObject({ unitName: "3e Bataillon du Génie", declared: 365, canAdd: false, canEdit: false, canRemove: false });
    await members(await unite(), "U4", 403);
    // Un Responsable Unité sans unité affectée ne lit rien.
    await members(await auth("resp_unit"), "U2", 403);
    await members(await auth("admin"), "U99", 404);
  });

  it("la démonstration : les personnes de l'unité, déployées d'abord, sans marqueur", async () => {
    const view = await members(await auth("greencell"), "U2");
    expect(view.members.map((m) => m.matricule)).toEqual(["MLE-20604", "MLE-20560", "MLE-20958"]);
    expect(view.members[0].history.at(-1)).toMatchObject({ kind: "status", to: "deployed" });
    expect(view.members.every((m) => m.seeded === undefined)).toBe(true);
    expect(view).toMatchObject({ canAdd: true, canEdit: true, canRemove: false });
    expect((await members(await auth("superadmin"), "U2")).canRemove).toBe(true);
  });

  it("la cellule verte inscrit, modifie et mute ; l'administration et le commandant la lisent seulement", async () => {
    const vert = await auth("greencell", "cv.alaoui");
    const added = (await base().post("/api/units/U2/members").set(vert).send({ matricule: "mle-30001", nom: "K. Naciri", grade: "Sgt.", fonction: "Sapeur" }).expect(201)).body as Members;
    const k = added.members.find((m) => m.matricule === "MLE-30001")!;
    expect(k).toMatchObject({ status: "available", unitId: "U2" });
    expect(k.history[0]).toMatchObject({ kind: "added", by: "cv.alaoui" });
    // Matricule déjà porté, casse ignorée : 409 ; saisie invalide : 400.
    await base().post("/api/units/U4/members").set(vert).send({ matricule: "MLE-30001", nom: "Autre" }).expect(409);
    await base().post("/api/units/U2/members").set(vert).send({ matricule: "M-2" }).expect(400);
    await base().post("/api/units/U2/members").set(vert).send({ matricule: "M-2", nom: "B", status: "away" }).expect(400);
    await base().post("/api/units/U2/members").set(vert).send({ matricule: "M-2", nom: "B", by: "quelqu'un" }).expect(400);
    for (const who of [await auth("admin"), await unite()]) {
      await base().post("/api/units/U2/members").set(who).send({ matricule: "M-3", nom: "C" }).expect(403);
      await base().patch(`/api/units/U2/members/${k.id}`).set(who).send({ status: "rest" }).expect(403);
    }

    await base().patch(`/api/units/U2/members/${k.id}`).set(vert).send({ status: "deployed" }).expect(200);
    const moved = (await base().patch(`/api/units/U2/members/${k.id}`).set(vert).send({ unitId: "U4" }).expect(200)).body as Members;
    expect(moved.members.some((m) => m.id === k.id)).toBe(false);
    const there = (await members(vert, "U4")).members.find((m) => m.id === k.id)!;
    expect(there.history.map((e) => e.kind)).toEqual(["added", "status", "transferred"]);
    expect(there.history[2]).toMatchObject({ fromName: "3e Bataillon du Génie", toName: "2e Groupe Logistique" });
    // Elle n'est plus dans U2 : par ce chemin, introuvable ; une unité inconnue aussi.
    await base().patch(`/api/units/U2/members/${k.id}`).set(vert).send({ status: "rest" }).expect(404);
    await base().patch(`/api/units/U4/members/${k.id}`).set(vert).send({ unitId: "U99" }).expect(404);
    await base().patch(`/api/units/U4/members/${k.id}`).set(vert).send({}).expect(400);

    // Retirer une fiche : le Super Administrateur seul.
    await base().delete(`/api/units/U4/members/${k.id}`).set(vert).expect(403);
    const left = (await base().delete(`/api/units/U4/members/${k.id}`).set(await auth("superadmin")).expect(200)).body as Members;
    expect(left.members.some((m) => m.id === k.id)).toBe(false);
  });

  it("parc de véhicules : lu par qui voit l'équipement ; le Responsable Équipement n'écrit que dans le sien", async () => {
    for (const role of ["admin", "opcom", "tacom", "greencell", "resp_unit", "resp_equipment", "place_arme"]) await vehicles(await auth(role), "U2");
    for (const role of ["strategic", "wali", "resp_hospital", "resp_shelter"]) await vehicles(await auth(role), "U2", 403);
    const demo = await vehicles(await auth("opcom"), "U2");
    expect(demo.vehicles[0]).toMatchObject({ status: "engaged" });
    expect(demo).toMatchObject({ canAdd: false, canEdit: false, canRemove: false });
    expect(await vehicles(await parc(), "U2")).toMatchObject({ canAdd: true, canEdit: true, canRemove: false });
    expect(await vehicles(await parc(), "U4")).toMatchObject({ canAdd: false, canEdit: false });
    expect(await vehicles(await auth("admin"), "U4")).toMatchObject({ canAdd: true, canEdit: true, canRemove: true });

    const p = await parc();
    const added = (await base().post("/api/units/U2/vehicles").set(p).send({ plate: "21-9001", kind: "ambulance", model: "Ambulance tout-terrain" }).expect(201)).body as Vehicles;
    const v = added.vehicles.find((x) => x.plate === "21-9001")!;
    expect(v.history[0].by).toBe("resp.parc.u2");
    await base().post("/api/units/U4/vehicles").set(p).send({ plate: "21-9002", kind: "light" }).expect(403);
    await base().post("/api/units/U4/vehicles").set(await auth("admin")).send({ plate: "21-9001", kind: "light" }).expect(409);
    await base().post("/api/units/U2/vehicles").set(p).send({ plate: "21-9003" }).expect(400);
    await base().post("/api/units/U2/vehicles").set(await auth("opcom")).send({ plate: "21-9004", kind: "light" }).expect(403);

    const engaged = (await base().patch(`/api/units/U2/vehicles/${v.id}`).set(p).send({ status: "engaged" }).expect(200)).body as Vehicles;
    expect(engaged.vehicles.find((x) => x.id === v.id)?.history.at(-1)).toMatchObject({ kind: "status", to: "engaged" });
    // Il réaffecte un véhicule de SON parc vers un autre ; il ne retire rien (droit d'archiver).
    await base().patch(`/api/units/U2/vehicles/${v.id}`).set(p).send({ unitId: "U5" }).expect(200);
    expect((await vehicles(p, "U5")).vehicles.some((x) => x.id === v.id)).toBe(true);
    await base().patch(`/api/units/U5/vehicles/${v.id}`).set(p).send({ status: "available" }).expect(403);
    await base().delete(`/api/units/U2/vehicles/VH-4`).set(p).expect(403);
    await base().delete(`/api/units/U5/vehicles/${v.id}`).set(await auth("admin")).expect(200);
    expect((await vehicles(p, "U5")).vehicles.some((x) => x.id === v.id)).toBe(false);
  });
});
