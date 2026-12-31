import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Hospital, Incident } from "@/modules/domain/domain.types";
import { HOSPITALS_MA } from "@/modules/domain/hospitals.data";
import { FEED_SEEDS, SEED_INCIDENTS, SEED_UNITS, WARD_SEEDS } from "@/modules/domain/seed.data";
import { DEMO_ORDER_IDS } from "@/modules/orders/infrastructure/demo-orders";

// ============================================================================
// SEED_DEMO_DATA — une station de production ne montre que des données réelles.
//
//   - sans démonstration, rien d'inventé n'est semé : listes vides, référentiel
//     hospitalier à occupation nulle et « non déclarée » ;
//   - passer une station existante à `off` retire ce qui est ENCORE le jeu
//     semé, garde ce qu'un opérateur a créé ou modifié, et le dit en une ligne ;
//   - une montée de version du seed ne remplace plus ce qu'un opérateur a
//     modifié : seules les graines intactes suivent le code.
// ============================================================================

const FIGURES = ["occ", "reaOcc", "staff", "amb", "heli"] as const;
const sansChiffres = (h: Hospital) => FIGURES.every((f) => h[f] === 0);

type Mods = {
  domain: typeof import("@/modules/domain/domain.service");
  comms: typeof import("@/modules/comms/infrastructure/snapshot-comms.store");
  orders: typeof import("@/modules/orders/infrastructure/in-memory-order.repository");
  demoData: typeof import("@/common/demo-data");
  store: typeof import("@/common/dev-store");
  journal: jest.SpyInstance;
};

