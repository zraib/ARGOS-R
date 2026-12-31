// ============================================================================
// IRIS — le centre de communication via HTTP : qui voit quel canal, ce qui
// part en temps réel et à qui, les canaux privés, la suppression (ADR 0052)
//
// Ce que ces tests protègent avant tout : un compte civil ne lit JAMAIS un
// canal militaire, ni par la liste, ni par son adresse, ni par la recherche, ni
// par une pièce jointe, ni par le flux temps réel.
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import type { ChannelThread, ChannelView, CommsView, MessageHit, MessageView } from "@/modules/comms/application/comms.service";
import { AttachmentsService } from "@/modules/realtime/attachments.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService, type RealtimeEvent } from "@/modules/realtime/realtime.service";

const SEISME = "i-inc-2616";
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);

/** Les comptes du dispositif de démonstration, et le rôle de leur session. */
const ROLE = {
  "a.berrami": "coia", "t.mansouri": "far_chef", "r.benjelloun": "far_chef", "d.rami": "far_planification", "b.haddad": "far_operations", "f.alaoui": "far_logistique",
  "m.kettani": "pct_chef", "y.sabri": "pct_logistique", "s.guerraoui": "interieur", "w.marrakech": "wali", "w.casa": "wali",
  "a.naciri": "pco_secretariat", "o.chraibi": "pco_operations", "k.filali": "pco_logistique", "i.ouazzani": "pco_communication",
  "n.zerouali": "resp_field_hospital", "n.fassi": "resp_unit", "e.saidi": "resp_equipment", "r.tahiri": "resp_shelter", "m.zraib": "superadmin", "h.alami": "admin",
} as const;
type Who = keyof typeof ROLE;

