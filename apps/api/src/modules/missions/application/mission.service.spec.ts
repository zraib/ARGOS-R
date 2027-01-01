import { MissionService } from "@/modules/missions/application/mission.service";
import { InMemoryMissionRepository } from "@/modules/missions/infrastructure/in-memory-mission.repository";
import { SequentialMissionIdGenerator } from "@/modules/missions/infrastructure/sequential-mission-id.generator";
import type { UnitPosts } from "@/modules/missions/ports/unit-posts.port";
import type { MissionActor, MissionPayload, MissionSnapshot } from "@/modules/missions/domain/mission";
import type { Clock } from "@/modules/missions/ports/clock.port";
import type { MissionEvent, MissionEventPublisher } from "@/modules/missions/ports/mission-events.port";

// ============================================================================
// ARGOS — la boucle fermée, vérifiée geste par geste
//
// Ce que ces tests protègent : la promesse « aucune action sans réponse ».
// Si la poignée de main peut être contournée — si n'importe qui peut accepter
// à la place du destinataire, si un refus peut passer sans motif, si un jalon
// peut être franchi avant acceptation — alors l'état affiché à l'état-major
// ne prouve plus rien. C'est exactement ce qui est testé ici.
// ============================================================================

/** Horloge figée : les horodatages deviennent vérifiables au caractère près. */
class FrozenClock implements Clock {
  constructor(private t = new Date("2026-08-30T09:00:00.000Z")) {}
  now(): Date {
    return this.t;
  }
  shortLabel(): string {
    return "09:00";
  }
  advance(minutes: number): void {
    this.t = new Date(this.t.getTime() + minutes * 60_000);
  }
}

/** Publieur espion : on vérifie ce que le service annonce, pas ce qu'il en fait. */
class SpyPublisher implements MissionEventPublisher {
  readonly events: MissionEvent[] = [];
  async publish(e: MissionEvent): Promise<void> {
    this.events.push(e);
  }
}

/** Des unités de papier : U2 et U5 peuvent refuser ; `M…` sont militaires, un ordre les oblige. */
class PaperUnits implements UnitPosts {
  /** Les fiches d'incident qui nomment une unité. */
  readonly sheets = new Map<string, string[]>();
  isBound(unitId: string): boolean {
    return unitId.startsWith("M");
  }
  /** Les unités que personne ne tient dans IRIS. */
  readonly silent = new Set<string>();
  answers(unitId: string): boolean {
    return !this.silent.has(unitId);
  }
  nameOf(unitId: string): string {
    return unitId;
  }
  /** Les incidents qu'aucun PC FAR ne conduit. */
  readonly unled = new Set<string>();
  authorityOf(_unitId: string, incidentId: string): string {
    return this.unled.has(incidentId) ? "place_arme" : "far_chef";
  }
  namedOn(unitId: string): string[] {
    return this.sheets.get(unitId) ?? [];
  }
  withdraw(unitId: string, incidentId: string): void {
    this.sheets.set(unitId, this.namedOn(unitId).filter((id) => id !== incidentId));
  }
}

const CHEF_PCT: MissionActor = { userId: "c.pct_chef", role: "pct_chef" };
const RESP_U2: MissionActor = { userId: "r.u2", role: "resp_unit", entity: "U2" };
const RESP_U5: MissionActor = { userId: "r.u5", role: "resp_unit", entity: "U5" };

const ORDER_PAYLOAD: MissionPayload = { kind: "order", unitId: "U2", etaMin: 34 };

function build() {
  const repo = new InMemoryMissionRepository();
  // Le dépôt in-memory relit l'instantané de dev : on repart d'une ardoise
  // propre pour que les tests ne dépendent pas d'une exécution précédente.
  (repo as unknown as { missions: unknown[] }).missions = [];
  const clock = new FrozenClock();
  const events = new SpyPublisher();
  const units = new PaperUnits();
  const service = new MissionService(repo, clock, new SequentialMissionIdGenerator(repo), events, units);
  return { service, repo, clock, events, units };
}

