// ============================================================================
// IRIS — familles et recherches de DÉMONSTRATION (`SEED_DEMO_DATA=on`) : les
// abris du séisme d'Al Haouz, inscrits par famille, et trois appels reçus.
// `SEED_DEMO_DATA=off` les retire.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { ArrivalsState } from "@/modules/families/domain/arrivals";
import type { FamilyNeed, Household, HouseholdsState } from "@/modules/families/domain/households";
import type { RelativeRequest, RequestsState } from "@/modules/families/domain/relatives";

type Row = [shelter: string, head: string, people: number, needs: FamilyNeed[], agoMin: number, note?: string];

const ROWS: Row[] = [
  ["AB-01", "Lahcen Aït Oubella", 6, ["infant"], 260],
  ["AB-01", "Khadija Bourhim", 4, ["pregnancy", "treatment"], 255, "Insuline, deux prises par jour"],
  ["AB-01", "Hassan Amghar", 7, [], 240],
  ["AB-01", "Fatima Oulhaj", 3, ["elderly", "reduced_mobility"], 220, "Fauteuil roulant à trouver"],
  ["AB-01", "Mohamed Idali", 5, ["infant"], 180],
  ["AB-01", "Zahra Tamsoult", 2, ["psychological"], 90],
  ["AB-02", "Brahim Aït Lahcen", 8, ["infant", "elderly"], 300],
  ["AB-02", "Rachid Oukhrib", 5, [], 280],
  ["AB-02", "Aïcha Aït Brahim", 1, ["minor_alone"], 120, "Douze ans, ses parents sont recherchés"],
  ["AB-03", "Omar Boukdir", 6, ["treatment"], 210],
  ["AB-03", "Naïma Azergui", 4, [], 150],
  ["AB-06", "Ali Aït Taleb", 9, ["infant", "pregnancy"], 330],
  ["AB-06", "Saïd Ouhssine", 3, [], 60],
];

/**
 * Le reste des familles, tiré de deux listes de noms : assez pour qu'un abri de
 * sept cents personnes se lise comme tel. L'inscription est finie à Ouirgane,
 * en cours ailleurs, pas commencée au foyer d'Asni.
 */
const REGISTERED: Record<string, number> = { "AB-01": 648, "AB-02": 389, "AB-03": 188, "AB-04": 241, "AB-06": 276 };
const LAST = ["Ouhammou", "Tazi", "Boumehdi", "Outaleb", "Azzouzi", "Belkadi", "Laaroussi", "Benali", "Chakir", "Bouhlal", "Igourramen", "Oubihi", "Zerhouni", "Sabir", "Mernissi", "Kabbaj", "Aït Baha", "Ouchen", "Lamrani", "Tijani", "Fathi", "Jabrane", "Nejjar"];
const FIRST = ["Mohamed", "Fatima", "Ahmed", "Khadija", "Rachid", "Malika", "Driss", "Naïma", "Abdelkader", "Zineb", "Houssine", "Saadia", "Larbi", "Hafida", "Mustapha", "Touria", "Aziz"];
const PATTERN: FamilyNeed[][] = [["infant"], [], ["elderly"], [], [], ["treatment"], [], ["infant", "pregnancy"], [], ["reduced_mobility"], []];

function fill(rows: readonly Row[]): Row[] {
  const out = [...rows];
  let i = 0;
  for (const [shelter, target] of Object.entries(REGISTERED)) {
    let left = target - rows.reduce((n, r) => (r[0] === shelter ? n + r[2] : n), 0);
    while (left > 0) {
      const people = Math.min(left, 2 + ((i * 5) % 7));
      out.push([shelter, `${FIRST[(i * 3) % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`, people, PATTERN[i % PATTERN.length], 340 + ((i * 37) % 900)]);
      left -= people;
      i += 1;
    }
  }
  return out;
}

const BY: { by: string; byName: string } = { by: "z.lahlou", byName: DEMO_PEOPLE.pctOperations };
const KEEPER: Record<string, typeof BY> = { "AB-01": { by: "r.tahiri", byName: DEMO_PEOPLE.abri } };

export function demoHouseholds(now: Date): HouseholdsState {
  const at = (ago: number) => new Date(now.getTime() - ago * 60_000).toISOString();
  const items = fill(ROWS).map(([shelterId, head, people, needs, ago, note], i): Household => {
    return { id: `FA-${String(i + 1).padStart(4, "0")}`, shelterId, head, people, needs, ...(note ? { note } : {}), arrivedAt: at(ago), updatedAt: at(ago), ...(KEEPER[shelterId] ?? BY), seeded: true };
  });
  // Une famille partie de l'école de Talat N'Yaaqoub, attendue au complexe d'Amizmiz.
  const moved: Household = {
    id: `FA-${String(items.length + 1).padStart(4, "0")}`, shelterId: "AB-02", head: "Abdellah Ouakrim", people: 4, needs: ["reduced_mobility"], arrivedAt: at(310), updatedAt: at(35),
    left: { at: at(35), to: "shelter", shelterId: "AB-01", ...BY }, ...BY, seeded: true,
  };
  return { items: [...items, moved], seq: items.length + 1 };
}

/** Des habitants d'Aghbar, en route vers le centre communal d'Ouirgane ; une partie est déjà inscrite. */
export function demoArrivals(now: Date): ArrivalsState {
  const at = new Date(now.getTime() - 25 * 60_000).toISOString();
  return { seq: 1, items: [{ id: "AR-001", shelterId: "AB-03", incidentId: "INC-2616", damageId: "EV-8802", from: "Maison à étage · Aghbar", people: 11, received: 6, at, by: "z.lahlou", byName: DEMO_PEOPLE.pctOperations, seeded: true }] };
}

export function demoRequests(now: Date): RequestsState {
  const at = (ago: number) => new Date(now.getTime() - ago * 60_000).toISOString();
  const row = (n: number, ago: number, r: Pick<RelativeRequest, "caller" | "sought">): RelativeRequest => ({
    id: `RP-${String(n).padStart(4, "0")}`, incidentId: "INC-2616", stage: "searching", known: {}, dismissed: [], calls: [], at: at(ago), updatedAt: at(ago), ...r, ...BY, seeded: true,
  });
  return {
    seq: 3,
    items: [
      row(3, 12, {
        caller: { name: "Samira Amghar", phone: "06 61 00 00 03", link: "Sa sœur" },
        sought: { lastName: "Amghar", firstName: "Hassan", sex: "m", age: 45, lastSeen: "Douar Tinzert, la veille du séisme" },
      }),
      row(2, 48, {
        caller: { name: "Youssef Aït Oussaïd", phone: "06 61 00 00 02", link: "Son fils" },
        sought: { lastName: "Aït Oussaïd", firstName: "Brahim", sex: "m", age: 52, lastSeen: "Douar Tinzert" },
      }),
      row(1, 95, {
        caller: { name: "Latifa Aït Brahim", phone: "06 61 00 00 01", link: "Sa tante" },
        sought: { lastName: "Aït Brahim", firstName: "Mustapha", sex: "m", age: 41, lastSeen: "Talat N'Yaaqoub, près du souk" },
      }),
    ],
  };
}
