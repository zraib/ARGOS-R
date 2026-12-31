// IRIS — chaînes de l'aire « suivi », anglais (en). Le type vient de suivi.fr.ts.

import type { SuiviDict } from "@/lib/i18n/areas/suivi.fr";

export const SUIVI_EN: SuiviDict = {
  layer: "Tracked assets",
  mk: "{nom} — tracked asset, {etat}",
  state: { moving: "Moving", stopped: "Stopped", old: "Old position" },
  legend: {
    military: "Tracked military asset, pointing along its heading",
    civil: "Tracked civil asset",
    old: "Position older than 15 minutes",
  },
  card: {
    operation: "Operation",
    elsewhere: "Another operation",
    kind: "Type",
    position: "Position taken",
    speed: "Speed",
    tracker: "Tracker",
    phone: "Phone of {compte}",
  },
  off_register: "“{id}” is no longer in its register",
  see: "See on the map",

  pick: {
    holder: "Whose asset it is",
    holder_choose: "Choose the entity",
    choose: { vehicle: "Choose the vehicle", personnel: "Choose the person", equipment: "Choose the item" },
    loading: "Reading the register…",
    failed: "The register could not be read: {why}.",
    failed_why: { denied: "your account has no access to it", error: "connection lost" },
    none: "No asset of this type in your registers.",
  },
  incident_auto: "The one the asset is committed to",

  share: {
    start: "Share my position",
    stop: "Stop sharing my position",
    hint: "Your position shows on the command posts' map while IRIS stays open on this device.",
    hint_unit: "Your position shows on the command posts' map, in your unit's name, while IRIS stays open on this device.",
    on: "Position shared",
    waiting: "Finding your position…",
    sent: "Sent at {time}",
    stopped: "Your position is no longer shared: it has left the map.",
    stop_failed: "Sharing has stopped on this device, but the server did not answer: your last position may stay on the map.",
  },
};