/** Émet un ordre du chef du PCT → responsable de l'unité U2. */
async function issueOrder(service: MissionService) {
  return service.issue(
    {
      incidentId: "INC-2613",
      label: "1er GI — renfort sur zone",
      from: { role: "pct_chef", userId: "c.pct_chef" },
      to: { role: "resp_unit", entity: "U2" },
      payload: ORDER_PAYLOAD,
    },
    "c.pct_chef",
  );
}

describe("MissionService — le cycle nominal", () => {
  it("émet une boucle ouverte, numérotée et ancrée à son incident", async () => {
    const { service } = build();
    const m = await issueOrder(service);
    expect(m.id).toBe("M-0001");
    expect(m.state).toBe("issued");
    expect(m.incidentId).toBe("INC-2613");
    expect(m.milestones).toEqual([]);
  });

  it("déroule accepté → en route → sur zone → terminé", async () => {
    const { service, clock } = build();
    const { id } = await issueOrder(service);

    expect((await service.accept(id, RESP_U2)).state).toBe("accepted");
    clock.advance(3);
    // Le premier jalon fait passer en exécution : l'état découle du terrain.
    const enRoute = await service.milestone(id, RESP_U2, "en_route");
    expect(enRoute.state).toBe("in_progress");
    expect(enRoute.milestones.map((x) => x.key)).toEqual(["en_route"]);

    clock.advance(20);
    const onSite = await service.milestone(id, RESP_U2, "on_site");
    expect(onSite.milestones.map((x) => x.key)).toEqual(["en_route", "on_site"]);
    expect(onSite.state).toBe("in_progress");

    const done = await service.complete(id, RESP_U2);
    expect(done.state).toBe("completed");
    // Les jalons portent l'auteur et l'heure : la trace est exploitable.
    expect(done.milestones[0].by).toBe("r.u2");
    expect(done.milestones[0].at).toBe("2026-08-30T09:03:00.000Z");
  });

  it("note l'heure de l'acceptation, qui mesure le délai d'intervention", async () => {
    const { service, clock } = build();
    const { id, acceptedAt } = await issueOrder(service);
    expect(acceptedAt).toBeUndefined();
    clock.advance(4);
    const accepted = await service.accept(id, RESP_U2);
    expect(accepted.acceptedAt).toBe("2026-08-30T09:04:00.000Z");
    clock.advance(10);
    expect((await service.milestone(id, RESP_U2, "en_route")).acceptedAt).toBe("2026-08-30T09:04:00.000Z");
  });

  it("prévient les modules inscrits de chaque transition ; un abonné qui échoue ne fait pas échouer le geste", async () => {
    const { service, events } = build();
    const seen: string[] = [];
    service.observe(() => {
      throw new Error("abonné en panne");
    });
    service.observe(async (e) => {
      seen.push(`${e.type}:${e.actor ?? ""}`);
    });
    const { id } = await issueOrder(service);
    const declined = await service.decline(id, RESP_U2, "Unité en maintenance");
    expect(declined.state).toBe("declined");
    expect(seen).toEqual(["mission.issued:c.pct_chef", "mission.declined:r.u2"]);
    // Le diffuseur reçoit toujours les événements, avant les abonnés.
    expect(events.events.map((e) => e.type)).toEqual(["mission.issued", "mission.declined"]);
  });

  it("numérote les missions en séquence continue", async () => {
    const { service } = build();
    for (const id of ["M-0001", "M-0002"]) await service.cancel((await issueOrder(service)).id, CHEF_PCT, `${id} reprise`);
    expect((await issueOrder(service)).id).toBe("M-0003");
  });
});

