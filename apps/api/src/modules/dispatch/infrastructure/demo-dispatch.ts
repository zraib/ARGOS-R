// ============================================================================
// IRIS — besoins de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semés une seule fois, quand la station n'a encore rien enregistré : ce que
// réclament le séisme d'Al Haouz (INC-2616) et les crues de l'Ourika
// (INC-2617). Huit besoins attendent dans la file, dont deux
// demandés par le responsable d'une entité ; un autre, inscrit en
// double, a été annulé. Aucun n'est servi : les ordres n'ont pas de données de
// démonstration, et un besoin servi doit nommer un ordre qui existe.
//
// Chaque besoin porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire
// ce qui en reste, et garde ceux des opérateurs.
// ============================================================================

import { SEED_INCIDENTS } from "@/modules/domain/seed.data";
import type { DispatchNeed, DispatchState, NeedEntity, NeedKind, NeedSide, NeedUrgency } from "@/modules/dispatch/domain/needs";

interface Person {
  by: string;
  byName: string;
}

const OPS: Person = { by: "demo-ops", byName: "Col. M. El Fassi" };
const CHEF_PCT: Person = { by: "demo-pct_chef", byName: "Lt-Col. N. Alaoui" };
const PC_OPERATIONNEL: Person = { by: "demo-pco_operations", byName: "Cdt. K. Mernissi" };
const CHEF_ABRI: Person = { by: "r.tahiri", byName: "Cne. R. Tahiri" };
const CHEF_HMC: Person = { by: "n.zerouali", byName: "Méd. Cdt. N. Zerouali" };
const CELLULE: Person = { by: "demo-pct_operations", byName: "Cdt. H. Berrada" };

/**
 * Les heures sont prises entre l'incident et maintenant, jamais dans le futur :
 * `t(0.5)` tombe à mi-chemin, quelle que soit l'heure du démarrage.
 */
function clockFor(incidentId: string, now: Date): (frac: number) => string {
  const start = Date.parse(SEED_INCIDENTS.find((i) => i.id === incidentId)?.createdAt ?? "") || now.getTime() - 6 * 3_600_000;
  const span = Math.max(now.getTime() - start, 60_000);
  return (frac) => new Date(start + Math.round(span * frac)).toISOString();
}

export function demoDispatchState(now: Date): DispatchState {
  const seisme = clockFor("INC-2616", now);
  const crues = clockFor("INC-2617", now);

  const open = (
    id: string,
    kind: NeedKind,
    urgency: NeedUrgency,
    label: string,
    incidentId: string,
    target: [number, number],
    at: string,
    who: Person,
    sides: { from?: NeedSide; to?: NeedSide; entity?: NeedEntity } = {},
  ): DispatchNeed => ({
    id,
    from: sides.from ?? "military",
    to: sides.to ?? "military",
    ...(sides.entity ? { entity: sides.entity } : {}),
    kind,
    urgency,
    label,
    incidentId,
    target,
    status: "open",
    served: null,
    cancelNote: "",
    createdAt: at,
    ...who,
    updatedAt: at,
    history: [{ kind: "created", at, ...who }],
    seeded: true,
  });

  const doublon = open("REQ-5008", "logistics", "medium", "Pompage eaux de crue — Ourika", "INC-2617", [-7.79, 31.32], crues(0.3), CELLULE);
  const annule = crues(0.34);
  const note = "Doublon de REQ-5007 (même besoin de pompage).";

  const needs: DispatchNeed[] = [
    open("REQ-5004", "evac", "urgent", "Rotation EVASAN — point de tri Tizi N'Test", "INC-2616", [-8.2, 30.9], seisme(0.2), CHEF_PCT),
    open("REQ-5007", "logistics", "medium", "Pompage & potabilisation — crues Ourika", "INC-2617", [-7.79, 31.32], crues(0.28), OPS),
    { ...doublon, status: "cancelled", cancelNote: note, updatedAt: annule, history: [...doublon.history, { kind: "cancelled", at: annule, ...OPS, note }] },
    open("REQ-5009", "shelter", "high", "Renfort tentes & vivres — abris Talat N'Yaaqoub", "INC-2616", [-8.26, 30.98], seisme(0.45), CELLULE, { to: "civil" }),
    open("REQ-5011", "logistics", "high", "Groupes électrogènes + éclairage — PC Amizmiz", "INC-2616", [-8.25, 31.22], seisme(0.6), CHEF_PCT),
    open("REQ-5012", "evac", "urgent", "Évacuation 14 blessés graves — Douar Tnirt", "INC-2616", [-8.36, 31.05], seisme(0.75), CHEF_PCT),
    open("REQ-5013", "logistics", "high", "Engins du génie pour rouvrir la piste — Aghbar", "INC-2616", [-8.31, 31.02], seisme(0.82), PC_OPERATIONNEL, { from: "civil" }),
    // Deux responsables demandent au nom de leur entité : l'une est civile, l'autre militaire.
    open("REQ-5014", "logistics", "high", "Eau potable pour trois jours et couvertures", "INC-2616", [-8.243, 31.216], seisme(0.86), CHEF_ABRI, {
      from: "civil", to: "civil", entity: { kind: "shelter", id: "AB-01", name: "Complexe sportif Amizmiz" },
    }),
    open("REQ-5015", "evac", "urgent", "Évacuer six opérés vers un hôpital fixe", "INC-2616", [-8.25, 31.22], seisme(0.9), CHEF_HMC, {
      entity: { kind: "field_hospital", id: "FH-1", name: "HMC Amizmiz" },
    }),
  ];
  return { needs, seq: 5015 };
}

/** Retire les besoins de démonstration ; rend le nombre retiré. */
export function withoutDemo(state: DispatchState): { state: DispatchState; removed: number } {
  const needs = state.needs.filter((n) => n.seeded !== true);
  return { state: { ...state, needs }, removed: state.needs.length - needs.length };
}
