import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { ApiPipe } from "@/common/pipes/api.pipe";
import { ClosingService } from "@/modules/domain/closing.service";

// ============================================================================
// ADR 0067 — un traceur équipe un moyen qui existe, et chacun suit les siens
// ============================================================================

describe("moyens suivis — qui équipe, qui lit", () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const tokens: Record<string, string> = {};
  const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  let imei = 356307042441100;
  const declare = (who: string, body: object) => http().post("/api/tracking/trackers").set(as(who)).send({ imei: String(imei++), label: "Boîtier", ...body });
  const list = async (who: string) => (await http().get("/api/tracking/trackers").set(as(who)).expect(200)).body as { id: string; label: string; side: string; means: { label: string; holderId: string } | null }[];
  const vehiclesOf = async (unit: string) => ((await http().get(`/api/units/${unit}/vehicles`).set(as("admin")).expect(200)).body.vehicles as { id: string; plate: string }[]);

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const ref = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = ref.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ApiPipe());
    await app.init();
    for (const [who, username, role] of [
      ["admin", "h.alami", "admin"], ["farlog", "f.alaoui", "far_logistique"], ["pco", "k.filali", "pco_logistique"],
      ["wali", "w.marrakech", "wali"], ["unit", "n.fassi", "resp_unit"], ["shelter", "r.tahiri", "resp_shelter"],
    ]) {
      tokens[who] = (await http().post("/api/auth/dev-token").send({ username, role }).expect(201)).body.access_token;
    }
  });
  afterAll(async () => app.close());

  it("le moyen vient d'un registre : un identifiant inconnu est refusé, le nom et l'unité sont ceux de la fiche", async () => {
    await declare("farlog", { target: { kind: "vehicle", id: "VEH-INCONNU" } }).expect(400);
    const [v] = await vehiclesOf("U3");
    const made = (await declare("farlog", { label: "Ambulance 04", target: { kind: "vehicle", id: v.id } }).expect(201)).body;
    expect(made).toMatchObject({ side: "military", means: { label: v.plate, holderKind: "unit", holderId: "U3" } });
    // Un véhicule n'est qu'à un endroit : un second traceur dirait deux positions.
    await declare("farlog", { target: { kind: "vehicle", id: v.id } }).expect(409);
    // Retiré du service, il laisse la place ; il ne revient pas par-dessus son remplaçant.
    await http().patch(`/api/tracking/trackers/${made.id}`).set(as("farlog")).send({ archived: true }).expect(200);
    const next = (await declare("farlog", { label: "Ambulance 04 bis", target: { kind: "vehicle", id: v.id } }).expect(201)).body;
    await http().patch(`/api/tracking/trackers/${made.id}`).set(as("farlog")).send({ archived: false }).expect(409);
    await http().patch(`/api/tracking/trackers/${next.id}`).set(as("farlog")).send({ archived: true }).expect(200);
    await http().patch(`/api/tracking/trackers/${made.id}`).set(as("farlog")).send({ archived: false }).expect(200);
  });

  it("chaque PC équipe les siens, et un civil ne lit jamais la position d'un moyen militaire", async () => {
    await declare("pco", { target: { kind: "unit", id: "U3" } }).expect(403);
    await declare("farlog", { target: { kind: "unit", id: "U1" } }).expect(403);
    const mil = (await declare("farlog", { label: "Colonne 7e RA", target: { kind: "unit", id: "U3" } }).expect(201)).body;
    const civ = (await declare("pco", { label: "Colonne PC", target: { kind: "unit", id: "U1" } }).expect(201)).body;
    expect(civ.side).toBe("civil");
    // L'opération où l'unité est engagée se lit sans être dite ; dite, elle est celle du traceur.
    expect(mil).toMatchObject({ incidentId: "INC-2616", incidentFollowed: true });
    expect((await http().patch(`/api/tracking/trackers/${mil.id}`).set(as("farlog")).send({ incidentId: "INC-2616" }).expect(200)).body).not.toHaveProperty("incidentFollowed");
    // Sans moyen, un boîtier est du côté de celui qui l'a déclaré.
    const nu = (await declare("farlog", { label: "Boîtier en réserve" }).expect(201)).body;

    const far = (await list("farlog")).map((t) => t.id);
    expect(far).toEqual(expect.arrayContaining([mil.id, civ.id, nu.id]));
    for (const who of ["pco", "wali"]) {
      const seen = await list(who);
      expect(seen.map((t) => t.id)).toContain(civ.id);
      expect(seen.every((t) => t.side === "civil")).toBe(true);
    }
    await http().get(`/api/tracking/trackers/${mil.id}`).set(as("wali")).expect(404);
    await http().patch(`/api/tracking/trackers/${mil.id}`).set(as("pco")).send({ label: "Pris" }).expect(404);
    await http().patch(`/api/tracking/trackers/${civ.id}`).set(as("farlog")).send({ label: "Pris" }).expect(403);
    await declare("wali", { label: "Voiture" }).expect(403);
  });

  it("un responsable lit les traceurs de son entité, et d'elle seule", async () => {
    const seen = await list("unit");
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((t) => t.means?.holderId === "U3")).toBe(true);
    await http().get("/api/tracking/trackers").set(as("shelter")).expect(403);
  });

  it("dire où l'on est ne demande la permission de personne ; s'arrêter retire la position", async () => {
    const mine = (await http().post("/api/tracking/trackers/mine").set(as("unit")).expect(201)).body;
    // Le chef d'une unité dit où elle est.
    expect(mine).toMatchObject({ id: "trk-app-n.fassi", source: "app", side: "military", target: { kind: "unit", id: "U3" } });
    expect((await http().post("/api/tracking/trackers/mine").set(as("unit")).expect(201)).body.id).toBe(mine.id);
    await http().post(`/api/tracking/trackers/${mine.id}/position`).set(as("unit")).send({ ll: [-8, 31.6], accuracyM: 10 }).expect(201);
    expect((await list("farlog")).find((t) => t.id === mine.id)).toMatchObject({ last: { ll: [-8, 31.6] } });
    const after = (await http().delete("/api/tracking/trackers/mine/position").set(as("unit")).expect(200)).body.tracker;
    expect(after).toMatchObject({ id: mine.id, last: null, lastSeenAt: null, trail: [] });
    // Un responsable d'abri partage aussi, sans lire le registre ; il est civil, le PC opérationnel le voit.
    const abri = (await http().post("/api/tracking/trackers/mine").set(as("shelter")).expect(201)).body;
    expect(abri).toMatchObject({ side: "civil", target: null });
    expect((await list("pco")).map((t) => t.id)).toContain(abri.id);
  });

  it("une opération qui se ferme détache ses traceurs, qui restent en service", async () => {
    const made = (await declare("farlog", { label: "PC mobile", incidentId: "INC-2616" }).expect(201)).body;
    const closing = app.get(ClosingService);
    expect((await closing.standing("INC-2616")).find((x) => x.kind === "tracker" && x.id === made.id)).toMatchObject({ fate: "ends", label: "PC mobile" });
    await closing.settle("INC-2616", { username: "a.berrami" }, "far");
    expect((await http().get(`/api/tracking/trackers/${made.id}`).set(as("farlog")).expect(200)).body).toMatchObject({ incidentId: null, archived: false });
    await declare("farlog", { incidentId: "INC-INCONNU" }).expect(404);
  });
});