describe("MissionService — la poignée de main ne se contourne pas", () => {
  it("un tiers ne peut PAS accepter à la place du destinataire", async () => {
    const { service } = build();
    const { id } = await issueOrder(service);
    // U5 est un responsable d'unité légitime — mais pas CELUI de la mission.
    await expect(service.accept(id, RESP_U5)).rejects.toThrow(/destinataire/i);
  });

  it("l'émetteur lui-même ne peut pas accepter sa propre demande", async () => {
    const { service } = build();
    const { id } = await issueOrder(service);
    await expect(service.accept(id, CHEF_PCT)).rejects.toThrow(/destinataire/i);
  });

  it("celui qui a donné l'ordre annule — le destinataire ne le peut pas", async () => {
    const { service } = build();
    const { id } = await issueOrder(service);
    await expect(service.cancel(id, RESP_U2, "plus nécessaire")).rejects.toThrow(/celui qui a émis/i);
    const cancelled = await service.cancel(id, CHEF_PCT, "incident clos");
    expect(cancelled.state).toBe("cancelled");
    expect(cancelled.reason).toBe("incident clos");
  });

  it("un refus SANS motif est rejeté — le motif est ce qui rend le refus exploitable", async () => {
    const { service } = build();
    const { id } = await issueOrder(service);
    await expect(service.decline(id, RESP_U2, "   ")).rejects.toThrow(/motif/i);
    const declined = await service.decline(id, RESP_U2, "Unité déjà engagée sur INC-2607");
    expect(declined.state).toBe("declined");
    expect(declined.reason).toBe("Unité déjà engagée sur INC-2607");
  });
});

describe("MissionService — la machine d'états tient", () => {
  it("refuse un jalon avant acceptation", async () => {
    const { service } = build();
    const { id } = await issueOrder(service);
    await expect(service.milestone(id, RESP_U2, "en_route")).rejects.toThrow(/acceptée/i);
  });

  it("refuse le même jalon deux fois", async () => {
    const { service } = build();
    const { id } = await issueOrder(service);
    await service.accept(id, RESP_U2);
    await service.milestone(id, RESP_U2, "en_route");
    await expect(service.milestone(id, RESP_U2, "en_route")).rejects.toThrow(/déjà franchi/i);
  });

  it("une boucle close ne rouvre pas", async () => {
    const { service } = build();
    const { id } = await issueOrder(service);
    await service.decline(id, RESP_U2, "indisponible");
    await expect(service.accept(id, RESP_U2)).rejects.toThrow(/close/i);
    await expect(service.cancel(id, CHEF_PCT, "trop tard")).rejects.toThrow(/close/i);
  });

  it("une mission inconnue lève une erreur nommée", async () => {
    const { service } = build();
    await expect(service.accept("M-9999", RESP_U2)).rejects.toThrow(/introuvable/i);
  });
});

describe("MissionService — les corbeilles alimentent les écrans", () => {
  it("l'inbox ne montre au destinataire QUE ce qui attend son geste", async () => {
    const { service } = build();
    await issueOrder(service);
    // Une seconde mission, pour une autre unité.
    await service.issue({
      incidentId: "INC-2613",
      label: "5e BS — appui",
      from: { role: "pct_chef", userId: "c.pct_chef" },
      to: { role: "resp_unit", entity: "U5" },
      payload: { kind: "order", unitId: "U5" },
    });

    const forU2 = await service.inbox(RESP_U2);
    expect(forU2).toHaveLength(1);
    expect(forU2[0].payload).toMatchObject({ unitId: "U2" });

    const forU5 = await service.inbox(RESP_U5);
    expect(forU5.map((m) => m.id)).toEqual(["M-0002"]);
  });

  it("une boucle close sort de l'inbox", async () => {
    const { service } = build();
    const { id } = await issueOrder(service);
    expect(await service.inbox(RESP_U2)).toHaveLength(1);
    await service.accept(id, RESP_U2);
    expect(await service.inbox(RESP_U2)).toHaveLength(1); // acceptée = toujours ouverte
    await service.complete(id, RESP_U2);
    expect(await service.inbox(RESP_U2)).toHaveLength(0);
  });

  it("l'outbox suit ce que l'émetteur a demandé", async () => {
    const { service } = build();
    await issueOrder(service);
    const mine = await service.outbox(CHEF_PCT);
    expect(mine).toHaveLength(1);
    expect(await service.outbox(RESP_U2)).toHaveLength(0);
  });
});

