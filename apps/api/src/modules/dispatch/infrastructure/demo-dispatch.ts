// ============================================================================
// IRIS — besoins de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semés une seule fois, quand la station n'a encore rien enregistré : ce que
// réclament le séisme d'Al Haouz (INC-2616) et les crues de l'Ourika
// (INC-2617). Huit besoins attendent dans la file, dont deux
// demandés par le responsable d'une entité ; un autre, inscrit en
// double, a été annulé ; un dernier attend le convoi d'eau qui lui répond
// (TR-5, ADR 0094). Aucun n'est servi par une unité : les ordres de la
// démonstration (ADR 0080) sont ceux des unités que la fiche nomme.
//
// Les délais de réponse sont passés depuis longtemps : chacun porte déjà
// l'alerte qu'IRIS aurait donnée, pour ne pas en envoyer huit au démarrage.
//
// Chaque besoin porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire
// ce qui en reste, et garde ceux des opérateurs.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import { SEED_INCIDENTS } from "@/modules/domain/seed.data";
import { alertAt, levelAbove, type NeedLevel } from "@/modules/dispatch/domain/levels";
import type { DispatchNeed, DispatchState, NeedEntity, NeedEvent, NeedHospital, NeedKind, NeedSide, NeedUrgency } from "@/modules/dispatch/domain/needs";

interface Person {
  by: string;
  byName: string;
}

const OPS: Person = { by: "demo-ops", byName: DEMO_PEOPLE.farOperations };
const CHEF_PCT: Person = { by: "demo-pct_chef", byName: DEMO_PEOPLE.pctChef };
const PC_OPERATIONNEL: Person = { by: "demo-pco_operations", byName: DEMO_PEOPLE.pcoOperations };
const CHEF_ABRI: Person = { by: "r.tahiri", byName: DEMO_PEOPLE.abri };
const CHEF_HMC: Person = { by: "n.zerouali", byName: DEMO_PEOPLE.hopitalCampagne };
const LOGISTIQUE: Person = { by: "demo-repartiteur", byName: DEMO_PEOPLE.farLogistique };
const CELLULE: Person = { by: "demo-pct_operations", byName: DEMO_PEOPLE.pctOperations };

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
    path: { from?: NeedSide; level?: NeedLevel; origin?: NeedLevel; entity?: NeedEntity; hospital?: NeedHospital } = {},
  ): DispatchNeed => {
    const from = path.from ?? "military";
    const level = path.level ?? "far";
    const due = alertAt({ urgency, since: at });
    const alerted = due <= now.toISOString();
    const history: NeedEvent[] = [{ kind: "created", at, ...who, level }];
    if (alerted) history.push({ kind: "alerted", at: due, by: "système", byName: "Système", level: levelAbove(level, from, { tactical: true, far: true }) ?? level });
    return {
      id,
      from,
      to: level === "pco" ? "civil" : "military",
      level,
      since: at,
      alertedAt: alerted ? due : null,
      ...(path.origin ? { origin: path.origin } : {}),
      ...(path.hospital ? { hospital: path.hospital } : {}),
      ...(path.entity ? { entity: path.entity } : {}),
      kind,
      urgency,
      label,
      incidentId,
      target,
      status: "open",
      served: null,
      cancelNote: "",
      settleNote: "",
      createdAt: at,
      ...who,
      updatedAt: at,
      history,
      seeded: true,
    };
  };

  const doublon = open("REQ-5008", "logistics", "medium", "Pompage eaux de crue — Ourika", "INC-2617", [-7.79, 31.32], crues(0.3), CELLULE, { origin: "pct" });
  const annule = crues(0.34);
  const note = "Doublon de REQ-5007 (même besoin de pompage).";

  const eau = open("REQ-5010", "logistics", "high", "Eau potable — PC et abris d'Amizmiz", "INC-2616", [-8.25, 31.22], seisme(0.5), CELLULE, { origin: "pct" });
  const repondu = seisme(0.52);
  const convoy = { id: "TR-5", label: "Convoi d'eau potable" };

  const needs: DispatchNeed[] = [
    open("REQ-5004", "evac", "urgent", "Rotation EVASAN — point de tri Tizi N'Test", "INC-2616", [-8.2, 30.9], seisme(0.2), CHEF_PCT, { origin: "pct" }),
    open("REQ-5007", "logistics", "medium", "Pompage & potabilisation — crues Ourika", "INC-2617", [-7.79, 31.32], crues(0.28), OPS, { origin: "coia" }),
    { ...doublon, status: "cancelled", cancelNote: note, updatedAt: annule, alertedAt: null, history: [doublon.history[0], { kind: "cancelled", at: annule, ...OPS, note }] },
    open("REQ-5009", "shelter", "high", "Renfort tentes & vivres — abris Talat N'Yaaqoub", "INC-2616", [-8.26, 30.98], seisme(0.45), CELLULE, { origin: "pct", level: "pco" }),
    {
      ...eau,
      status: "served",
      served: { unitId: "", unitName: "", missionId: "", convoy, etaAt: null, arrivedAt: null, at: repondu, ...LOGISTIQUE },
      alertedAt: null,
      updatedAt: repondu,
      history: [eau.history[0], { kind: "served", at: repondu, ...LOGISTIQUE, convoy }],
    },
    open("REQ-5011", "logistics", "high", "Groupes électrogènes + éclairage — PC Amizmiz", "INC-2616", [-8.25, 31.22], seisme(0.6), CHEF_PCT, { origin: "pct" }),
    open("REQ-5012", "evac", "urgent", "Évacuation 14 blessés graves — Douar Tnirt", "INC-2616", [-8.36, 31.05], seisme(0.75), CHEF_PCT, { origin: "pct" }),
    open("REQ-5013", "unit", "high", "Engins du génie pour rouvrir la piste — Aghbar", "INC-2616", [-8.31, 31.02], seisme(0.82), PC_OPERATIONNEL, { from: "civil", origin: "pco" }),
    // Deux responsables demandent au nom de leur entité : l'abri au PC opérationnel, l'hôpital de campagne à son hôpital de rattachement.
    open("REQ-5014", "logistics", "high", "Eau potable pour trois jours et couvertures", "INC-2616", [-8.243, 31.216], seisme(0.86), CHEF_ABRI, {
      from: "civil", level: "pco", entity: { kind: "shelter", id: "AB-01", name: "Complexe sportif Amizmiz" },
    }),
    open("REQ-5015", "evac", "urgent", "Évacuer six opérés vers un hôpital fixe", "INC-2616", [-8.25, 31.22], seisme(0.9), CHEF_HMC, {
      level: "hospital", hospital: { id: "H4", name: "Hôpital Militaire Avicenne" }, entity: { kind: "field_hospital", id: "FH-1", name: "HMC Amizmiz" },
    }),
  ];
  return { needs, seq: 5015 };
}

/** Retire les besoins de démonstration ; rend le nombre retiré. */
export function withoutDemo(state: DispatchState): { state: DispatchState; removed: number } {
  const needs = state.needs.filter((n) => n.seeded !== true);
  return { state: { ...state, needs }, removed: state.needs.length - needs.length };
}
