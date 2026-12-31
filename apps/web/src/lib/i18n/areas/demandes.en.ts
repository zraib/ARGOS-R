// IRIS — strings of a request's path, English (en). Same keys as demandes.fr.ts.

import type { DemandesDict } from "@/lib/i18n/areas/demandes.fr";

export const DEMANDES_EN: DemandesDict = {
  level: { hospital: "Parent hospital", pct: "Tactical CP", far: "FAR CP", coia: "COIA", pco: "Operational CP" },
  at: { hospital: "at the parent hospital", pct: "at the tactical CP", far: "at the FAR CP", coia: "at the COIA", pco: "at the operational CP" },
  who: {
    hospital: "the parent hospital", pct: "the tactical CP", far: "the FAR CP", coia: "the COIA", pco: "the operational CP",
    top: "the General Staff",
  },
  cell: { operations: "Operations", logistics: "Logistics", medical: "Medical support" },
  kind: { logistics: "Supplies and equipment", evac: "Medical evacuation", medical: "Medical resources", unit: "Units", shelter: "Shelter places" },
  kind_sub: {
    logistics: "Handled by logistics", evac: "Handled by medical support", medical: "Handled by medical support",
    unit: "Handled by operations", shelter: "Handled by logistics",
  },
  urgency: { urgent: "Urgent", high: "Priority", medium: "Normal" },
  urgency_hint: {
    urgent: "Lives depend on it. With no answer in 15 min, IRIS alerts the level above.",
    high: "The mission suffers. With no answer in 1 h, IRIS alerts the level above.",
    medium: "Can wait. With no answer in 1 h, IRIS alerts the level above.",
  },
  path: "Path of the request",
  waits: "Waiting {at} since {time}. Handled by: {cell}.",
  alert_at: "With no answer by {time}, IRIS alerts the level above.",
  alerted: "Left unanswered: {who} has been alerted since {time}.",
  forwarded_note: "Passed on by {name}: {note}",
  status: { open: "Pending", served: "Unit assigned", settled: "Settled", refused: "Refused", withdrawn: "Withdrawn" },

  forward: "Pass on: {at}",
  forwarded: "Request {id} is now {at}",
  settle: "Settle",
  settle_title: "Settle request {id}",
  settle_hint: "You answer with what you have, without committing a unit. The requester reads this sentence.",
  settle_label: "What was done",
  settle_ph: "Two ambulances taken from the pool, leaving at 14:00",
  settled: "Request {id} settled",
  refuse: "Refuse",
  refuse_title: "Refuse request {id}",
  refuse_hint: "The request leaves the queue. Its author receives your reason at once.",
  refuse_label: "Reason for refusing",
  refuse_ph: "Asset already committed elsewhere, too far away…",
  refused: "Request {id} refused",
  withdraw: "Withdraw",
  withdraw_title: "Withdraw request {id}",
  withdraw_hint: "It is no longer needed. The post that was to answer reads this reason.",
  withdraw_label: "Why it is no longer needed",
  withdraw_ph: "Duplicate, covered otherwise, no longer needed…",
  withdrawn: "Request {id} withdrawn",
  eyebrow: "Request for means",
  asked_by: "Requested by",
  operation: "Operation",
  waits_fact: "Waiting",
  keep: "Keep in the queue",

  received: "Received from your field hospitals",
  received_hint: "Settle them with your own means, or pass them on to the CP leading the operation.",

  notice: {
    settled: "Request settled: {detail}",
    forwarded: "Request is now {at}",
    overdue: "Unanswered {at} for {min} min",
  },
};