describe("MissionService — cascade de suppression d'incident (lot G2)", () => {
  it("annule les boucles ouvertes de l'incident, et d'aucun autre", async () => {
    const { service } = build();
    await issueOrder(service);
    await service.issue({
      incidentId: "INC-2607",
      label: "Autre incident",
      from: { role: "pct_chef", userId: "c.pct_chef" },
      to: { role: "resp_unit", entity: "U5" },
      payload: { kind: "order", unitId: "U5" },
    });

    const n = await service.cancelAllForIncident("INC-2613", "incident supprimé", "s.admin");
    expect(n).toBe(1);
    expect((await service.list({ incidentId: "INC-2613" }))[0].state).toBe("cancelled");
    expect((await service.list({ incidentId: "INC-2607" }))[0].state).toBe("issued");
  });

  it("la purge retire définitivement les missions de l'incident", async () => {
    const { service } = build();
    await issueOrder(service);
    expect(await service.purgeIncident("INC-2613")).toBe(1);
    expect(await service.list({ incidentId: "INC-2613" })).toHaveLength(0);
  });
});

describe("MissionService — ce que le service annonce", () => {
  it("publie un événement par transition, avec l'état précédent et l'auteur", async () => {
    const { service, events } = build();
    const { id } = await issueOrder(service);
    await service.accept(id, RESP_U2);
    await service.milestone(id, RESP_U2, "en_route");

    expect(events.events.map((e) => e.type)).toEqual([
      "mission.issued",
      "mission.accepted",
      "mission.milestone",
    ]);
    expect(events.events[1].from).toBe("issued");
    expect(events.events[1].actor).toBe("r.u2");
  });

  it("persiste AVANT de publier : un abonné ne voit jamais un effet non enregistré", async () => {
    const { repo, clock } = build();
    const seen: string[] = [];
    const publisher: MissionEventPublisher = {
      async publish(e) {
        // Au moment de la diffusion, la mission doit déjà être en dépôt.
        seen.push((await repo.findById(e.mission.id))?.state ?? "ABSENTE");
      },
    };
    const service = new MissionService(repo, clock, new SequentialMissionIdGenerator(repo), publisher, new PaperUnits());
    const { id } = await issueOrder(service);
    await service.accept(id, RESP_U2);
    expect(seen).toEqual(["issued", "accepted"]);
  });
});

describe("MissionService — la charge utile est vérifiée selon sa nature", () => {
  const base = {
    incidentId: "INC-2613",
    label: "Demande",
    from: { role: "pct_chef", userId: "c.pct_chef" },
    to: { role: "resp_unit", entity: "U2" },
  };
  const issue = (payload: unknown) => build().service.issue({ ...base, payload: payload as MissionPayload }, "c.pct_chef");

  it("un ordre sans unité, une demande sans urgence, une nature inconnue sont refusés", async () => {
    await expect(issue({ kind: "order" })).rejects.toThrow(/unité/);
    await expect(issue({ kind: "resource_request", capability: "eau" })).rejects.toThrow(/urgence/);
    // Les blessés s'évacuent par leur fiche de tri, pas par une mission (ADR 0048).
    await expect(issue({ kind: "transfer", subject: "casualty", toEntity: "H2" })).rejects.toThrow(/Nature de mission inconnue/);
  });

  it("une charge valide est gardée sans les champs d'une autre nature", async () => {
    const m = await issue({ kind: "resource_request", capability: " eau ", urgency: "high", unitId: "U9", subject: "body" });
    expect(m.payload).toEqual({ kind: "resource_request", capability: "eau", urgency: "high" });
  });
});

// --- Un ordre militaire ne se refuse pas (réponses 56, 58 et 59, ADR 0046) ---

const COIA: MissionActor = { userId: "a.berrami", role: "coia" };
const CHEF_FAR: MissionActor = { userId: "t.mansouri", role: "far_chef" };
const RELEVE_FAR: MissionActor = { userId: "b.haddad", role: "far_operations" };
const PCO: MissionActor = { userId: "o.chraibi", role: "pco_operations" };
const RESP_M1: MissionActor = { userId: "r.m1", role: "resp_unit", entity: "M1" };

const affecte = (service: MissionService, by: MissionActor, incidentId: string, unitId = "M1", reaches?: (id: string) => boolean) =>
  service.issue(
    { incidentId, label: `${unitId} — renfort`, from: { role: by.role, userId: by.userId }, to: { role: "resp_unit", entity: unitId }, payload: { kind: "order", unitId } },
    by.userId,
    reaches,
  );

