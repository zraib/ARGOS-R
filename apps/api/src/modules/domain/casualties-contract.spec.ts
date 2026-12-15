import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { tollOf } from "@/shared/casualties";
import { DomainService } from "@/modules/domain/domain.service";
import { CreateIncidentDto, UpdateIncidentDto } from "@/modules/domain/dto";

// ============================================================================
// Bilan d'une épidémie ou d'un incident NRBC — infectés, contaminés
//
// L'assistant de déclaration envoie ces deux compteurs quand le type d'incident
// ne fait pas de « blessés » au sens propre. Le contrat du serveur ne les
// connaissait pas : avec la validation stricte (`forbidNonWhitelisted`), la
// déclaration ENTIÈRE était refusée (400). Le contrat partagé avec l'écran a
// rendu l'écart visible ; ces tests le verrouillent.
// ============================================================================

const STRICT = { whitelist: true, forbidNonWhitelisted: true } as const;

const body = (casualties: object) => ({
  type: "epidemic",
  titre: "Foyer épidémique",
  region: "Rabat-Salé-Kénitra",
  x: 1,
  y: 1,
  ll: [-6.84, 34.02],
  sev: "medium",
  st: "open",
  casualties,
});

describe("bilan humain — compteurs d'épidémie et NRBC", () => {
  it("la validation stricte accepte infectés et contaminés à la déclaration", async () => {
    const dto = plainToInstance(CreateIncidentDto, body({ dead: 0, injured: 0, missing: 0, infected: 12, contaminated: 3 }));
    expect(await validate(dto, STRICT)).toEqual([]);
  });

  it("…et à la correction d'un bilan", async () => {
    const dto = plainToInstance(UpdateIncidentDto, { casualties: { dead: 1, injured: 0, missing: 0, infected: 40 } });
    expect(await validate(dto, STRICT)).toEqual([]);
  });

  it("refuse toujours un compteur négatif ou un champ inconnu", async () => {
    const negatif = plainToInstance(CreateIncidentDto, body({ dead: 0, injured: 0, missing: 0, infected: -1 }));
    expect(await validate(negatif, STRICT)).not.toEqual([]);
    const inconnu = plainToInstance(CreateIncidentDto, body({ dead: 0, injured: 0, missing: 0, survivors: 5 }));
    expect(await validate(inconnu, STRICT)).not.toEqual([]);
  });

  it("le serveur garde les infectés à la création et à la correction", () => {
    const d = new DomainService();
    const inc = d.createIncident({
      type: "epidemic",
      titre: "Foyer épidémique",
      region: "Rabat-Salé-Kénitra",
      sev: "medium",
      st: "open",
      x: 1,
      y: 1,
      ll: [-6.84, 34.02],
      casualties: { dead: 0, injured: 0, missing: 0, infected: 12 },
    });
    expect(d.listIncidents().find((i) => i.id === inc.id)?.casualties?.infected).toBe(12);

    const corrige = d.updateIncident(inc.id, { casualties: { dead: 1, injured: 0, missing: 0, infected: 30 } });
    expect(corrige?.casualties).toMatchObject({ dead: 1, infected: 30 });
  });
});

// ============================================================================
// Le bilan du tableau de bord (`GET /dashboard/stats`)
//
// Il venait d'une constante de démonstration (42 décès, 318 blessés…) : un
// poste réel affichait ces chiffres sans le moindre incident. Il est la somme
// des bilans des incidents non archivés.
// ============================================================================

describe("bilan du tableau de bord — compté sur les incidents", () => {
  // Lu par `tollOf` : les « blessés » d'une épidémie ou d'un incident chimique
  // sont des infectés ou des contaminés, pas des blessés de plus.
  const somme = (d: DomainService, k: "dead" | "injured" | "infected" | "contaminated" | "missing") =>
    d.listIncidents().filter((i) => !i.archived).reduce((s, i) => s + tollOf(i.type, i.casualties)[k], 0);

  it("additionne les bilans des incidents en cours", () => {
    const d = new DomainService();
    const c = d.stats().casualties;
    expect(c.dead).toBe(somme(d, "dead"));
    expect(c.injured).toBe(somme(d, "injured"));
    expect(c.infected).toBe(somme(d, "infected"));
    expect(c.contaminated).toBe(somme(d, "contaminated"));
    expect(c.missing).toBe(somme(d, "missing"));
  });

  it("suit une déclaration, et oublie un incident archivé", () => {
    const d = new DomainService();
    const avant = d.stats().casualties;
    const inc = d.createIncident({
      type: "epidemic", titre: "Foyer", region: "Rabat-Salé-Kénitra", sev: "medium", st: "open", x: 1, y: 1, ll: [-6.84, 34.02],
      casualties: { dead: 2, injured: 0, missing: 0, infected: 12 },
    });
    expect(d.stats().casualties).toMatchObject({ dead: avant.dead + 2, infected: (avant.infected ?? 0) + 12 });
    d.updateIncident(inc.id, { archived: true });
    expect(d.stats().casualties).toMatchObject({ dead: avant.dead, infected: avant.infected ?? 0 });
  });
});
