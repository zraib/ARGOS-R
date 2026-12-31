// Le type d'un abri et ses places, saisis dans les fenêtres d'ajout et de
// modification (ADR 0054). La règle du serveur sert de juge : ce que l'écran
// annonce est ce qu'il enregistrera.

import { describe, expect, it } from "vitest";
import { shelterChange, shelterForm } from "@/components/entites/EditShelterModal";
import type { Shelter } from "@/lib/data/modules";
import { NEW_TYPOLOGY, placesOf, SHELTER_KIND_ORDER, toKind, typologyChange, typologyFields, type Typology } from "@/lib/shelter-typology";
import { resolveShelterTypology } from "../../../../api/src/modules/domain/shelter.rules";

const typo = (over: Partial<Typology>): Typology => ({ ...NEW_TYPOLOGY, ...over });

describe("les places d'une saisie", () => {
  it("les trois types annoncent la capacité que le serveur calcule", () => {
    for (const kind of SHELTER_KIND_ORDER) {
      const t = typo({ kind, tents: 24, perTent: 5, hardCapacity: 180, capacity: 320 });
      const server = resolveShelterTypology({ kind, ...typologyFields(t) });
      expect(server.ok && server.value.capacity).toBe(placesOf(t));
    }
    expect(placesOf(typo({ kind: "hybride", tents: 24, perTent: 5, hardCapacity: 180 }))).toBe(300);
  });

  it("changer de type garde ce qui reste vrai", () => {
    const school = typo({ kind: "dur", building: "ecole", capacity: 240 });
    const hybrid = toKind(school, "hybride");
    expect(hybrid).toMatchObject({ kind: "hybride", building: "ecole", hardCapacity: 240 });
    expect(placesOf(toKind(hybrid, "dur"))).toBe(240);
    expect(toKind(typo({ kind: "tentes", tents: 50 }), "hybride")).toMatchObject({ tents: 50, perTent: 6 });
  });

  it("un autre type envoie tous ses champs, un même type les seuls changés", () => {
    const school = typo({ kind: "dur", building: "ecole", capacity: 240 });
    expect(typologyChange(school, { ...toKind(school, "hybride"), tents: 30 })).toEqual({ kind: "hybride", building: "ecole", hardCapacity: 240, tents: 30, perTent: 6 });
    expect(typologyChange(school, { ...school, capacity: 260 })).toEqual({ capacity: 260 });
    expect(typologyChange(school, school)).toEqual({});
  });
});

describe("ce que la fenêtre de modification envoie", () => {
  const base = { id: "AB-04", nom: "Stade", ville: "Taroudant", kind: "hybride", building: "autre", hardCapacity: 360, tents: 40, perTent: 6, capacity: 600, occupants: 421, staff: 24, supplies: "low", needs: "—", adults: 210, children: 168, elderly: 43 } as unknown as Shelter;

  it("un hybride envoie ses tentes ou son bâtiment, jamais sa capacité", () => {
    expect(shelterChange(base, { ...shelterForm(base), tents: 50 })).toEqual({ tents: 50 });
    expect(shelterChange(base, { ...shelterForm(base), hardCapacity: 400, capacity: 9 })).toEqual({ hardCapacity: 400 });
    expect(shelterChange(base, shelterForm(base))).toBeNull();
  });

  it("un plan composé tient le type et les places ; la nature du bâtiment reste modifiable", () => {
    const composed = { ...base, layout: { w: 80, d: 60, gateX: 0, parts: [], at: "", by: "" } } as Shelter;
    expect(shelterChange(composed, { ...shelterForm(composed), tents: 50, hardCapacity: 1 })).toBeNull();
    expect(shelterChange(composed, { ...shelterForm(composed), building: "lycee" })).toEqual({ building: "lycee" });
  });

  it("une fiche ancienne, sans type, n'en reçoit pas un sans qu'on le choisisse", () => {
    const old = { ...base, kind: undefined, building: undefined, hardCapacity: undefined, tents: undefined, perTent: undefined } as unknown as Shelter;
    expect(shelterChange(old, shelterForm(old))).toBeNull();
    expect(shelterChange(old, { ...shelterForm(old), ...toKind(shelterForm(old), "hybride") })).toMatchObject({ kind: "hybride", hardCapacity: 600 });
  });
});
