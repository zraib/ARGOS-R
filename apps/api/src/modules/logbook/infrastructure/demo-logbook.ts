// ============================================================================
// IRIS — mains courantes de DÉMONSTRATION (`SEED_DEMO_DATA=on`) : le séisme
// d'Al Haouz vu du PC FAR et du PC opérationnel, les crues de l'Ourika.
// `SEED_DEMO_DATA=off` les retire.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { LogActor, LogEntry, LogbookState } from "@/modules/logbook/domain/logbook";

const COIA: LogActor = { by: "a.berrami", byName: DEMO_PEOPLE.coia, byRole: "coia" };
const OPS: LogActor = { by: "b.haddad", byName: DEMO_PEOPLE.farOperations, byRole: "far_operations" };
const TAC: LogActor = { by: "z.lahlou", byName: DEMO_PEOPLE.pctOperations, byRole: "pct_operations" };
const PCO: LogActor = { by: "o.chraibi", byName: DEMO_PEOPLE.pcoOperations, byRole: "pco_operations" };

type Row = Pick<LogEntry, "side" | "audience" | "event" | "action" | "source"> & { who: LogActor; minutes: number; late?: number; was?: string };

const SEISME: Row[] = [
  { minutes: -310, side: "military", audience: "all", who: COIA, event: "Séisme de magnitude 5,9 dans la province d'Al Haouz.", action: "PC FAR activé pour la région Marrakech-Safi.", source: "Réseau sismique" },
  { minutes: -262, side: "military", audience: "side", who: OPS, event: "Piste d'Aghbar coupée par un éboulement au-dessus d'Ijoukak.", action: "Génie dirigé sur Ijoukak, reconnaissance par hélicoptère demandée.", source: "Radio, équipe de Tizi N'Test" },
  { minutes: -231, side: "civil", audience: "all", who: PCO, event: "Familles sans abri regroupées à Amizmiz.", action: "Deux abris ouverts, lits et couvertures acheminés par la Protection civile.", source: "Caïd d'Amizmiz" },
  { minutes: -188, side: "military", audience: "side", who: TAC, event: "Trois douars sans contact à l'ouest de Talat N'Yaaqoub.", action: "Deux équipes à pied envoyées avec un poste radio.", source: "Patrouille", late: 14, was: "Deux douars sans contact à l'ouest de Talat N'Yaaqoub." },
  { minutes: -142, side: "military", audience: "all", who: OPS, event: "L'hôpital de campagne d'Amizmiz approche de sa capacité.", action: "Blessés graves dirigés par air sur Marrakech.", source: "Médecin-chef" },
  { minutes: -96, side: "civil", audience: "side", who: PCO, event: "Embouteillage sur la RN10 à la sortie d'Asni.", action: "Circulation privée détournée, voie gardée libre pour les secours.", source: "Sûreté nationale" },
  { minutes: -47, side: "military", audience: "side", who: TAC, event: "Contact rétabli avec un des trois douars : quatre blessés, aucun décès.", action: "Évacuation par hélicoptère demandée.", source: "Radio" },
];
const CRUES: Row[] = [
  { minutes: -365, side: "civil", audience: "all", who: PCO, event: "L'oued Ourika déborde à Setti Fatma, le pont est submergé.", action: "Pont fermé, riverains évacués vers Aghbalou.", source: "Gendarmerie de Setti Fatma" },
  { minutes: -205, side: "military", audience: "all", who: OPS, event: "Niveau de l'oued stable depuis une heure.", action: "Sauvetage en eau vive maintenu sur place jusqu'au soir.", source: "Radio" },
];

export function demoLogbook(now: Date): LogbookState {
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const entries: LogEntry[] = [];
  for (const [incidentId, rows] of [["INC-2616", SEISME], ["INC-2617", CRUES]] as const) {
    for (const { who, minutes, late, was, ...row } of rows) {
      const n = 1 + entries.filter((e) => e.incidentId === incidentId && e.side === row.side).length;
      entries.push({
        id: `MC-${entries.length + 1}`, n, incidentId, ...row, ...who, at: at(minutes), recordedAt: at(minutes + 4),
        ...(late && was ? { revisions: [{ at: at(minutes), event: was, ...(row.action ? { action: row.action } : {}), ...(row.source ? { source: row.source } : {}), revisedAt: at(minutes + late), revisedBy: who.by, revisedByName: who.byName }] } : {}),
        seeded: true,
      });
    }
  }
  return { entries, seq: entries.length };
}
