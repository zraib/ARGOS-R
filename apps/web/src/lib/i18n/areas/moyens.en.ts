// IRIS — strings of the "moyens" area, English (en). Same keys as moyens.fr.ts.

import type { MoyensDict } from "@/lib/i18n/areas/moyens.fr";

export const MOYENS_EN: MoyensDict = {
  side: { military: "Military", civil: "Civilian" },
  side_held: "Held by",
  side_held_military: "Military staff",
  side_held_military_sub: "Hidden from civilian accounts until the FAR CP shares it",
  side_held_civil: "Civilians",
  side_held_civil_sub: "Seen by everyone who works on the incident",
  side_fact: "Side",
  account_civil: "Civilian partner",
  account_civil_hint: "Of the military assets, this account only sees those the FAR CP shares with it.",
  hidden_unit: "Military asset",

  share: {
    title: "Sharing with civilians",
    hint: "The Wali, the operational CP and the Ministry of the Interior only see a military asset of this incident if you share it here.",
    count: "Shared: {n} of {total}",
    empty: "No military asset serves this incident.",
    on: "Seen by civilians",
    off: "Hidden from civilians",
    toggle: "Share {nom} with civilians",
    all: "Share all",
    clear: "Hide all",
    done: "{nom} is now seen by civilians.",
    undone: "{nom} is hidden from civilians again.",
    done_all: "Civilians see every military asset of this incident.",
    undone_all: "Civilians no longer see any military asset of this incident.",
    failed: "The sharing was not saved. Try again.",
    left: "No longer serves the incident",
    other: "Share another military site nearby",
    other_pick: "Choose a site…",
    kinds: {
      unit: "Unit",
      hospital: "Hospital",
      field_hospital: "Field hospital",
      morgue: "Morgue",
      shelter: "Shelter",
    },
  },
  civil_view: "You see the civilian assets, and the military assets the FAR CP shares with you.",

  request: {
    to: "Who are you asking?",
    to_fact: "Requested from",
    to_military_sub: "A military asset. The COIA receives the request too.",
    to_civil_sub: "A civilian asset: Civil Protection, National Security, Auxiliary Forces.",
    to_civil_own_sub: "One more civilian asset, for your own queue.",
    from_civil: "Requested by the operational CP",
    from_military: "Requested by the military",
    ask: "Request",
    ask_named: "Request {nom}",
    ask_confirm: "Send the request",
    ask_title: "Request an asset from the Royal Gendarmerie",
    ask_note: "The Royal Gendarmerie keeps its own chain of command: it receives a request, which it accepts or declines.",
    asked_toast: "Request sent to {unit} for {incident}",
  },
  assign: {
    both: "The COIA, the FAR CP and the Place d'Armes assign military units, the operational CP assigns civilian units. Add a need: it reaches them at once.",
    military: "Military unit: assigned by the COIA, the FAR CP or the Place d'Armes of its region.",
    region: "Unit from another region: assigned by the COIA or the FAR CP.",
    civil: "Civilian unit: assigned by the operational CP.",
  },

  notice: {
    requested_civil: "The operational CP requests an asset",
    requested_military: "The military request an asset",
    served: "Request served: {detail}",
    refused: "Request refused: {detail}",
    open: "Open the request",
  },
};
