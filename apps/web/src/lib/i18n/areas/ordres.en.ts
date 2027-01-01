// IRIS — "ordres" area strings, English (en). Same keys as ordres.fr.ts.

import type { OrdresDict } from "@/lib/i18n/areas/ordres.fr";

export const ORDRES_EN: OrdresDict = {
  inbox: "Orders received",
  kind: { order: "Assignment order", task: "Task from the tactical CP", request: "Request" },
  from: "Given by {name}",
  accept: "Acknowledge",
  accept_request: "Accept",

  impede: "Report an impediment",
  impede_title: "Impediment on {id}",
  impede_label: "What prevents you",
  impede_hint: "A military order is not refused. Whoever assigned you reads this, then maintains the order or relieves you.",
  impede_ph: "Example: two carriers broken down, departure possible at 14:00",
  impede_done: "Impediment reported on {id}",

  decline: "Refuse",
  decline_title: "Refuse {id}",
  decline_label: "Why you refuse",
  decline_hint: "Whoever is asking reads this and looks elsewhere.",
  decline_ph: "Example: unit already committed until this evening",
  decline_done: "{id}: refusal sent",

  relieve: "Relieve",
  relieve_title: "Relieve {unit}",
  relieve_label: "Why you relieve it",
  relieve_hint: "The order is cancelled. The officer in charge of the unit reads this.",
  relieve_ph: "Example: mission completed, unit expected in Marrakech",
  relieve_done: "{unit} is relieved",
  relieve_named: "Relieve {unit}",

  waiting: "Impediment reported at {time}",
  waiting_mine: "Waiting for a decision from the command post that assigned you. Resuming the order lifts the impediment.",
  maintained: "Order maintained at {time}",
  arrived: "Arrival confirmed at {time}",

  decide: "Decide",
  decide_named: "Decide on the impediment of {unit}",
  decide_title: "Impediment of {unit}",
  decide_said: "What the unit says",
  decide_choice: "Your decision",
  verdict: { maintained: "Maintain the order", released: "Relieve the unit" },
  verdict_hint: { maintained: "It leaves anyway, with your instruction", released: "Its order is cancelled, the request returns to the queue" },
  decide_note: { maintained: "Your instruction", released: "A word for the unit" },
  decide_ph: { maintained: "Example: leave with the vehicles available", released: "Optional" },
  decide_done: { maintained: "Order maintained for {unit}", released: "{unit} is relieved" },

  arrival: "Confirm arrival",
  arrival_named: "Confirm the arrival of {unit}",
  arrival_done: "{unit}: arrival confirmed",

  radio: { accepted: "order received", en_route: "on the way", on_site: "on site", completed: "mission done" },
  radio_button: "Note: {answer}",
  radio_why: "Nobody holds this unit in IRIS. Call it, then note its answer here.",
  radio_named: "Note for {unit}: {answer}",
  radio_done: "{unit}: {answer}",

  take: "Reassign here",
  take_named: "Reassign {unit} to this incident",
  take_note: "This unit is serving {from}. It leaves it for {to}, and whoever assigned it there is told.",

  eyebrow: "Unit command",
  unit: "Unit",
  incident: "Incident",
  given_by: "Assigned by",
  keep: "Cancel",
  failed: "The action did not go through. Try again.",

  notice: {
    received: "Order received",
    impeded: "Impediment reported",
    maintained: "Order maintained",
    released: "Unit relieved",
    taken: "Changes incident",
    on_site: "On site, arrival to confirm",
    assigned: "Unit assigned, to be employed",
    declined: "Order declined",
    done: "Order carried out",
    withdrawn: "Unit withdrawn from the operation",
    taken_by: "{name} assigns it to {incident}",
    open: "Open",
  },
};
