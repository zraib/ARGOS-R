import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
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