const gestes = (service: MissionService, m: MissionSnapshot, who: MissionActor, context: { reaches: boolean; employs: boolean }) => service.viewFor(m, who, context).gestures;

describe("MissionService — une unité que personne ne tient dans IRIS répond à la radio (ADR 0096)", () => {
  const voit = { reaches: true, employs: false };
  const emploie = { reaches: true, employs: true };

  it("le PC qui a donné l'ordre note ce qu'elle dit, pas à pas, jusqu'à la fin", async () => {
    const { service, clock, events, units } = build();
    units.silent.add("M1");
    const ordre = await affecte(service, CHEF_FAR, "INC-1");
    expect(service.viewFor(ordre, CHEF_FAR, voit)).toMatchObject({ gestures: ["cancel", "take", "relay"], nextAnswer: "accepted" });
    clock.advance(4);
    const recu = await service.relay(ordre.id, CHEF_FAR, "accepted", false);
    expect(recu).toMatchObject({ state: "accepted", acceptedAt: "2026-08-30T09:04:00.000Z", radio: [{ step: "accepted", by: "t.mansouri" }] });
    expect(events.events.at(-1)).toMatchObject({ type: "mission.accepted", radio: true, actor: "t.mansouri" });
    // Un second poste qui note la même réponse n'en fait pas avancer une autre.
    await expect(service.relay(ordre.id, RELEVE_FAR, "accepted", false)).rejects.toThrow(/plus attendue/);
    const parti = await service.relay(ordre.id, RELEVE_FAR, "en_route", false);
    expect(parti).toMatchObject({ state: "in_progress", milestones: [{ key: "en_route", by: RELEVE_FAR.userId }] });
    // « Sur zone » : le PC tactique n'a pas deux boutons pour un même fait, il confirme l'arrivée.
    expect(gestes(service, parti, CHEF_PCT, emploie)).toEqual(["confirm_arrival"]);
    const arrive = await service.confirmArrival(ordre.id, "c.pct_chef");
    // Rendre l'unité revient à qui l'a affectée.
    expect(gestes(service, arrive, CHEF_PCT, emploie)).toEqual([]);
    await expect(service.relay(ordre.id, CHEF_PCT, "completed", true)).rejects.toThrow(/niveau au-dessus/);
    expect(service.viewFor(arrive, CHEF_FAR, voit).nextAnswer).toBe("completed");
    expect(await service.relay(ordre.id, CHEF_FAR, "completed", false)).toMatchObject({ state: "completed" });
    await expect(service.relay(ordre.id, CHEF_FAR, "completed", false)).rejects.toThrow(/close/);
  });

  it("le PC tactique note la réponse à sa tâche : reçue, puis faite", async () => {
    const { service, units } = build();
    units.silent.add("M1");
    const tache = await service.issue({ incidentId: "INC-1", label: "Déblayer", from: { role: "pct_chef", userId: "c.pct_chef" }, to: { role: "resp_unit", entity: "M1" }, payload: { kind: "task", unitId: "M1" } });
    const equipe: MissionActor = { userId: "z.lahlou", role: "pct_operations" };
    expect(service.viewFor(tache, equipe, emploie)).toMatchObject({ gestures: ["cancel", "relay"], nextAnswer: "accepted" });
    await service.relay(tache.id, equipe, "accepted", true);
    expect(await service.relay(tache.id, equipe, "completed", true)).toMatchObject({ state: "completed", radio: [{ step: "accepted" }, { step: "completed" }] });
  });

  it("un responsable en service répond lui-même : personne ne parle à sa place", async () => {
    const { service } = build();
    const ordre = await affecte(service, CHEF_FAR, "INC-1");
    expect(gestes(service, ordre, CHEF_FAR, voit)).toEqual(["cancel", "take"]);
    await expect(service.relay(ordre.id, CHEF_FAR, "accepted", false)).rejects.toThrow(/c'est à lui de répondre/);
  });

  it("un poste étranger à l'ordre ne note rien", async () => {
    const { service, units } = build();
    units.silent.add("M1");
    const ordre = await affecte(service, CHEF_FAR, "INC-1");
    await expect(service.relay(ordre.id, { userId: "x", role: "pco_operations" }, "accepted", false)).rejects.toThrow(/niveau au-dessus/);
    expect(gestes(service, ordre, CHEF_FAR, { reaches: false, employs: false })).toEqual(["cancel", "take"]);
  });
});

describe("MissionService — un ordre militaire ne se refuse pas, il se discute", () => {
  it("l'unité militaire ne refuse pas : elle signale un empêchement, et l'ordre tient", async () => {
    const { service, events } = build();
    const { id, binding } = await affecte(service, CHEF_FAR, "INC-1");
    expect(binding).toBe(true);
    await expect(service.decline(id, RESP_M1, "non")).rejects.toThrow(/ne se refuse pas/);
    await expect(service.impede(id, RESP_M1, "  ")).rejects.toThrow(/motif/);
    await expect(service.impede(id, CHEF_FAR, "x")).rejects.toThrow(/destinataire/);
    const m = await service.impede(id, RESP_M1, "Deux porteurs en panne");
    expect(m).toMatchObject({ state: "issued", impediments: [{ reason: "Deux porteurs en panne", by: "r.m1" }] });
    await expect(service.impede(id, RESP_M1, "encore")).rejects.toThrow(/attend déjà/);
    expect(events.events.at(-1)?.type).toBe("mission.impeded");
  });

  it("celui qui l'a affectée tranche : la relève de son poste ou un niveau au-dessus aussi, le PC tactique jamais", async () => {
    const { service } = build();
    const { id } = await affecte(service, CHEF_FAR, "INC-1");
    await expect(service.decide(id, CHEF_FAR, "released")).rejects.toThrow(/Aucun empêchement/);
    await service.impede(id, RESP_M1, "Route coupée");
    await expect(service.decide(id, CHEF_PCT, "released")).rejects.toThrow(/niveau au-dessus/);
    await expect(service.decide(id, PCO, "released")).rejects.toThrow(/niveau au-dessus/);
    await expect(service.decide(id, RELEVE_FAR, "maintained", " ")).rejects.toThrow(/consigne/);
    const tenu = await service.decide(id, RELEVE_FAR, "maintained", "Passez par Asni");
    expect(tenu.state).toBe("issued");
    expect(tenu.impediments?.[0].decision).toMatchObject({ verdict: "maintained", note: "Passez par Asni", by: "b.haddad" });
    // Un nouvel empêchement s'ajoute, le premier reste au dossier.
    await service.impede(id, RESP_M1, "Asni coupée aussi");
    const releve = await service.decide(id, COIA, "released");
    expect(releve).toMatchObject({ state: "cancelled", reason: "Asni coupée aussi" });
    expect(releve.impediments).toHaveLength(2);
  });

  it("l'unité qui reprend l'exécution lève son empêchement", async () => {
    const { service } = build();
    const { id } = await affecte(service, CHEF_FAR, "INC-1");
    await service.impede(id, RESP_M1, "Panne");
    expect((await service.accept(id, RESP_M1)).impediments?.[0].decision).toMatchObject({ verdict: "lifted", by: "r.m1" });
    await expect(service.decide(id, CHEF_FAR, "released")).rejects.toThrow(/Aucun empêchement/);
  });

  it("le PC tactique confirme l'arrivée une fois l'ordre accusé, une seule fois", async () => {
    const { service, clock } = build();
    const { id } = await affecte(service, CHEF_FAR, "INC-1");
    await expect(service.confirmArrival(id, "m.kettani")).rejects.toThrow(/accusé réception/);
    await service.accept(id, RESP_M1);
    clock.advance(30);
    const m = await service.confirmArrival(id, "m.kettani");
    expect(m).toMatchObject({ state: "in_progress", arrival: { by: "m.kettani", at: "2026-08-30T09:30:00.000Z" }, milestones: [{ key: "on_site", by: "m.kettani" }] });
    await expect(service.confirmArrival(id, "m.kettani")).rejects.toThrow(/déjà confirmée/);
  });

  it("dit à chacun ce qu'il peut faire, et rien d'autre", async () => {
    const { service } = build();
    const voit = { reaches: true, employs: false };
    const ordre = await affecte(service, CHEF_FAR, "INC-1");
    expect(gestes(service, ordre, RESP_M1, voit)).toEqual(["accept", "impede"]);
    expect(gestes(service, ordre, CHEF_FAR, voit)).toEqual(["cancel", "take"]);
    expect(gestes(service, ordre, CHEF_PCT, { reaches: true, employs: true })).toEqual([]);
    expect(gestes(service, ordre, RELEVE_FAR, { reaches: false, employs: false })).toEqual([]);
    const bloque = await service.impede(ordre.id, RESP_M1, "Panne");
    expect(gestes(service, bloque, RELEVE_FAR, voit)).toEqual(["decide", "cancel", "take"]);
    const parti = await service.accept(ordre.id, RESP_M1);
    expect(gestes(service, parti, CHEF_PCT, { reaches: true, employs: true })).toEqual(["confirm_arrival"]);
    // Une unité civile, elle, peut refuser.
    expect(gestes(service, await affecte(service, PCO, "INC-1", "U7"), { userId: "x", role: "resp_unit", entity: "U7" }, voit)).toEqual(["accept", "decline"]);
  });
});

describe("MissionService — une unité, un incident : qui l'emporte", () => {
  it("le COIA reprend l'unité du PC FAR : elle change d'incident, et l'ordre remplacé dit pour lequel", async () => {
    const { service, events, units } = build();
    const premier = await affecte(service, CHEF_FAR, "INC-1");
    units.sheets.set("M1", ["INC-1", "INC-3"]);
    const second = await affecte(service, COIA, "INC-2");
    expect(second.state).toBe("issued");
    expect(await service.byId(premier.id)).toMatchObject({ state: "cancelled", reason: "M1 change d'incident : INC-2." });
    expect(events.events.find((e) => e.type === "mission.cancelled")).toMatchObject({ reassignedTo: "INC-2", actor: "a.berrami" });
    expect(units.namedOn("M1")).toEqual([]);
  });

  it("le PC FAR ne reprend pas une unité affectée par le COIA, ni une unité hors de sa portée ; rien n'a bougé", async () => {
    const { service } = build();
    const { id } = await affecte(service, COIA, "INC-1");
    await expect(affecte(service, CHEF_FAR, "INC-2")).rejects.toThrow(/niveau au-dessus/);
    await expect(affecte(service, CHEF_FAR, "INC-2", "M1", (i) => i === "INC-2")).rejects.toThrow(/hors de votre portée/);
    await expect(affecte(service, COIA, "INC-1")).rejects.toThrow(/déjà affectée/);
    expect((await service.byId(id)).state).toBe("issued");
    expect(await service.list({ kind: "order" })).toHaveLength(1);
  });

  it("nommée par une fiche sans ordre, l'unité est à la Place d'Armes tant qu'aucun PC FAR ne conduit l'incident", async () => {
    const { service, units } = build();
    const PLACE: MissionActor = { userId: "p.casa", role: "place_arme" };
    units.sheets.set("M1", ["INC-3"]);
    await expect(affecte(service, PLACE, "INC-1")).rejects.toThrow(/niveau au-dessus/);
    expect(units.namedOn("M1")).toEqual(["INC-3"]);
    units.unled.add("INC-3");
    expect((await affecte(service, PLACE, "INC-1")).state).toBe("issued");
    expect(units.namedOn("M1")).toEqual([]);
  });

  it("l'affectation finie emporte les tâches de l'unité sur cet incident", async () => {
    const { service } = build();
    const { id } = await affecte(service, CHEF_FAR, "INC-1");
    const tache = await service.issue({ incidentId: "INC-1", label: "Déblaiement", from: { role: "pct_chef", userId: "c.pct_chef" }, to: { role: "resp_unit", entity: "M1" }, payload: { kind: "task", unitId: "M1" } });
    await service.cancel(id, CHEF_FAR, "Mission remplie");
    expect(await service.byId(tache.id)).toMatchObject({ state: "cancelled", reason: `Affectation ${id} terminée.` });
  });
});
