// IRIS — « pilotage » strings (Operations home, stages, followed operation), English (en).

import type { PilotageDict } from "@/lib/i18n/areas/pilotage.fr";

export const PILOTAGE_EN: PilotageDict = {
  tabs: { label: "Section views", operations: "Operations", command: "Command set-up", ahead: "What is coming", national: "National toll" },
  band: {
    mine_none: "Nothing is waiting for you.",
    mine_one: "One action is waiting for you.",
    mine_many: "{n} actions are waiting for you.",
    open: "Ongoing",
    critical: "Critical",
    engaged: "Units engaged",
    engaged_seen: "Units you can see",
    on_site: "On site",
    rail: "Operations by stage",
  },
  stages: { alert: "Alert", command: "Command", engage: "Engagement", conduct: "Conduct", close: "Closure" },
  stage_at: "Stage {n} of {total}: {stage}",
  next: {
    calm: "Under way, nothing is waiting.",
    what: {
      closure: "Approve the proposed closure",
      end: "End the FAR CP, as proposed",
      activate: "Activate a FAR CP",
      tactical: "Install a tactical CP",
      units: "Assign units",
      answer: "Get the alerted units' answer",
      point: "Write the situation update",
    },
    who: {
      closure: "COIA, General Staff or Ministry of the Interior",
      end: "COIA",
      activate: "COIA",
      tactical: "FAR CP",
      units: "COIA, FAR CP or operational CP",
      answer: "Unit commanders",
      point: "FAR CP",
    },
    do_units: "Assign",
    do_answer: "See the orders",
    do_point: "Write",
    do_named: "{action}: {name}",
  },
  list: {
    label: "Ongoing operations",
    map: "Map of the operations",
    open_map: "Open the map",
    show: "Show on the map",
    show_named: "Show on the map: {name}",
    units: "Units: {n}, {site} on site",
    units_unseen: "Units led by the FAR CP",
  },
  follow: {
    label: "Followed operation",
    all: "All operations",
    closed: "Closed operations",
    nothing: "Nothing here for “{name}”.",
    clear: "Back to all operations",
    follow: "Follow",
    followed: "Followed",
    hint: "The section's screens then show only this operation",
  },
};
