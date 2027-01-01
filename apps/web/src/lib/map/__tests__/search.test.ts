import { describe, expect, it } from "vitest";
import { aroundPoint } from "@/lib/map/around";
import { incidentPin } from "@/lib/map/markers";
import { readCoords, searchHits, type MapHit } from "@/lib/map/search";
import type { Shelter } from "@/lib/data/modules";
import type { Hospital, Unit } from "@/lib/types";

const pin = incidentPin({ id: "", titre: "", type: "", sev: "low", st: "prog" }, undefined);
const hit = (label: string, sub = "", weight = 1, id?: string): MapHit => ({ key: label, label, sub, ll: [0, 0], pin, weight, ...(id ? { marker: { kind: "inc", id } } : {}) });
const HITS = [hit("Crue de l'Ourika", "Marrakech-Safi", 9, "INC-2601"), hit("Hôpital Militaire Avicenne", "Marrakech", 5), hit("Marrakech", "Marrakech-Safi", 2), hit("Kénitra", "Rabat-Salé-Kénitra", 2)];
const found = (q: string) => searchHits(q, HITS).map((h) => h.label);

describe("chercher sur la carte", () => {
  it("trouve sans accent ni majuscule, par un mot du nom ou par le numéro", () => {
    expect(found("ourika")).toEqual(["Crue de l'Ourika"]);
    expect(found("kenitra")).toEqual(["Kénitra"]);
    expect(found("inc-2601")).toEqual(["Crue de l'Ourika"]);
  });
  it("met d'abord le nom qui commence par ce qu'on tape, puis ce qui s'y trouve", () => {
    expect(found("marrakech")[0]).toBe("Marrakech");
    expect(found("marrakech")).toHaveLength(3);
  });
  it("demande que tous les mots correspondent, et ne rend rien pour un champ vide", () => {
    expect(found("hopital ourika")).toEqual([]);
    expect(found("  ")).toEqual([]);
    expect(found("av(")).toEqual([]);
  });
  it("lit des coordonnées, latitude d'abord, et pas deux nombres quelconques", () => {
    expect(readCoords("31.63, -7.99")).toEqual([-7.99, 31.63]);
    expect(readCoords("31,63 -7,99")).toEqual([-7.99, 31.63]);
    expect(readCoords("31.63N 7.99W")).toEqual([-7.99, 31.63]);
    expect(readCoords("12 30")).toBeNull();
    expect(readCoords("99.5, 10.2")).toBeNull();
    expect(readCoords("3e BIP")).toBeNull();
  });
});

describe("autour d'un point", () => {
  it("rend le plus proche qui peut servir : prêt, avec des lits, avec des places", () => {
    const at = (km: number): [number, number] => [-8, 31 + km / 111];
    const near = aroundPoint([-8, 31], {
      units: [{ id: "A", dispo: "deployed", ll: at(5) }, { id: "B", dispo: "ready", ll: at(40) }] as Unit[],
      hospitals: [{ id: "P", ll: at(5), lits: 10, occ: 10, reportedAt: "2027-01-01T00:00:00Z" }, { id: "L", ll: at(30), lits: 10, occ: 2, reportedAt: "2027-01-01T00:00:00Z" }] as Hospital[],
      shelters: [{ id: "S1", ll: at(2), capacity: 10, occupants: 10 }, { id: "S2", ll: at(9), capacity: 10, occupants: 1 }] as Shelter[],
    });
    expect([near.unit?.item.id, near.hospital?.item.id, near.shelter?.item.id]).toEqual(["B", "L", "S2"]);
    expect(Math.round(near.unit?.km ?? 0)).toBe(40);
  });
});