describe("Centre de communication via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = async (who: Who) => {
    if (!tokens.has(who)) tokens.set(who, (await base().post("/api/auth/dev-token").send({ username: who, role: ROLE[who] }).expect(201)).body.access_token as string);
    return { Authorization: `Bearer ${tokens.get(who)}` };
  };
  const view = async (who: Who) => (await base().get("/api/comms").set(await as(who)).expect(200)).body as CommsView;
  const channel = async (who: Who, id: string) => (await view(who)).channels.find((c) => c.id === id);
  const thread = async (who: Who, id: string) => (await base().get(`/api/comms/channels/${id}`).set(await as(who)).expect(200)).body as ChannelThread;
  const say = async (who: Who, id: string, txt: string, extra: object = {}) =>
    (await base().post(`/api/comms/channels/${id}/messages`).set(await as(who)).send({ txt, ...extra }).expect(201)).body as MessageView;
  const stream = (who: Who) => {
    const s = app.get(RealtimeService).open(who, ROLE[who]);
    const got: RealtimeEvent[] = [];
    s.events.subscribe((e) => got.push(e));
    return { got, of: <K extends RealtimeEvent["kind"]>(kind: K) => got.filter((e): e is Extract<RealtimeEvent, { kind: K }> => e.kind === kind), close: s.close };
  };

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => app.close());

  // --- qui voit quel canal -----------------------------------------------------

  it("sans session, rien ; chaque rôle, lui, a ses canaux, le responsable du matériel compris", async () => {
    await base().get("/api/comms").expect(401);
    for (const who of Object.keys(ROLE) as Who[]) expect([who, (await view(who)).channels.length > 0]).toEqual([who, true]);
  });

  it("un compte civil ne voit aucun canal militaire : ni liste, ni adresse, ni envoi, ni recherche", async () => {
    for (const who of ["s.guerraoui", "w.marrakech", "a.naciri", "o.chraibi", "k.filali", "i.ouazzani", "r.tahiri"] as const) {
      const { channels } = await view(who);
      expect(channels.filter((c) => c.audience === "military")).toEqual([]);
      for (const id of ["n-commandement", `${SEISME}-militaire`, `${SEISME}-far`, `${SEISME}-pct-1`, "n-resp-militaires-marrakech-safi"]) {
        await base().get(`/api/comms/channels/${id}`).set(await as(who)).expect(404);
        await base().post(`/api/comms/channels/${id}/messages`).set(await as(who)).send({ txt: "…" }).expect(404);
        await base().post(`/api/comms/channels/${id}/receipts`).set(await as(who)).send({ state: "read", upToId: 1 }).expect(404);
      }
      const hits = (await base().get("/api/comms/search?q=aghbar").set(await as(who)).expect(200)).body as MessageHit[];
      expect(hits.filter((h) => h.channel.audience === "military")).toEqual([]);
    }
    expect(((await base().get("/api/comms/search?q=aghbar").set(await as("t.mansouri")).expect(200)).body as MessageHit[]).length).toBeGreaterThan(0);
  });

  it("chaque cellule trouve ses canaux : son PC, sa liaison, l'incident", async () => {
    const ids = async (who: Who) => (await view(who)).channels.filter((c) => c.incidentId === "INC-2616" && c.basis === "member").map((c) => c.id.replace(`${SEISME}-`, "")).sort();
    expect(await ids("f.alaoui")).toEqual(["commun", "far", "l-logistique", "militaire"]);
    expect(await ids("y.sabri")).toEqual(["commun", "l-logistique", "militaire", "pct-1"]);
    expect(await ids("k.filali")).toEqual(["commun", "l-logistique"]);
    const chefs = await thread("a.naciri", `${SEISME}-l-chefs`);
    expect(chefs.members.map((m) => m.matricule)).toEqual(expect.arrayContaining(["a.naciri", "t.mansouri", "m.kettani"]));
    // Le plan des transmissions montre qui tient chaque fonction, sans ouvrir le canal.
    const liaison = (await view("a.naciri")).channels.find((c) => c.id === `${SEISME}-l-chefs`);
    expect(liaison?.holders?.map((p) => p.matricule).sort()).toEqual(chefs.members.map((p) => p.matricule).sort());
  });

  it("activer un PC FAR ouvre ses canaux dans la minute, sans que personne ne les crée", async () => {
    const coia = await as("a.berrami");
    const inc = (await base().post("/api/incidents").set(coia).send({ type: "flood", titre: "Crue de l'Ourika", region: "Marrakech-Safi", sev: "high", st: "open", x: 0, y: 0, ll: [-7.8, 31.3] }).expect(201)).body.id as string;
    const id = `i-${inc.toLowerCase()}`;
    expect(await channel("a.berrami", `${id}-commun`)).toMatchObject({ audience: "joint", canWrite: true });
    await base().post(`/api/incidents/${inc}/deployments`).set(coia).send({ matricule: "r.benjelloun" }).expect(201);
    expect(await channel("a.berrami", `${id}-far`)).toBeUndefined();
    expect((await view("r.benjelloun")).channels.filter((c) => c.incidentId === inc).map((c) => c.id.replace(`${id}-`, "")).sort()).toEqual(["commun", "far", "l-chefs", "militaire"]);
    // Le COIA surveille : un canal encore vide ne lui apprend rien, le premier message le fait paraître.
    await say("r.benjelloun", `${id}-far`, "PC FAR en place.");
    expect(await channel("a.berrami", `${id}-far`)).toMatchObject({ basis: "command", canWrite: true, unread: 1 });
    // La région du wali de Casablanca n'est pas concernée.
    await base().get(`/api/comms/channels/${id}-commun`).set(await as("w.casa")).expect(404);
  });

  // --- écrire, et ce qui part en temps réel --------------------------------------

  it("un message ne part qu'aux postes de ceux qui lisent le canal", async () => {
    const [far, wali, tiers] = [stream("t.mansouri"), stream("w.marrakech"), stream("w.casa")];
    const ecrit = await say("m.kettani", `${SEISME}-militaire`, "Le 7e Régiment relève à 18 h.");
    expect(ecrit).toMatchObject({ author: "m.kettani", who: expect.stringContaining("Kettani") });
    expect(far.of("message")).toEqual([{ kind: "message", channelId: `${SEISME}-militaire`, message: expect.objectContaining({ id: ecrit.id }) }]);
    expect(wali.of("message")).toEqual([]);
    const commun = await say("m.kettani", `${SEISME}-commun`, "Route d'Ijoukak dégagée.");
    expect(wali.of("message").map((e) => (e.message as MessageView).id)).toEqual([commun.id]);
    expect(tiers.of("message")).toEqual([]);
    for (const s of [far, wali, tiers]) s.close();
  });

  it("l'auteur supprime son message : il disparaît pour tous, le superadministrateur le lit encore", async () => {
    const poste = stream("b.haddad");
    const m = await say("t.mansouri", `${SEISME}-far`, "Ordre erroné, oubliez.");
    await base().delete(`/api/comms/channels/${SEISME}-far/messages/${m.id}`).set(await as("b.haddad")).expect(403);
    await base().delete(`/api/comms/channels/${SEISME}-far/messages/${m.id}`).set(await as("t.mansouri")).expect(200);
    expect(poste.of("messageErased")).toEqual([{ kind: "messageErased", channelId: `${SEISME}-far`, messageId: m.id, at: expect.any(String) }]);
    poste.close();
    const lu = async (who: Who) => (await thread(who, `${SEISME}-far`)).messages.find((x) => x.id === m.id);
    expect(await lu("b.haddad")).toMatchObject({ txt: "", deletedAt: expect.any(String) });
    expect(await lu("m.zraib")).toMatchObject({ txt: "Ordre erroné, oubliez.", deletedAt: expect.any(String) });
    const trouve = async (who: Who) => ((await base().get("/api/comms/search?q=erron%C3%A9").set(await as(who)).expect(200)).body as MessageHit[]).map((h) => h.message.id);
    expect(await trouve("b.haddad")).not.toContain(m.id);
    expect(await trouve("m.zraib")).toContain(m.id);
  });

  it("le superadministrateur lit tout, sans pouvoir écrire ni se montrer", async () => {
    const c = await channel("m.zraib", "dm-t.mansouri_w.marrakech");
    expect(c).toMatchObject({ basis: "observer", canWrite: false, unread: 0 });
    await base().post("/api/comms/channels/dm-t.mansouri_w.marrakech/messages").set(await as("m.zraib")).send({ txt: "…" }).expect(403);
    const auteur = stream("t.mansouri");
    const r = await base().post("/api/comms/channels/dm-t.mansouri_w.marrakech/receipts").set(await as("m.zraib")).send({ state: "read", upToId: 9999 }).expect(200);
    expect(r.body.applied).toBe(false);
    expect(auteur.of("receipt")).toEqual([]);
    auteur.close();
    await base().get("/api/comms/channels/dm-t.mansouri_w.marrakech").set(await as("h.alami")).expect(404);
  });

  it("tout est militaire par défaut : le PC FAR partage, un autre ne partage que le sien", async () => {
    const m = await say("y.sabri", `${SEISME}-militaire`, "Aghbar : passage ouvert aux ambulances.");
    const share = (id: number) => base().post(`/api/comms/channels/${SEISME}-militaire/messages/${id}/share`);
    await share(m.id).set(await as("f.alaoui")).expect(403);
    const vu = (await share(m.id).set(await as("t.mansouri")).expect(201)).body as MessageView;
    expect(vu).toMatchObject({ txt: m.txt, author: "t.mansouri", sharedFrom: expect.stringContaining("Sabri") });
    expect((await thread("w.marrakech", `${SEISME}-commun`)).messages.at(-1)?.id).toBe(vu.id);
    await share(m.id).set(await as("y.sabri")).expect(201);
  });

  it("lire remet le compteur à zéro ; l'accusé d'une conversation directe revient à l'autre, et à lui seul", async () => {
    const id = "dm-t.mansouri_w.marrakech";
    const m = await say("t.mansouri", id, "Rendez-vous à 9 h à l'entrée du village.");
    expect((await channel("w.marrakech", id))?.unread).toBeGreaterThan(0);
    const [auteur, tiers] = [stream("t.mansouri"), stream("m.kettani")];
    const accuse = async (state: string) => (await base().post(`/api/comms/channels/${id}/receipts`).set(await as("w.marrakech")).send({ state, upToId: m.id }).expect(200)).body.applied;
    expect([await accuse("delivered"), await accuse("read"), await accuse("read")]).toEqual([true, true, false]);
    expect(auteur.of("receipt").map((e) => [e.state, e.by, e.upToId])).toEqual([["delivered", "w.marrakech", m.id], ["read", "w.marrakech", m.id]]);
    expect(tiers.of("receipt")).toEqual([]);
    expect((await channel("w.marrakech", id))?.unread).toBe(0);
    expect(await thread("t.mansouri", id)).toMatchObject({ read: { "w.marrakech": m.id }, delivered: { "w.marrakech": m.id } });
    auteur.close();
    tiers.close();
  });

  it("la frappe n'atteint que le correspondant et n'entre pas au journal", async () => {
    const total = async () => ((await base().get("/api/audit").set(await as("h.alami")).expect(200)).body as unknown[]).length;
    const [autre, tiers] = [stream("w.marrakech"), stream("m.kettani")];
    const avant = await total();
    expect((await base().post("/api/comms/channels/dm-t.mansouri_w.marrakech/typing").set(await as("t.mansouri")).expect(200)).body.applied).toBe(true);
    expect((await base().post(`/api/comms/channels/${SEISME}-far/typing`).set(await as("t.mansouri")).expect(200)).body.applied).toBe(false);
    expect(autre.of("typing")).toHaveLength(1);
    expect(tiers.of("typing")).toEqual([]);
    expect(await total()).toBe(avant);
    autre.close();
    tiers.close();
  });

  // --- canaux privés ---------------------------------------------------------------

  it("un message Flash s'accuse : il attend chacun dans le canal, et l'auteur voit qui manque", async () => {
    const id = `${SEISME}-l-chefs`;
    const [chef, tiers] = [stream("a.naciri"), stream("w.casa")];
    const flash = async (who: Who, txt: string, code: number) => (await base().post(`/api/comms/channels/${id}/flash`).set(await as(who)).send({ txt }).expect(code)).body as MessageView;
    await flash("t.mansouri", " ", 400);
    const f = await flash("t.mansouri", "Réplique attendue. Quittez les bâtiments.", 201);
    expect(f.flash).toEqual({ acked: 0, total: expect.any(Number) });
    expect(f.flash!.total).toBeGreaterThan(1);
    expect(chef.of("flash")).toEqual([{ kind: "flash", channelId: id, messageId: f.id }]);
    expect(tiers.of("flash")).toEqual([]);
    expect((await view("a.naciri")).flashes).toEqual([expect.objectContaining({ message: expect.objectContaining({ id: f.id, flash: { acked: 0, total: f.flash!.total, mine: true } }), from: expect.objectContaining({ role: "far_chef" }) })]);
    expect((await view("t.mansouri")).flashes).toEqual([]);

    const ack = async (who: Who, code: number) => base().post(`/api/comms/channels/${id}/messages/${f.id}/ack`).set(await as(who)).expect(code);
    const auteur = stream("t.mansouri");
    expect(((await ack("a.naciri", 200)).body as CommsView).flashes).toEqual([]);
    await ack("a.naciri", 200);
    expect(auteur.of("flashAck")).toEqual([{ kind: "flashAck", channelId: id, messageId: f.id, by: "a.naciri", acked: 1 }]);
    await ack("t.mansouri", 404);
    await ack("w.casa", 404);
    const people = (await base().get(`/api/comms/channels/${id}/messages/${f.id}/acks`).set(await as("t.mansouri")).expect(200)).body as { matricule: string; at?: string }[];
    expect(people.filter((p) => p.at).map((p) => p.matricule)).toEqual(["a.naciri"]);
    expect(people).toHaveLength(f.flash!.total);

    // Supprimé par son auteur, il n'attend plus personne.
    expect((await view("m.kettani")).flashes).toHaveLength(1);
    await base().delete(`/api/comms/channels/${id}/messages/${f.id}`).set(await as("t.mansouri")).expect(200);
    expect((await view("m.kettani")).flashes).toEqual([]);
    for (const s of [chef, tiers, auteur]) s.close();
  });

  it("seules les fonctions désignées envoient un Flash ; les autres l'accusent", async () => {
    const send = async (who: Who, id: string) => (await base().post(`/api/comms/channels/${id}/flash`).set(await as(who)).send({ txt: "Essai." })).status;
    for (const who of ["d.rami", "f.alaoui", "y.sabri"] as const) expect([who, await send(who, `${SEISME}-militaire`)]).toEqual([who, 403]);
    for (const who of ["o.chraibi", "k.filali", "i.ouazzani"] as const) expect([who, await send(who, `${SEISME}-commun`)]).toEqual([who, 403]);
    expect(await send("w.marrakech", `${SEISME}-militaire`)).toBe(404);
  });

  it("un civil ne compte pas ceux qui tiennent un moyen militaire : leur nombre le lui dirait", async () => {
    const id = `${SEISME}-commun`;
    const poste = stream("a.naciri");
    const mansouri = stream("t.mansouri");
    const f = (await base().post(`/api/comms/channels/${id}/flash`).set(await as("w.marrakech")).send({ txt: "Route coupée au PK 42." }).expect(201)).body as MessageView;
    const lus = async (who: Who) => (await base().get(`/api/comms/channels/${id}/messages/${f.id}/acks`).set(await as(who)).expect(200)).body as { matricule: string; role: string; side: string }[];
    const [civil, militaire] = [await lus("w.marrakech"), await lus("t.mansouri")];
    expect(civil.filter((p) => p.side === "military" && p.role.startsWith("resp_"))).toEqual([]);
    expect(f.flash!.total).toBe(civil.length);
    expect(militaire.length).toBeGreaterThan(civil.length);
    // L'administration n'a pas de fonction dans l'opération : aucun Flash ne l'attend.
    expect(militaire.filter((p) => p.role === "admin" || p.role === "superadmin")).toEqual([]);
    expect((poste.of("message")[0].message as MessageView).flash!.total).toBe(civil.length);
    expect((mansouri.of("message")[0].message as MessageView).flash!.total).toBe(militaire.length);
    // L'accusé de l'un d'eux ne part qu'à ceux qui peuvent le nommer.
    await base().post(`/api/comms/channels/${id}/messages/${f.id}/ack`).set(await as("n.zerouali")).expect(200);
    expect(mansouri.of("flashAck").map((e) => e.by)).toEqual(["n.zerouali"]);
    expect(poste.of("flashAck")).toEqual([]);
    poste.close();
    mansouri.close();
  });

  it("un canal privé : on y entre en acceptant l'invitation, personne d'autre ne le lit, sauf le superadministrateur", async () => {
    const invite = stream("m.kettani");
    const c = (await base().post("/api/comms/private").set(await as("t.mansouri")).send({ name: "Relève de nuit", joint: false, invite: ["m.kettani", "b.haddad"] }).expect(201)).body as ChannelView;
    expect(c).toMatchObject({ kind: "private", audience: "military", owner: "t.mansouri", canWrite: true });
    expect(invite.of("notice")[0].notice).toMatchObject({ kind: "channel_invite", channelId: c.id, name: "Relève de nuit" });
    expect(app.get(NoticesService).listFor("m.kettani").some((n) => n.kind === "channel_invite")).toBe(true);
    invite.close();
    // Invité n'est pas membre : il voit l'invitation, pas le canal.
    expect((await view("m.kettani")).invitations).toEqual([expect.objectContaining({ channelId: c.id, members: 1 })]);
    await base().get(`/api/comms/channels/${c.id}`).set(await as("m.kettani")).expect(404);
    const apres = (await base().post(`/api/comms/private/${c.id}/answer`).set(await as("m.kettani")).send({ accept: true }).expect(200)).body as CommsView;
    expect(apres.channels.some((x) => x.id === c.id)).toBe(true);
    await base().post(`/api/comms/private/${c.id}/answer`).set(await as("b.haddad")).send({ accept: false }).expect(200);
    await base().get(`/api/comms/channels/${c.id}`).set(await as("b.haddad")).expect(404);
    // Le COIA commande, mais un canal privé est privé.
    await base().get(`/api/comms/channels/${c.id}`).set(await as("a.berrami")).expect(404);
    expect((await channel("m.zraib", c.id))?.basis).toBe("observer");

    await base().post(`/api/comms/private/${c.id}/invitations`).set(await as("m.kettani")).send({ matricules: ["d.rami"] }).expect(403);
    await base().patch(`/api/comms/private/${c.id}`).set(await as("t.mansouri")).send({ name: "Relève du matin" }).expect(200);
    await base().post(`/api/comms/private/${c.id}/leave`).set(await as("t.mansouri")).expect(200);
    const lu = await thread("m.kettani", c.id);
    expect(lu.channel).toMatchObject({ name: "Relève du matin", owner: "m.kettani" });
    expect(lu.messages.map((m) => m.event)).toEqual(["created", "joined", "renamed", "left", "handed"]);
    await base().post(`/api/comms/private/${c.id}/close`).set(await as("m.kettani")).expect(200);
    await base().post(`/api/comms/channels/${c.id}/messages`).set(await as("m.kettani")).send({ txt: "…" }).expect(409);
  });

  it("un civil n'entre que dans un canal privé ouvert aux civils", async () => {
    const corps = (joint: boolean) => ({ name: "Accès d'Asni", joint, invite: ["k.filali"] });
    await base().post("/api/comms/private").set(await as("f.alaoui")).send(corps(false)).expect(400);
    const c = (await base().post("/api/comms/private").set(await as("f.alaoui")).send(corps(true)).expect(201)).body as ChannelView;
    expect(c.audience).toBe("joint");
    // Un compte civil qui ouvre un canal entre civils n'y met pas de militaire sans l'ouvrir aux deux.
    await base().post("/api/comms/private").set(await as("k.filali")).send({ name: "x", joint: false, invite: ["f.alaoui"] }).expect(400);
    await base().post("/api/comms/private").set(await as("k.filali")).send({ name: "x", joint: false, invite: [] }).expect(400);
  });

  // --- conversations directes et annuaire --------------------------------------------

  it("l'annuaire ne montre pas à un civil qui tient une unité militaire, et ne laisse rien fuir du compte", async () => {
    const lu = async (who: Who) => (await base().get("/api/comms/directory").set(await as(who)).expect(200)).body as { matricule: string }[];
    const [militaire, civil] = [await lu("t.mansouri"), await lu("w.marrakech")];
    expect(militaire.map((p) => p.matricule)).toEqual(expect.arrayContaining(["e.saidi", "w.marrakech", "n.zerouali"]));
    expect(civil.map((p) => p.matricule)).toEqual(expect.arrayContaining(["t.mansouri", "a.naciri", "r.tahiri"]));
    for (const cache of ["e.saidi", "n.zerouali"]) {
      expect(civil.map((p) => p.matricule)).not.toContain(cache);
      await base().post(`/api/comms/direct/${cache}`).set(await as("w.marrakech")).expect(404);
    }
    const permis = ["matricule", "nom", "initials", "grade", "role", "roles", "side", "region", "incidentId", "neverSeen"];
    for (const p of [...militaire, ...civil]) expect(Object.keys(p).filter((k) => !permis.includes(k))).toEqual([]);
    // Joindre quelqu'un n'est pas administrer les comptes.
    await base().get("/api/iam/users").set(await as("t.mansouri")).expect(403);
  });

  it("la liste des présents ne le lui montre pas non plus, ni par le flux, ni par la route", async () => {
    const [wali, far, hmc, civil] = [stream("w.marrakech"), stream("t.mansouri"), stream("n.zerouali"), stream("r.tahiri")];
    const seen = (s: ReturnType<typeof stream>) => s.of("presence").at(-1)!.online.map((p) => p.matricule);
    expect(seen(far)).toEqual(["n.zerouali", "r.tahiri", "t.mansouri", "w.marrakech"]);
    // Le chef du PC FAR reste joignable ; le responsable de l'hôpital militaire de campagne nommerait le moyen.
    expect(seen(wali)).toEqual(["r.tahiri", "t.mansouri", "w.marrakech"]);
    expect(seen(hmc)).toContain("n.zerouali");
    const lue = (await base().get("/api/comms/presence").set(await as("w.marrakech")).expect(200)).body as { online: { matricule: string }[] };
    expect(lue.online.map((p) => p.matricule)).toEqual(["r.tahiri", "t.mansouri", "w.marrakech"]);
    for (const s of [wali, far, hmc, civil]) s.close();
  });

  it("la conversation directe se retrouve, et reste introuvable au tiers", async () => {
    const un = (await base().post("/api/comms/direct/f.alaoui").set(await as("k.filali")).expect(201)).body as ChannelView;
    const deux = (await base().post("/api/comms/direct/K.FILALI").set(await as("f.alaoui")).expect(201)).body as ChannelView;
    expect(deux.id).toBe(un.id);
    expect(un.person?.matricule).toBe("f.alaoui");
    await base().get(`/api/comms/channels/${un.id}`).set(await as("t.mansouri")).expect(404);
    await base().post(`/api/comms/channels/${un.id}/messages`).set(await as("t.mansouri")).send({ txt: "…" }).expect(404);
    await base().post("/api/comms/direct/inconnu").set(await as("k.filali")).expect(404);
  });

  // --- pièces jointes ------------------------------------------------------------------

  it("tout le monde joint un fichier ; ne l'ouvre que celui qui lit le canal", async () => {
    const versee = (await base().post("/api/comms/attachments").set(await as("n.fassi")).attach("file", PNG, { filename: "piste.png", contentType: "image/png" }).expect(201)).body as { id: string };
    const ouvre = async (who: Who) => (await base().get(`/api/comms/attachments/${versee.id}`).set(await as(who))).status;
    expect([await ouvre("n.fassi"), await ouvre("m.kettani")]).toEqual([200, 404]);
    // On ne joint pas le fichier d'un autre.
    await base().post(`/api/comms/channels/${SEISME}-militaire/messages`).set(await as("m.kettani")).send({ txt: "", attachmentId: versee.id }).expect(404);
    const dm = (await base().post("/api/comms/direct/m.kettani").set(await as("n.fassi")).expect(201)).body as ChannelView;
    const m = await say("n.fassi", dm.id, "", { attachmentId: versee.id });
    expect(m.attachment).toEqual({ id: versee.id, name: "piste.png", mime: "image/png", bytes: PNG.length });
    expect([await ouvre("m.kettani"), await ouvre("w.marrakech"), await ouvre("t.mansouri"), await ouvre("m.zraib")]).toEqual([200, 404, 404, 200]);
    await base().delete(`/api/comms/channels/${dm.id}/messages/${m.id}`).set(await as("n.fassi")).expect(200);
    expect([await ouvre("m.kettani"), await ouvre("m.zraib")]).toEqual([404, 200]);
  });

  it("refuse un fichier maquillé, un type hors de la liste, et un nom qui serait un chemin", () => {
    const svc = app.get(AttachmentsService);
    const faux = Buffer.from("MZ  pas une image", "binary");
    // Le type annoncé est choisi par l'expéditeur ; les premiers octets, non.
    expect(() => svc.store({ originalname: "innocent.png", mimetype: "image/png", size: faux.length, buffer: faux }, "m.zraib")).toThrow(/ne correspond pas au type déclaré/);
    expect(() => svc.store({ originalname: "script.sh", mimetype: "application/x-sh", size: 3, buffer: Buffer.from("ls\n") }, "m.zraib")).toThrow(/application\/x-sh/);
    const att = svc.store({ originalname: "../../etc/passwd", mimetype: "image/png", size: PNG.length, buffer: PNG }, "m.zraib");
    expect(att.name).not.toContain("/");
    expect(att.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
