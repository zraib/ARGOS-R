// ============================================================================
// IRIS — bons de travail de démonstration (SEED_DEMO_DATA)
//
// Les échéances sont comptées depuis le jour où le jeu est semé : un seul bon
// est en retard, comme sur un vrai tableau. Leur retard est déjà noté, pour
// qu'une démonstration laissée ouverte ne sonne pas toute seule.
// ============================================================================

import type { OrderPriority, OrderSnapshot, OrderStatus } from "@/modules/orders/domain/order";

/** Date des bons semés : l'origine des temps. Un bon touché depuis porte une autre date. */
export const SEEDED_AT = new Date(0).toISOString();

type Seed = [id: string, subject: string, unitId: string, unit: string, assignee: string, priority: OrderPriority, status: OrderStatus, dueInH: number, openedHAgo: number, incidentId?: string, damageId?: string];

const SEEDS: readonly Seed[] = [
  ["BT-3391", "Poser un pont de secours sur l'oued Rheraya", "U2", "3e Bataillon du Génie", "Adj. R. Rahmouni", "urgent", "inprogress", 5, 2, "INC-2616", "EV-8792"],
  ["BT-3390", "Installer 3 groupes électrogènes au PC d'Amizmiz", "U4", "2e Groupe Logistique", "Cne. A. Kabbaj", "high", "assigned", -1, 6, "INC-2616"],
  ["BT-3388", "Réparer la motopompe MV-4448", "U2", "3e Bataillon du Génie", "Cpl. T. Bennis", "medium", "inprogress", 7, 5],
  ["BT-3386", "Acheminer 12 tentes vers Talat N'Yaaqoub", "U4", "2e Groupe Logistique", "Sgt. M. Lamrani", "high", "done", -2, 15, "INC-2616"],
  ["BT-3383", "Station de potabilisation, vallée de l'Ourika", "U5", "5e Bataillon de Soutien", "Lt. F. Zeroual", "urgent", "verified", -12, 20],
  ["BT-3380", "Contrôler les détecteurs chimiques avant départ", "U6", "4e Unité NRBC", "", "medium", "requested", 24, 21],
  ["BT-3378", "Réparer le ballon d'éclairage EQ-1088", "U4", "2e Groupe Logistique", "", "low", "requested", 30, 23],
  ["BT-3375", "Remplacer la citerne souple hors service", "U5", "5e Bataillon de Soutien", "", "high", "approved", 9, 24],
  ["BT-3372", "Renforcer le brancardage de l'hôpital de campagne d'Amizmiz", "U3", "7e Régiment Aéroporté", "Inf. Maj. N. Idrissi", "medium", "inprogress", 8, 34, "INC-2616"],
  ["BT-3369", "Baliser l'héliport de campagne d'Amizmiz", "U2", "3e Bataillon du Génie", "Cne. Y. El Amrani", "high", "verified", -20, 38, "INC-2616"],
];

export const DEMO_ORDER_IDS: ReadonlySet<string> = new Set(SEEDS.map(([id]) => id));

export function demoOrders(now: Date): OrderSnapshot[] {
  // À la demi-heure : une échéance ne tombe pas à 14 h 07.
  const at = (hours: number) => new Date(Math.round((now.getTime() + hours * 3_600_000) / 1_800_000) * 1_800_000).toISOString();
  return SEEDS.map(([id, subject, unitId, unit, assignee, priority, status, dueInH, openedHAgo, incidentId, damageId]) => ({
    id, subject, unitId, unit, assignee, priority, status,
    sla: at(dueInH),
    created: at(-openedHAgo),
    ...(incidentId ? { incidentId } : {}),
    ...(damageId ? { damageId } : {}),
    lateAlertedAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  }));
}

/** Un bon encore tel que semé : aucun opérateur n'y a touché. */
export const isDemoOrder = (o: OrderSnapshot): boolean => o.updatedAt === SEEDED_AT && DEMO_ORDER_IDS.has(o.id);
