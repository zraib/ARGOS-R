import { describe, expect, it } from "vitest";
import { fromLocalInput, isAnonymous, missingFields, namedAs, personName, toLocalInput, victimBody, victimDraftOf, victimPatch, victimsOf, whenShort } from "@/lib/victims";
import type { IncidentVictim, MortuaryRecord } from "@/lib/types";

const v = (id: string, extra: Partial<IncidentVictim> = {}): IncidentVictim => ({
  id, incidentId: "INC-1", kind: "dead", sex: "unknown", createdAt: `2026-09-15T0${id.length}:00:00Z`, updatedAt: "", by: "x", ...extra,
});

describe("bilan des victimes — lectures d'écran", () => {
  it("nomme ce qui est connu, dit ce qui ne l'est pas", () => {
    expect(personName({ lastName: "Alaoui", firstName: "Karim" })).toBe("Alaoui Karim");
    expect(personName({ firstName: " Sara " })).toBe("Sara");
    expect(personName({})).toBeNull();
    expect(isAnonymous({ cni: "AB1" })).toBe(false);
    expect(isAnonymous({ sex: "m", age: 40 })).toBe(true);
    expect(whenShort("2026-09-15T06:30:00Z")).toMatch(/^15 sept\.\D+\d{2}:\d{2}$/);
    expect(whenShort(undefined)).toBeNull();
    expect(whenShort("n'importe quoi")).toBeNull();
  });

  it("fait l'aller-retour entre un instant ISO et un champ datetime-local", () => {
    const iso = "2026-09-15T06:30:00.000Z";
    const local = toLocalInput(iso);
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(fromLocalInput(local)).toBe(iso);
    expect(fromLocalInput("")).toBeUndefined();
    expect(toLocalInput(undefined)).toBe("");
  });

  it("classe les décédés affectés en premier et liste ce que la morgue doit encore confirmer", () => {
    const liste = [v("a"), v("bb", { recordId: "DVI-9" }), v("ccc", { kind: "injured" })];
    expect(victimsOf(liste, "dead").map((x) => x.id)).toEqual(["bb", "a"]);
    expect(victimsOf(liste, "injured")).toHaveLength(1);
    const rec = { id: "r", mid: "M1", reference: "R", status: "in_progress", samples: [], admittedAt: "", updatedAt: "", lastName: "X", sex: "m" } as MortuaryRecord;
    expect(missingFields(rec)).toEqual(["cni", "age", "deathAt", "method"]);
    expect(missingFields({ ...rec, cni: "A", age: 3, deathAt: "2026-09-15T00:00:00Z", idMethod: "dna" })).toEqual([]);
  });
});

describe("nom réservé (ADR 0044)", () => {
  const words = { reserved: "Nom réservé", unidentified: "Non identifiée" };
  it("un nom que le compte ne lit pas n'est ni montré ni dit inconnu", () => {
    expect(namedAs({ namesHidden: true }, words)).toBe("Nom réservé");
    expect(isAnonymous({ namesHidden: true })).toBe(false);
    expect(namedAs({ lastName: "Aït Ali", firstName: "Hamid" }, words)).toBe("Aït Ali Hamid");
    expect(namedAs({}, words)).toBe("Non identifiée");
  });
  it("un corps que personne n'a identifié reste non identifié", () => {
    expect(namedAs({ namesHidden: true, status: "unidentified" }, words)).toBe("Non identifiée");
    expect(namedAs({ namesHidden: true, status: "in_progress" }, words)).toBe("Nom réservé");
  });
});

describe("une personne du bilan — ce qui part au serveur", () => {
  it("une fiche relue telle quelle n'envoie rien", () => {
    const connue = v("VIC-1", { lastName: "Alaoui", sex: "m", age: 40, deathAt: "2026-09-15T06:10:00.000Z", note: "Près du pont" });
    expect(victimPatch(connue, victimDraftOf(connue, connue.kind))).toEqual({});
  });

  it("seul ce qui change part ; un champ vidé part vide", () => {
    const connue = v("VIC-1", { kind: "injured", lastName: "Alaoui", hospitalId: "H2" });
    expect(victimPatch(connue, { ...victimDraftOf(connue, "injured"), firstName: "Karim", hospitalId: "" })).toEqual({ firstName: "Karim", hospitalId: "" });
  });

  it("un blessé qui décède change de situation : son hôpital s'efface, l'heure du décès s'ajoute", () => {
    const blesse = v("VIC-1", { kind: "injured", hospitalId: "H2" });
    const patch = victimPatch(blesse, { ...victimDraftOf(blesse, "injured"), kind: "dead", deathAt: "2026-09-15T08:00" });
    expect(patch).toMatchObject({ kind: "dead", hospitalId: "" });
    expect(patch.deathAt).toBeTruthy();
  });

  it("militaire : dit seulement quand il l'est, et corrigé dans les deux sens", () => {
    expect(victimBody(victimDraftOf(undefined, "dead"))).not.toHaveProperty("military");
    expect(victimBody({ ...victimDraftOf(undefined, "dead"), military: true }).military).toBe(true);
    const soldat = v("VIC-1", { military: true });
    expect(victimPatch(soldat, { ...victimDraftOf(soldat, "dead"), military: false })).toEqual({ military: false });
  });
});