describe("SEED_DEMO_DATA", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
    jest.restoreAllMocks();
  });

  /**
   * Charge les modules APRÈS avoir posé l'environnement (dev-store lit le
   * dossier à l'import), dans un registre neuf : c'est un redémarrage.
   */
  function demarrer(demo: "on" | "off", dir = mkdtempSync(join(tmpdir(), "argos-demo-"))): Mods & { dir: string } {
    process.env.STATE_SNAPSHOT = "on";
    process.env.DEV_DATA_DIR = dir;
    process.env.SEED_DEMO_DATA = demo;
    let mods!: Mods;
    jest.isolateModules(() => {
      const nest = require("@nestjs/common") as typeof import("@nestjs/common");
      const journal = jest.spyOn(nest.Logger.prototype, "log").mockImplementation(() => undefined);
      mods = {
        domain: require("@/modules/domain/domain.service"),
        comms: require("@/modules/comms/infrastructure/snapshot-comms.store"),
        orders: require("@/modules/orders/infrastructure/in-memory-order.repository"),
        demoData: require("@/common/demo-data"),
        store: require("@/common/dev-store"),
        journal,
      };
    });
    return { ...mods, dir };
  }

  /** Les lignes que le démarrage a journalisées sur le retrait de la démonstration. */
  const retraits = (m: Mods) => m.journal.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith("SEED_DEMO_DATA=off"));

  // --- le réglage -----------------------------------------------------------

  it("absent : actif hors production, coupé avec NODE_ENV=production ; on/off l'emportent", () => {
    const { demoData } = demarrer("on");
    delete process.env.SEED_DEMO_DATA;
    process.env.NODE_ENV = "development";
    expect(demoData.demoDataEnabled()).toBe(true);
    process.env.NODE_ENV = "production";
    expect(demoData.demoDataEnabled()).toBe(false);
    process.env.SEED_DEMO_DATA = " ON ";
    expect(demoData.demoDataEnabled()).toBe(true);
    process.env.NODE_ENV = "test";
    process.env.SEED_DEMO_DATA = "off";
    expect(demoData.demoDataEnabled()).toBe(false);
  });

  // --- station neuve ----------------------------------------------------------

  it("station neuve sans démonstration : rien d'inventé, le référentiel hospitalier sans occupation déclarée", async () => {
    const m = demarrer("off");
    const svc = new m.domain.DomainService();
    await svc.onApplicationBootstrap();

    expect(svc.listIncidents()).toEqual([]);
    expect(svc.listUnits()).toEqual([]);
    expect(svc.listWards()).toEqual([]);
    expect(svc.listShelters()).toEqual([]);
    expect(svc.listMorgues()).toEqual([]);
    expect(svc.listMortuaryRegistry()).toEqual([]);
    expect(svc.listEquipment()).toEqual([]);
    expect(svc.listFeed()).toEqual([]);
    expect(svc.listSitreps()).toEqual([]);

    const hospitals = svc.listHospitals();
    expect(hospitals).toHaveLength(HOSPITALS_MA.length);
    expect(hospitals.every(sansChiffres)).toBe(true);
    expect(hospitals.every((h) => h.reportedAt === undefined)).toBe(true);
    expect(svc.stats().hospitals.every((h) => h.occPct === null)).toBe(true);
    // Un compte rendu ne fige que la capacité de référence d'un établissement non déclaré.
    const rendu = svc.publishSitrep({ entityKind: "hospital", entityId: hospitals[0].id, state: "nominal", author: "essai" });
    expect(rendu.snapshot).toEqual({ lits: hospitals[0].lits, rea: hospitals[0].rea });

    // Aucun échange : les canaux de conduite se déduisent de l'organisation, ils sont là, et vides.
    expect(new m.comms.SnapshotCommsStore().load()).toMatchObject({ messages: {}, privates: [], directs: [] });

    expect(await new m.orders.InMemoryOrderRepository().findAll()).toEqual([]);
    // Le niveau d'alerte part de 1 : c'est le commandement qui le relève.
    expect(svc.getAlertLevel()).toBe(1);
    expect(retraits(m)).toEqual([]);
  });

  it("avec la démonstration, le jeu reste semé et les hôpitaux portent leur date de déclaration", () => {
    const m = demarrer("on");
    const svc = new m.domain.DomainService();
    expect(svc.listIncidents().map((i) => i.id).sort()).toEqual(SEED_INCIDENTS.map((i) => i.id).sort());
    expect(svc.listIncidents().every((i) => i.createdAt && Date.parse(i.createdAt) <= Date.now())).toBe(true);
    expect(svc.listUnits()).toHaveLength(SEED_UNITS.length);
    expect(svc.listHospitals().every((h) => h.reportedAt)).toBe(true);
    expect(svc.listWards()).toHaveLength(WARD_SEEDS.length);
    expect(svc.getAlertLevel()).toBe(3);
  });

  it("les comptes rendus de démonstration disent les chiffres des fiches, et partent sans rendre leur numéro", async () => {
    const m = demarrer("on");
    const avant = new m.domain.DomainService();
    const figures = (r: { entityKind: string; entityId: string }) =>
      (avant as unknown as { sitrepFigures: (k: string, id: string) => unknown }).sitrepFigures(r.entityKind, r.entityId);
    // L'hôpital de campagne vient d'un autre module : absent ici.
    const relus = avant.listSitreps().filter((r) => r.entityKind !== "field_hospital");
    expect(relus).toHaveLength(4);
    for (const r of relus) expect(r.snapshot).toEqual(figures(r));

    const reel = avant.publishSitrep({ entityKind: "unit", entityId: "U1", state: "nominal", author: "essai" });
    expect(reel.id).toBe("SIT-0006");
    await m.store.flushDevState();
    const apres = new (demarrer("off", m.dir).domain.DomainService)();
    expect(apres.listSitreps().map((r) => r.id)).toEqual(["SIT-0006"]);
    expect(apres.publishSitrep({ entityKind: "unit", entityId: "U1", state: "nominal", author: "essai" }).id).toBe("SIT-0007");
  });

  // --- passage d'une station existante à off -----------------------------------

  it("passage à off : le jeu encore intact part, le travail des opérateurs reste, une ligne le dit", async () => {
    const avant = demarrer("on");
    const a = new avant.domain.DomainService();
    const cree = a.createIncident({ type: "inondation", titre: "Crue réelle", region: "Casablanca-Settat", sev: "high", st: "open", x: 0, y: 0, ll: [-7.6, 33.6] });
    const [modifie, enService, ...autres] = SEED_INCIDENTS.map((i) => i.id);
    a.updateIncident(modifie, { titre: "Repris par l'opérateur" });
    const [hDeclare, hTouche, hIntact] = a.listHospitals().map((h) => h.id);
    a.updateHospital(hDeclare, { occ: 12 });
    a.updateHospital(hTouche, { lits: 999 });
    const wardOp = a.listWards()[0].id;
    a.updateWard(a.listWards()[0].hid, wardOp, { nom: "Service renommé" });
    // Une unité qu'aucun incident conservé n'engage, modifiée : elle reste.
    const engagees = (incs: Incident[]) => new Set(incs.flatMap((i) => [...(i.responders?.units ?? []), ...(i.subIncidents ?? []).flatMap((s) => s.responders?.units ?? [])]));
    const uniteOp = a.listUnits().find((u) => !engagees(a.listIncidents().filter((i) => i.id === modifie || i.id === enService)).has(u.id))!.id;
    a.updateUnit(uniteOp, { readiness: 50 });
    const commsA = new avant.comms.SnapshotCommsStore();
    const etat = commsA.load();
    const reel = { id: etat.lastId + 1, at: "2026-12-31T08:00:00.000Z", who: "Cdt. Test", author: "t.test", initials: "CT", txt: "Message réel" };
    commsA.save({ ...etat, lastId: reel.id, messages: { ...etat.messages, "n-commandement": [...etat.messages["n-commandement"], reel] } });
    new avant.orders.InMemoryOrderRepository();
    await avant.store.flushDevState();

    const apres = demarrer("off", avant.dir);
    const b = new apres.domain.DomainService();
    b.registerDemoUsage((kind, id) => kind === "incident" && id === enService);
    const commsB = new apres.comms.SnapshotCommsStore().load();
    const ordersB = new apres.orders.InMemoryOrderRepository();
    await b.onApplicationBootstrap();

    const ids = b.listIncidents().map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining([cree.id, modifie, enService]));
    for (const id of autres) expect(ids).not.toContain(id);

    // Unités : celles qu'un incident conservé engage, et celle de l'opérateur.
    const gardees = engagees(b.listIncidents());
    for (const u of b.listUnits()) expect(gardees.has(u.id) || u.id === uniteOp).toBe(true);
    expect(b.listUnits().map((u) => u.id)).toContain(uniteOp);
    expect(b.listUnits().length).toBeLessThan(SEED_UNITS.length);

    // Hôpitaux : le référentiel entier ; la déclaration reste, le reste repart de zéro.
    const h = new Map(b.listHospitals().map((x) => [x.id, x]));
    expect(h.size).toBe(HOSPITALS_MA.length);
    expect(h.get(hDeclare)).toMatchObject({ occ: 12, reportedAt: expect.any(String) });
    expect(h.get(hTouche)).toMatchObject({ lits: 999, occ: 0, reaOcc: 0, staff: 0, amb: 0, heli: 0 });
    expect(h.get(hTouche)?.reportedAt).toBeUndefined();
    expect(sansChiffres(h.get(hIntact)!)).toBe(true);
    expect(h.get(hIntact)?.reportedAt).toBeUndefined();

    expect(b.listWards().map((w) => w.id)).toEqual([wardOp]);
    expect(b.listEquipment()).toEqual([]);
    expect(b.listShelters()).toEqual([]);
    expect(b.listMortuaryRegistry()).toEqual([]);
    expect(b.listFeed().some((f) => FEED_SEEDS.some((s) => s.txt === f.txt))).toBe(false);
    // Les sites mortuaires restants servent encore un incident conservé.
    const morguesEngagees = new Set(b.listIncidents().flatMap((i) => i.responders?.morgues ?? []));
    for (const site of b.listMorgues()) expect(morguesEngagees.has(site.id)).toBe(true);

    const messages = Object.values(commsB.messages).flat();
    expect(messages.map((x) => x.txt)).toEqual(["Message réel"]);
    expect(await ordersB.findAll()).toEqual([]);

    const lignes = retraits(apres);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatch(/incidents/);
    expect(lignes[0]).toMatch(/occupation de démonstration remise à zéro/);
    expect(lignes[0]).toMatch(/bons de travail/);
    expect(lignes[0]).toMatch(/messages d'exemple/);

    // Redémarrer encore : plus rien à retirer, plus de ligne.
    await apres.store.flushDevState();
    const encore = demarrer("off", avant.dir);
    const c = new encore.domain.DomainService();
    c.registerDemoUsage((kind, id) => kind === "incident" && id === enService);
    new encore.comms.SnapshotCommsStore().load();
    new encore.orders.InMemoryOrderRepository();
    await c.onApplicationBootstrap();
    expect(c.listIncidents().map((i) => i.id).sort()).toEqual([...ids].sort());
    expect(retraits(encore)).toEqual([]);
  });

  it("instantané antérieur au marqueur : le jeu est reconnu à son contenu, les chiffres d'un opérateur restent", async () => {
    const dir = mkdtempSync(join(tmpdir(), "argos-demo-legacy-"));
    const premier = demarrer("on", dir);
    // Une station neuve écrit son état tel que semé dès le démarrage.
    new premier.domain.DomainService();
    await premier.store.flushDevState();
    // Réécrit l'instantané comme une ancienne version l'aurait fait : aucun
    // marqueur hors incidents et unités, pas de date de déclaration.
    const file = join(dir, "domain.json");
    const snap = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown> & { hospitals: Hospital[] };
    const strip = <T extends { seeded?: boolean; reportedAt?: string }>(rows: T[]) => rows.map(({ seeded: _s, reportedAt: _r, ...r }) => r);
    for (const k of ["hospitals", "wards", "shelters", "morgues", "mortuaryRecords", "equipment"]) {
      snap[k] = strip(snap[k] as { seeded?: boolean }[]);
    }
    const snapAvant = structuredClone(snap.hospitals);
    const hOp = snap.hospitals[1];
    hOp.occ = hOp.lits - 1; // chiffres d'un opérateur, jamais datés
    delete snap.seedKeys;
    snap.seedVersion = 6;
    writeFileSync(file, JSON.stringify(snap), "utf8");

    const m = demarrer("off", dir);
    const svc = new m.domain.DomainService();
    await svc.onApplicationBootstrap();
    expect(svc.listIncidents()).toEqual([]);
    expect(svc.listWards()).toEqual([]);
    expect(svc.listEquipment()).toEqual([]);
    const h = svc.listHospitals();
    expect(h.find((x) => x.id === hOp.id)?.occ).toBe(hOp.lits - 1);
    expect(h.filter((x) => x.id !== hOp.id).every(sansChiffres)).toBe(true);
    expect(h.every((x) => x.reportedAt === undefined)).toBe(true);
    // Chaque établissement aux chiffres de démonstration non nuls, sauf celui de l'opérateur.
    const remis = snapAvant.filter((x) => x.id !== hOp.id && FIGURES.some((f) => x[f] !== 0)).length;
    expect(retraits(m)[0]).toMatch(new RegExp(`remise à zéro pour ${remis} hôpitaux`));
  });

  it("un état écrit sans démonstration n'est jamais « nettoyé » : une déclaration reste, même aux chiffres du jeu", async () => {
    const dir = mkdtempSync(join(tmpdir(), "argos-demo-off-"));
    const avant = demarrer("off", dir);
    const a = new avant.domain.DomainService();
    const ref = HOSPITALS_MA[0];
    a.updateHospital(ref.id, { occ: ref.occ, reaOcc: ref.reaOcc, staff: ref.staff, amb: ref.amb, heli: ref.heli });
    await avant.store.flushDevState();

    const apres = demarrer("off", dir);
    const b = new apres.domain.DomainService();
    await b.onApplicationBootstrap();
    expect(b.listHospitals().find((h) => h.id === ref.id)).toMatchObject({ occ: ref.occ, staff: ref.staff, reportedAt: expect.any(String) });
    expect(retraits(apres)).toEqual([]);
  });

  // --- montée de version du seed ------------------------------------------------

  it("montée de version : ce qu'un opérateur a modifié reste, seules les graines intactes suivent le code", async () => {
    const dir = mkdtempSync(join(tmpdir(), "argos-demo-bump-"));
    const avant = demarrer("on", dir);
    const a = new avant.domain.DomainService();
    const [hOp, hVieux] = a.listHospitals().map((h) => h.id);
    a.updateHospital(hOp, { occ: 7, staff: 40 });
    const [wOp, wVieux] = a.listWards();
    a.updateWard(wOp.hid, wOp.id, { nom: "Urgences — renommé" });
    const shelterOp = a.listShelters()[0].id;
    a.updateShelter(shelterOp, { occupants: 3 });
    // Pas le plus haut numéro : le prochain incident créé le reprendrait.
    const retire = [...SEED_INCIDENTS].sort((x, y) => x.id.localeCompare(y.id))[0].id;
    await a.deleteIncident(retire, "test");
    const cree = a.createIncident({ type: "incendie", titre: "Feu réel", region: "Casablanca-Settat", sev: "low", st: "open", x: 0, y: 0, ll: [-7.6, 33.6] });
    await avant.store.flushDevState();

    // L'instantané vient d'une version antérieure, dont deux graines intactes différaient.
    const file = join(dir, "domain.json");
    const snap = JSON.parse(readFileSync(file, "utf8"));
    snap.seedVersion = avant.domain.DOMAIN_SEED_VERSION - 1;
    snap.hospitals.find((h: Hospital) => h.id === hVieux).nom = "Ancien nom";
    snap.wards.find((w: { id: string }) => w.id === wVieux.id).nom = "Ancien service";
    writeFileSync(file, JSON.stringify(snap), "utf8");

    const apres = demarrer("on", dir);
    const b = new apres.domain.DomainService();
    const h = new Map(b.listHospitals().map((x) => [x.id, x]));
    expect(h.get(hOp)).toMatchObject({ occ: 7, staff: 40, reportedAt: expect.any(String) });
    expect(h.get(hOp)?.seeded).toBeUndefined();
    expect(h.get(hVieux)?.nom).toBe(HOSPITALS_MA.find((x) => x.id === hVieux)?.nom);
    const w = new Map(b.listWards().map((x) => [x.id, x]));
    expect(w.get(wOp.id)?.nom).toBe("Urgences — renommé");
    expect(w.get(wVieux.id)?.nom).toBe(wVieux.nom);
    expect(b.listShelters().find((s) => s.id === shelterOp)?.occupants).toBe(3);
    const ids = b.listIncidents().map((i) => i.id);
    expect(ids).toContain(cree.id);
    // Retiré par un opérateur : la montée de version ne le ramène pas.
    expect(ids).not.toContain(retire);
  });

  // --- dates des incidents et déclaration des hôpitaux ---------------------------

  it("un incident est daté à sa déclaration ; sa clôture aussi, et une réouverture retire la date", () => {
    const m = demarrer("off");
    const svc = new m.domain.DomainService();
    const inc = svc.createIncident({ type: "incendie", titre: "Feu", region: "Casablanca-Settat", sev: "low", st: "open", x: 0, y: 0, ll: [-7.6, 33.6] });
    expect(Date.parse(inc.createdAt!)).not.toBeNaN();
    expect(inc.closedAt).toBeUndefined();
    svc.updateIncident(inc.id, { st: "closed" });
    expect(Date.parse(inc.closedAt!)).not.toBeNaN();
    svc.updateIncident(inc.id, { st: "prog" });
    expect(inc.closedAt).toBeUndefined();
    expect(svc.stats().evolution.at(-1)).toMatchObject({ opened: 1 });
    expect(svc.stats().undated).toBe(0);
  });

  it("chaque unité semée déclare ses capacités, et une unité de départ modifiée les reçoit", async () => {
    expect(SEED_UNITS.filter((u) => !u.capabilities?.length)).toEqual([]);
    const avant = demarrer("on");
    const a = new avant.domain.DomainService();
    a.updateUnit("U8", { readiness: 60 });
    delete a.listUnits().find((u) => u.id === "U8")!.capabilities;
    const creee = a.createUnit({ nom: "Groupe NRBC Sud", ville: "Laâyoune", eff: 90, dispo: "ready", readiness: 80, x: 0, y: 0, ll: [-13.2, 27.1] });
    a.updateUnit(creee.id, { readiness: 81 });
    await avant.store.flushDevState();
    const b = new (demarrer("on", avant.dir).domain.DomainService)();
    expect(b.listUnits().find((u) => u.id === "U8")).toMatchObject({ readiness: 60, capabilities: ["nrbc", "medical"] });
    expect(b.listUnits().find((u) => u.id === creee.id)?.capabilities).toBeUndefined();
  });

  it("une unité de départ modifiée avant le corps le reçoit ; une unité créée sans corps n'en reçoit aucun", async () => {
    const avant = demarrer("on");
    const a = new avant.domain.DomainService();
    a.updateUnit("U12", { readiness: 70 });
    delete a.listUnits().find((u) => u.id === "U12")!.corps;
    const creee = a.createUnit({ nom: "Groupe Mobile Nord", ville: "Nador", eff: 60, dispo: "ready", readiness: 75, x: 0, y: 0, ll: [-2.93, 35.17] });
    const declaree = a.createUnit({ nom: "Brigade Côtière", ville: "Dakhla", eff: 40, dispo: "ready", readiness: 70, corps: "gr", x: 0, y: 0, ll: [-15.93, 23.7] });
    await avant.store.flushDevState();
    const b = new (demarrer("on", avant.dir).domain.DomainService)();
    expect(b.listUnits().find((u) => u.id === "U12")).toMatchObject({ readiness: 70, corps: "gr" });
    expect(b.listUnits().find((u) => u.id === creee.id)?.corps).toBeUndefined();
    expect(b.listUnits().find((u) => u.id === declaree.id)?.corps).toBe("gr");
  });

  it("un abri de départ modifié avant la typologie la reçoit, sauf si sa capacité a changé", async () => {
    const avant = demarrer("on");
    const a = new avant.domain.DomainService();
    for (const id of ["AB-02", "AB-06"]) {
      const s = a.findShelter(id)!;
      for (const k of ["kind", "building", "tents", "perTent", "province", "region"] as const) delete s[k];
    }
    a.updateShelter("AB-02", { occupants: 400 });
    a.updateShelter("AB-06", { capacity: 520 });
    await avant.store.flushDevState();
    const b = new (demarrer("on", avant.dir).domain.DomainService)();
    expect(b.listShelters().find((s) => s.id === "AB-02")).toMatchObject({ occupants: 400, kind: "dur", building: "ecole", province: "Al Haouz" });
    expect(b.listShelters().find((s) => s.id === "AB-06")?.kind).toBeUndefined();
  });

  it("une unité rejoint et quitte la fiche une seule fois ; un sous-incident retiré la laisse à l'opération", () => {
    const svc = new (demarrer("on").domain.DomainService)();
    const inc = svc.createIncident({ type: "flood", titre: "Crue", region: "Souss-Massa", sev: "low", st: "open", x: 0, y: 0, ll: [-9.6, 30.4], responders: { units: [], hospitals: ["H1"] } });
    svc.nameUnit(inc.id, "U1");
    svc.nameUnit(inc.id, "U1");
    expect(inc.responders).toEqual({ units: ["U1"], hospitals: ["H1"] });
    svc.addSubIncident(inc.id, { type: "road_cut", sev: "low", note: "RN1", responders: { units: ["U6"], hospitals: [] } });
    svc.nameUnit(inc.id, "U6");
    expect(inc.responders?.units).toEqual(["U1"]);
    svc.removeSubIncident(inc.id, inc.subIncidents![0].id);
    expect(inc.responders?.units).toEqual(["U1", "U6"]);
    svc.withdrawUnit(inc.id, "U6");
    expect(inc.responders?.units).toEqual(["U1"]);
  });

  it("le fil et les sous-incidents portent leur instant, et le fil d'une opération ne se vide pas", () => {
    const m = demarrer("off");
    const svc = new m.domain.DomainService();
    const inc = svc.createIncident({ type: "incendie", titre: "Feu", region: "Casablanca-Settat", sev: "low", st: "open", x: 0, y: 0, ll: [-7.6, 33.6] });
    svc.addSubIncident(inc.id, { type: "evacuation", sev: "low" });
    expect(Date.parse(inc.subIncidents![0].createdAt!)).not.toBeNaN();
    for (let n = 0; n < 40; n++) svc.pushFeed(`ailleurs ${n}`);
    expect(svc.listFeed()).toHaveLength(30);
    const fil = svc.listIncidentFeed(inc.id, 40);
    expect(fil.map((f) => f.txt)).toEqual([`Sous-incident rattaché à ${inc.id}`, `${inc.id} — Feu`]);
    for (const f of [...fil, ...svc.listFeed()]) expect(Date.parse(f.at!)).not.toBeNaN();
  });

  it("montée de version : les lignes de démonstration du fil, écrites sans jour, sont datées ; celles d'un opérateur restent", async () => {
    const dir = mkdtempSync(join(tmpdir(), "argos-demo-fil-"));
    const avant = demarrer("on", dir);
    new avant.domain.DomainService().pushFeed("Ligne d'un opérateur");
    await avant.store.flushDevState();
    const file = join(dir, "domain.json");
    const snap = JSON.parse(readFileSync(file, "utf8"));
    snap.seedVersion = 7;
    for (const f of snap.feed) { delete f.at; delete f.incidentId; }
    writeFileSync(file, JSON.stringify(snap), "utf8");

    const apres = demarrer("on", dir);
    const fil = new apres.domain.DomainService().listFeed();
    expect(fil).toHaveLength(FEED_SEEDS.length + 1);
    expect(fil.find((f) => f.txt === "Ligne d'un opérateur")?.at).toBeUndefined();
    for (const s of FEED_SEEDS) expect(Date.parse(fil.find((f) => f.txt === s.txt)!.at!)).not.toBeNaN();
  });

  it("un hôpital n'est « déclaré » qu'à la mise à jour de son occupation, de son effectif ou de sa flotte", () => {
    const m = demarrer("off");
    const svc = new m.domain.DomainService();
    const [h1, h2] = svc.listHospitals();
    svc.updateHospital(h1.id, { lits: h1.lits + 10 });
    expect(h1.reportedAt).toBeUndefined();
    svc.updateHospital(h2.id, { occ: 0, amb: 2 });
    expect(Date.parse(h2.reportedAt!)).not.toBeNaN();
    const stats = svc.stats().hospitals.find((x) => x.id === h2.id);
    expect(stats?.occPct).toBe(0);
    expect(svc.stats().hospitals.filter((x) => x.occPct !== null).map((x) => x.id)).toEqual([h2.id]);
  });

  // --- bons de travail -----------------------------------------------------------

  it("bons de travail : sans démonstration, les bons semés intacts partent et ceux d'un opérateur restent", async () => {
    const dir = mkdtempSync(join(tmpdir(), "argos-demo-orders-"));
    const avant = demarrer("on", dir);
    const repo = new avant.orders.InMemoryOrderRepository();
    const tous = await repo.findAll();
    expect(tous).toHaveLength(DEMO_ORDER_IDS.size);
    await repo.save({ ...tous[0], status: "approved", updatedAt: new Date().toISOString() });
    await avant.store.flushDevState();

    const apres = demarrer("off", dir);
    const restes = await new apres.orders.InMemoryOrderRepository().findAll();
    expect(restes.map((o) => o.id)).toEqual([tous[0].id]);
    apres.demoData.logDemoRemovals();
    expect(retraits(apres)[0]).toMatch(new RegExp(`${DEMO_ORDER_IDS.size - 1} bons de travail`));
  });
});
