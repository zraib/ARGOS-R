// ============================================================================
// IRIS — hôpitaux de campagne de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semés une seule fois, quand la station n'a encore rien enregistré : les cinq
// structures qu'affichait le référentiel de démonstration, déployées après le
// séisme d'Al Haouz (INC-2616) — trois hôpitaux militaires de campagne en
// appui des hôpitaux militaires de Marrakech et d'Agadir, deux structures
// civiles du ministère de la Santé en appui du CHU Mohammed VI et du CHP
// d'Al Haouz. Les heures sont comptées depuis le séisme, jamais dans le futur.
//
// Chaque fiche porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire ce
// qui en reste, et garde celles des opérateurs.
// ============================================================================
import { SEED_INCIDENTS } from "@/modules/domain/seed.data";
import type { FieldEvent, FieldHospitalRecord, FieldKind, FieldState, FieldStatus } from "@/modules/field-hospitals/domain/field-hospital";

interface Person {
  by: string;
  byName: string;
}

const CELLULE_VERTE: Person = { by: "demo-cellule-verte", byName: "Cdt. H. Alaoui" };
const SANTE: Person = { by: "demo-sante", byName: "Dr. L. Benjelloun" };

type DemoField = [hid: string, nom: string, cap: number, occ: number, statut: FieldStatus, kind: FieldKind, ll: [number, number], hoursAfter: number, who: Person];

const FIELDS: DemoField[] = [
  ["H4", "HMC Amizmiz", 60, 48, "op", "mil_field", [-8.25, 31.22], 5, CELLULE_VERTE],
  ["H4", "HMC Talat N'Yaaqoub", 40, 37, "op", "mil_field", [-8.26, 30.98], 6, CELLULE_VERTE],
  ["H5", "HMC Taroudant", 40, 22, "partial", "mil_field", [-8.88, 30.47], 8, CELLULE_VERTE],
  ["HC072", "HCC Asni", 50, 41, "op", "civ_field", [-7.98, 31.25], 4, SANTE],
  ["HC076", "HCC Ouirgane", 30, 14, "partial", "civ_field", [-8.09, 31.17], 7, SANTE],
];

/** L'état de démonstration, daté par rapport à `now` (rien dans le futur). */
export function demoFieldState(now: Date): FieldState {
  const HOUR = 3_600_000;
  const quake = Date.parse(SEED_INCIDENTS.find((i) => i.id === "INC-2616")?.createdAt ?? "");
  const origin = Number.isFinite(quake) && quake < now.getTime() ? quake : now.getTime() - 12 * HOUR;
  // Au plus tard dix minutes avant maintenant, dans l'ordre des déploiements.
  const latest = now.getTime() - 10 * 60_000;
  const at = (hours: number) => new Date(Math.min(origin + hours * HOUR, latest)).toISOString();

  const hospitals: FieldHospitalRecord[] = FIELDS.map(([hid, nom, cap, occ, statut, kind, ll, hoursAfter, who], i) => {
    const deployedAt = at(hoursAfter);
    const reportedAt = at(hoursAfter + 3);
    const history: FieldEvent[] = [{ kind: "deployed", at: deployedAt, by: who.by, byName: who.byName }];
    return {
      id: `FH-${i + 1}`,
      hid,
      nom,
      kind,
      cap,
      occ,
      statut,
      ll,
      note: "",
      deployedAt,
      closedAt: null,
      reportedAt,
      reportedByName: who.byName,
      updatedAt: reportedAt,
      history,
      seeded: true,
    };
  });
  return { hospitals, seq: hospitals.length };
}

/** Retire les fiches de démonstration ; garde celles des opérateurs. */
export function withoutDemo(state: FieldState): { state: FieldState; removed: number } {
  const hospitals = state.hospitals.filter((h) => h.seeded !== true);
  return { state: { ...state, hospitals }, removed: state.hospitals.length - hospitals.length };
}
