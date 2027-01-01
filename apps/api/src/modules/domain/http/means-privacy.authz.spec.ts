// ============================================================================
// IRIS — un compte civil ne voit rien des moyens militaires (ADR 0041)
//
// La règle ne tient que si AUCUNE lecture ne l'oublie. Plutôt que de vérifier
// chaque écran, ce test ouvre toutes les lectures de l'API (le contrat fait
// foi) avec des comptes civils et cherche, dans chaque réponse, le nom d'un
// moyen militaire. Une route ajoutée demain passe au même filtre : si elle
// demande un paramètre que ce test ne sait pas remplir, il le dit.
//
// Suivent les gestes : partager un moyen, engager chacun les siens, demander
// un moyen à l'autre côté et l'obtenir.
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { SwaggerModule } from "@nestjs/swagger";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { HAZARD_FEEDS, type HazardFeeds } from "@/modules/anticipation/ports/anticipation.ports";
import { DomainService } from "@/modules/domain/domain.service";
import { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { buildOpenApiConfig } from "@/openapi";

const SEISME = "INC-2616";
/** Les clés sous lesquelles les pertes militaires se lisent : aucune réponse à un civil ne les porte (réponse 70). */
const PERTES = ['"militaryLosses"', '"declaredMilitary"', '"military_dead"', '"military_injured"', '"military_missing"'];

/** Les comptes civils de la démonstration : l'un par rôle, et un responsable d'entité civile. */
const CIVILS: [role: string, matricule: string][] = [
  ["interieur", "s.guerraoui"],
  ["wali", "w.marrakech"],
  ["pco_secretariat", "a.naciri"],
  ["pco_operations", "o.chraibi"],
  ["pco_logistique", "k.filali"],
  ["pco_technique", "l.berrada"],
  ["pco_communication", "i.ouazzani"],
  ["resp_shelter", "r.tahiri"],
];

/** Un séisme assez fort pour que des moyens militaires soient à sa portée : la veille a de quoi se taire. */
const FEEDS: HazardFeeds = {
  weather: async () => ({ ok: true, at: null, data: [] }),
  rivers: async () => ({ ok: true, at: null, data: [] }),
  quakes: async () => ({ ok: true, at: new Date().toISOString(), data: [{ id: "q-fort", time: new Date().toISOString(), mag: 7.5, depth: 12, place: "MOROCCO", ll: [-7.4, 32.8] }] }),
};

/** De quoi remplir les chemins à paramètre ; plusieurs valeurs : toutes sont essayées. */
const PARAMS: Record<string, string[]> = {
  "/api/anticipation/quakes/{id}": ["q-fort"],
  "/api/incidents/{id}/victims": [SEISME],
  "/api/incidents/{id}/deployments": [SEISME],
  "/api/incidents/{id}/dashboard": [SEISME],
  "/api/incidents/{id}/care-chain": [SEISME],
  "/api/incidents/{id}/standing": [SEISME],
  "/api/incidents/{incidentId}/logbook": [SEISME, "INC-2617"],
  "/api/incidents/{incidentId}/briefings": [SEISME, "INC-2617"],
  "/api/nrbc/incidents/{incidentId}/substance": ["INC-2612"],
  "/api/nrbc/plume/{incidentId}": [SEISME],
  "/api/nrbc/substances/{id}": ["1"],
  "/api/equipment-parks/{id}/items": ["U1", "U2"],
  "/api/morgues/{id}/records": ["M1", "M3"],
  "/api/hospitals/{id}/wards": ["H1", "H20"],
  "/api/hospitals/{id}/field-hospitals": ["H1", "H20"],
  "/api/units/{holderId}/members": ["U1", "U2"],
  "/api/units/{holderId}/vehicles": ["U1", "U2"],
  "/api/hospitals/{holderId}/members": ["H1", "H20"],
  "/api/hospitals/{holderId}/vehicles": ["H1", "H20"],
  "/api/shelters/{holderId}/members": ["AB-01", "AB-06"],
  "/api/shelters/{holderId}/vehicles": ["AB-01", "AB-06"],
  "/api/shelters/{id}/families": ["AB-01", "AB-06"],
  "/api/morgues/{holderId}/members": ["M1", "M3"],
  "/api/morgues/{holderId}/vehicles": ["M1", "M3"],
  "/api/field-hospitals/{fid}/record": ["FH-1"],
  "/api/field-hospitals/{fid}/stock": ["FH-1", "FH-4"],
  "/api/field-hospitals/{holderId}/members": ["FH-1", "FH-4"],
  "/api/field-hospitals/{holderId}/vehicles": ["FH-1", "FH-4"],
  "/api/directory/people/{id}": ["PE-1", "PE-2", "PE-40"],
  "/api/directory/means/vehicles/{id}": ["VH-1", "VH-2", "VH-3"],
  "/api/missions/{id}": ["M-0001", "M-0002"],
  "/api/orders/{id}": ["1"],
  "/api/tracking/trackers/{id}": ["1"],
  "/api/iam/users/{id}/temp-code": ["u-alami"],
  "/api/triage/victims/{id}/beds": ["TV-1", "TV-2", "TV-3", "TV-12", "TV-20", "TV-30"],
  "/api/comms/attachments/{id}": ["1"],
  "/api/comms/channels/{id}": ["n-commandement", "n-autorites-civiles", "n-pco-marrakech-safi", "i-inc-2616-commun", "i-inc-2616-militaire", "i-inc-2616-l-operations", "dm-t.mansouri_w.marrakech"],
  // Rempli par le dernier test, une fois un Flash envoyé. Deux paramètres se séparent d'une espace.
  "/api/comms/channels/{id}/messages/{messageId}/acks": [],
  // Sources externes : aucune donnée de la station.
  "/api/floods/gauges/{id}/forecast": [],
  "/api/floods/polygons/{id}": [],
};
/** Lectures qui ne sortent pas de la station : relais de sources externes, flux ouvert en continu, certificat. */
const EXTERNAL = /^\/api\/(seismic\/events|weather|floods|aviation|comms\/stream|station|assistant\/(models|status))/;

describe("Moyens militaires — ce qu'un compte civil lit, demande et engage", () => {
  let app: INestApplication;
  let domain: DomainService;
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
  const wali = () => auth("wali", "w.marrakech");
  const pco = () => auth("pco_operations", "o.chraibi");
  const coia = () => auth("coia");
  const far = () => auth("far_operations", "b.haddad");

  /** Les noms qu'aucune réponse à un civil ne doit porter. */
  const military = (): string[] => [
    // Une unité partagée sur l'incident n'est plus tue.
    ...domain.listUnits().filter((u) => domain.sideOf("unit", u.id) === "military" && !domain.findIncident(SEISME)?.shares?.some((x) => x.id === u.id)).map((u) => u.nom),
    ...domain.listHospitals().filter((h) => domain.sideOf("hospital", h.id) === "military").map((h) => h.nom),
    ...domain.listMorgues().filter((m) => domain.sideOf("morgue", m.id) === "military").map((m) => m.nom),
    ...domain.listShelters().filter((s) => domain.sideOf("shelter", s.id) === "military").map((s) => s.nom),
    ...app.get(FieldHospitalsService).network().filter((f) => domain.sideOf("field_hospital", f.id) === "military").map((f) => f.nom),
  ];

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(HAZARD_FEEDS).useValue(FEEDS).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    domain = app.get(DomainService);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Ouvre toutes les lectures avec chaque compte civil ; rend ce qu'elles laissent passer. */
  const sweep = async (): Promise<{ leaks: string[]; served: number }> => {
    const names = military();
    const doc = SwaggerModule.createDocument(app, buildOpenApiConfig());
    const reads = Object.entries(doc.paths).filter(([path, ops]) => ops.get && !EXTERNAL.test(path)).map(([path]) => path);
    expect(reads.filter((p) => p.includes("{") && !(p in PARAMS))).toEqual([]);
    const urls = reads.flatMap((p) => (p.includes("{") ? PARAMS[p].map((v) => v.split(" ").reduce((url, x) => url.replace(/\{[^}]+\}/, x), p)) : [p]));
    const leaks: string[] = [];
    let served = 0;
    for (const [role, matricule] of CIVILS) {
      const who = await auth(role, matricule);
      for (const url of urls) {
        const res = await base().get(url).set(who);
        if (res.status === 200) served += 1;
        const body = res.text ?? "";
        const found = names.filter((n) => body.includes(JSON.stringify(n).slice(1, -1)));
        found.push(...PERTES.filter((k) => body.includes(k)));
        if (found.length > 0) leaks.push(`${role} ${url} : ${found.slice(0, 3).join(" · ")}${found.length > 3 ? ` (+${found.length - 3})` : ""}`);
      }
    }
    return { leaks, served };
  };

  it("aucune lecture de l'API ne nomme un moyen militaire, ni ne compte les pertes militaires, à un compte civil", async () => {
    expect(military().length).toBeGreaterThan(20);
    expect(domain.findIncident(SEISME)?.militaryLosses).toBeDefined();
    const { leaks, served } = await sweep();
    expect(leaks).toEqual([]);
    // Le filtre ne vaut que s'il a de quoi filtrer.
    expect(served).toBeGreaterThan(150);
    const shaken = (await base().get("/api/anticipation/quakes/q-fort").set(await coia()).expect(200)).text;
    expect(military().some((n) => shaken.includes(n))).toBe(true);
  }, 120_000);

  it("le PC FAR partage une unité : les civils de l'incident la voient, ceux d'une autre région non ; retirée, elle se tait", async () => {
    const seen = async (who: Record<string, string>) => ((await base().get("/api/units").set(who).expect(200)).body as { id: string }[]).map((u) => u.id);
    expect(await seen(await pco())).not.toContain("U2");
    await base().post(`/api/incidents/${SEISME}/shares`).set(await pco()).send({ kind: "unit", id: "U2" }).expect(403);
    const shared = await base().post(`/api/incidents/${SEISME}/shares`).set(await far()).send({ kind: "unit", id: "U2" }).expect(201);
    expect(shared.body.shares).toEqual([expect.objectContaining({ kind: "unit", id: "U2", by: "b.haddad" })]);
    expect(await seen(await pco())).toContain("U2");
    expect(await seen(await auth("wali", "w.casa"))).not.toContain("U2");
    // Le civil voit l'unité engagée, pas la liste de ce qu'on lui partage.
    const mine = ((await base().get("/api/incidents").set(await pco()).expect(200)).body as { id: string; responders?: { units: string[] }; shares?: unknown }[]).find((i) => i.id === SEISME)!;
    expect(mine.responders?.units).toEqual(["U2"]);
    expect(mine.shares).toBeUndefined();
    await base().delete(`/api/incidents/${SEISME}/shares/unit/U2`).set(await far()).expect(200);
    expect(await seen(await pco())).not.toContain("U2");
  });

  it("un civil qui corrige la fiche n'en retire pas les moyens militaires qu'il ne voit pas", async () => {
    const before = domain.findIncident(SEISME)!.responders!;
    expect(before.units).toEqual(expect.arrayContaining(["U2", "U3"]));
    const sent = { units: ["U15"], hospitals: [] };
    const res = await base().patch(`/api/incidents/${SEISME}`).set(await pco()).send({ responders: sent }).expect(200);
    expect(res.body.responders.units).toEqual(["U15"]);
    expect(domain.findIncident(SEISME)!.responders!.units).toEqual(expect.arrayContaining(["U2", "U3", "U15"]));
    expect(domain.findIncident(SEISME)!.responders!.hospitals).toEqual(expect.arrayContaining(before.hospitals));
  });

  it("chaque côté engage les siens : 403 pour l'unité de l'autre", async () => {
    const order = (unitId: string) => ({ incidentId: SEISME, label: "Renfort", to: { role: "resp_unit", entity: unitId }, payload: { kind: "order", unitId } });
    await base().post("/api/missions").set(await pco()).send(order("U4")).expect(403);
    await base().post("/api/missions").set(await far()).send(order("U13")).expect(403);
    await base().post("/api/missions").set(await coia()).send(order("U13")).expect(403);
    // Le Wali dirige le PC opérationnel, dont la Cellule opérations affecte (réponse 49).
    await base().post("/api/missions").set(await wali()).send(order("U13")).expect(403);
    await base().post("/api/missions").set(await pco()).send(order("U13")).expect(201);
    await base().post("/api/missions").set(await far()).send(order("U5")).expect(201);
    // La mise en œuvre reste au PC tactique, unités civiles comprises.
    await base().post("/api/missions").set(await wali()).send({ ...order("U13"), payload: { kind: "task", unitId: "U13" } }).expect(403);
  });

  it("le PC opérationnel demande un moyen : le chef du PC FAR et le COIA sont prévenus, l'unité envoyée lui devient visible", async () => {
    const notices = app.get(NoticesService);
    const pushed = jest.spyOn(notices, "push");
    const res = await base().post("/api/dispatch/needs").set(await pco()).send({ kind: "evac", urgency: "urgent", label: "Sauvetage lourd à Ijoukak", incidentId: SEISME, to: "military" }).expect(201);
    const need = (res.body.needs as { id: string; label: string; from: string; to: string }[]).find((n) => n.label === "Sauvetage lourd à Ijoukak")!;
    expect(need).toMatchObject({ from: "civil", to: "military" });
    const [warned, notice] = pushed.mock.calls[0];
    // Une évacuation : le chef du PC FAR et la cellule du Soutien médical, avec le COIA dans la boucle.
    expect([...warned].sort()).toEqual(["a.berrami", "f.alaoui", "t.mansouri"]);
    expect(notice).toMatchObject({ kind: "means_requested", needId: need.id, from: "civil" });

    // Le PC opérationnel ne se sert pas lui-même d'une unité militaire : pour lui, elle n'existe pas.
    await base().post(`/api/dispatch/needs/${need.id}/serve`).set(await pco()).send({ unitId: "U6", reason: "Proche", etaMin: 30 }).expect(404);
    await base().post(`/api/dispatch/needs/${need.id}/serve`).set(await far()).send({ unitId: "U6", reason: "Proche", etaMin: 30 }).expect(200);
    expect(pushed.mock.calls.at(-1)).toEqual([["o.chraibi"], expect.objectContaining({ kind: "means_answered", outcome: "served" })]);
    const after = ((await base().get("/api/dispatch/needs").set(await pco()).expect(200)).body.needs as { id: string; served: { unitId: string } | null }[]).find((n) => n.id === need.id)!;
    expect(after.served?.unitId).toBe("U6");
    expect(((await base().get("/api/units").set(await pco()).expect(200)).body as { id: string }[]).map((u) => u.id)).toContain("U6");
    pushed.mockRestore();
  });

  it("une demande entre militaires reste entre eux ; une demande au PC opérationnel lui parvient, et il peut la refuser avec un motif", async () => {
    const tactique = await auth("pct_chef", "m.kettani");
    const create = async (label: string, to?: string) => {
      const r = await base().post("/api/dispatch/needs").set(tactique).send({ kind: "logistics", urgency: "high", label, incidentId: SEISME, ...(to ? { to } : {}) }).expect(201);
      return (r.body.needs as { id: string; label: string }[]).find((n) => n.label === label)!.id;
    };
    const inner = await create("Relève du génie");
    const asked = await create("Cordon de police autour d'Amizmiz", "civil");
    const read = ((await base().get("/api/dispatch/needs").set(await pco()).expect(200)).body.needs as { id: string }[]).map((n) => n.id);
    expect(read).toContain(asked);
    expect(read).not.toContain(inner);
    await base().post(`/api/dispatch/needs/${inner}/cancel`).set(await pco()).send({ reason: "Non" }).expect(404);
    const pushed = jest.spyOn(app.get(NoticesService), "push");
    await base().post(`/api/dispatch/needs/${asked}/cancel`).set(await pco()).send({ reason: "Aucune unité libre avant demain" }).expect(200);
    expect(pushed).toHaveBeenLastCalledWith(["m.kettani"], expect.objectContaining({ kind: "means_answered", outcome: "refused", detail: "Aucune unité libre avant demain" }));
    pushed.mockRestore();
  });

  it("après tous ces gestes (ordres, partage, demandes, fil), rien de plus ne passe", async () => {
    const flash = await base().post("/api/comms/channels/i-inc-2616-commun/flash").set(await far()).send({ txt: "Réplique attendue." }).expect(201);
    PARAMS["/api/comms/channels/{id}/messages/{messageId}/acks"].push(`i-inc-2616-commun ${flash.body.id}`);
    expect((await sweep()).leaks).toEqual([]);
  }, 120_000);
});
