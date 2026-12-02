// IRIS — strings of the "capacite" area, English (en). Type: see capacite.fr.ts.
import type { CapaciteDict } from "@/lib/i18n/areas/capacite.fr";

export const CAPACITE_EN: CapaciteDict = {
  title: "Capacity",

  etat: { ok: "Nominal", tendu: "Strained", critique: "Critical" },
  unit_state: { ready: "Ready", standby: "Standby", deployed: "Deployed" },
  loading: "Loading…",
  shown: "{n} shown out of {total}",
  open_sheet: "Open the record of {nom}",

  overview: {
    heading: "Committable now",
    nothing: "The station has not declared anything yet. Each tile leads to the screen where it is done.",
    units: "Units ready",
    units_empty: "No unit declared",
    strength: "Available strength",
    strength_empty: "No strength declared",
    beds: "Free beds",
    beds_empty: "No facility declared",
    beds_unreported: "No facility has reported its occupancy",
    icu: "Free intensive care",
    icu_empty: "No intensive care bed declared",
    unreported: "Not reported",
    field: "Free field beds",
    field_sites: "Field hospitals",
    field_empty: "No field hospital deployed",
    morgue: "Mortuary sites open",
    morgue_places: "Places",
    morgue_full: "Full",
    morgue_empty: "No mortuary site declared",
    shelters: "Free shelter places",
    shelters_critical: "Out of supplies",
    shelters_empty: "No shelter open",
    stock: "Sufficient stocks",
    stock_low: "Below threshold",
    stock_empty: "No item in the catalogue",
  },

  units: {
    kpi_total: "Units",
    filter: "Filter by availability",
    all: "All",
    search: "Search a unit, a city…",
    empty: "No unit declared yet.",
    tabs: "Sections of the record",
  },

  personnel: {
    filter: "Filter by deployment",
  },

  opsnet: {
    views: "OPSnet views",
    census_missing: "Age census not recorded",
    tents: "{n} tents × {p}",
    need: "Need to cover",
    result: "Ranking",
  },

  trackers: {
    kpi_declared: "Declared",
    kpi_located: "Located",
    kpi_no_fix: "No position",
    kpi_silent: "Silent",
    scope: "Scope of the list",
    scope_active: "In service",
    scope_all: "Including archived",
    search: "Search a tracker, an IMEI…",
    registry: "Tracker registry",
    silent: "Silent",
  },

  equip: {
    views: "Inventory views",
    tab_alerts: "Alerts",
    alerts_empty: "No item below its threshold.",
    search: "Search an item, a unit…",
  },

  shelters: {
    filter: "Filter by supplies",
    kpi_free: "Free places",
    kpi_critical: "Out of supplies",
    search: "Search a shelter, a municipality…",
    empty: "No shelter open yet.",
  },

  modals: {
    unit_name_ph: "6th Medical Battalion",
    hospital_name_ph: "Tangier Military Hospital",
    creating: "Creating…",
    failed: "The server refused the creation. Check your rights and the link, then try again.",
    city_help: "Taken from the list above; correct it if the locality is not listed.",
  },
};
