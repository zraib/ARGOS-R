"use client";

// ============================================================================
// IRIS — les dix mesures de Capacité : ce qui reste libre, registre par registre
//
// Rangées comme les six registres du menu (OPSnet, Hospinet, Abris, Morgues,
// Personnel, Moyens et équipement). Chacune dit ce qui reste LIBRE sur ce qui
// existe. Les personnes et les véhicules viennent des deux recherches de la
// station (ADR 0032), lues seulement par un rôle qui en a le droit.
//
// RIEN N'EST INVENTÉ. Une station qui n'a rien déclaré ne montre pas « 0 sur 0 » :
// la mesure est absente et l'écran le dit. Un établissement qui n'a pas déclaré
// son occupation n'a pas « tous ses lits libres » : il est compté à part, comme
// le fait Hospinet.
// ============================================================================

import { fieldFree } from "@/lib/field-hospitals";
import { useMemo } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { isReported } from "@/lib/hospitals";
import type { NavKey } from "@/lib/nav";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { DISPO_FILL, dispoLabel } from "@/lib/helpers";
import { useFormat } from "@/lib/i18n/useFormat";
import { ETAT_FOND, etatSaturation, type Etat } from "@/components/opsnet/OpsnetParts";
import { isFree } from "@/lib/registres";
import { presentBodies } from "@/lib/morgue";
import { openMorgues } from "@/lib/dashboards/synthese";
import type { MortuaryRecord } from "@/lib/types";

export type RegistreKey = "units" | "strength" | "beds" | "icu" | "field" | "shelters" | "morgue" | "people" | "vehicles" | "stock";

/** Une part de la jauge : sa largeur (0–100) et sa couleur. */
export interface Part {
  pct: number;
  fond: string;
}

/** Un fait sous la jauge : « En alerte 1 ». La pastille le relie à sa part de jauge. */
export interface Fait {
  label: string;
  value: string;
  fond?: string;
  /** Le fait signale un manque : il passe au rouge, son libellé le dit déjà. */
  alerte?: boolean;
}

export interface Mesure {
  /** Ce qui reste à engager, sur ce qui existe. */
  libre: number;
  total: number;
  parts: Part[];
  /** État d'ensemble, écrit devant les faits. Absent quand la jauge est une répartition. */
  etat?: Etat;
  faits: Fait[];
}

export interface Registre {
  key: RegistreKey;
  /** L'écran qui détaille le chiffre. */
  nav: NavKey;
  icon: string;
  label: string;
  /** `null` : rien de déclaré — `vide` le dit à la place d'un zéro. */
  mesure: Mesure | null;
  vide: string;
}

const part = (n: number, total: number): number => (total > 0 ? (100 * n) / total : 0);
/** Taux arrondi, en points. */
const taux = (n: number, total: number): number => Math.round(part(n, total));
/** Jauge de niveau : ce qui reste libre, à la couleur de l'état. */
const niveau = (libre: number, total: number, etat: Etat): Part[] => [{ pct: part(libre, total), fond: ETAT_FOND[etat] }];

/** Les dix mesures, dans l'ordre du menu. `records` : le registre des corps, `null` si le compte ne le lit pas. */
export function useRegistres(records: readonly MortuaryRecord[] | null): Registre[] {
  const t = useDict();
  const m = useModules();
  const o = m.capacite.overview;
  const { n, pct } = useFormat();
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const morgues = useArgos((s) => s.morgues);
  const shelters = useArgos((s) => s.catalog.shelters);
  const equipment = useArgos((s) => s.catalog.equipment);
  const peopleDir = useArgos((s) => s.peopleDir);
  const meansDir = useArgos((s) => s.meansDir);

  return useMemo((): Registre[] => {
    // --- forces : unités et effectif, par disponibilité -----------------------
    const par = (k: "ready" | "standby" | "deployed") => units.filter((u) => u.dispo === k);
    const eff = (k: "ready" | "standby" | "deployed") => par(k).reduce((s, u) => s + u.eff, 0);
    const effTotal = units.reduce((s, u) => s + u.eff, 0);
    // `deployes` : le libellé s'accorde avec ce qu'on compte — des unités
    // « déployées », un effectif « déployé ».
    const repartition = (v: (k: "ready" | "standby" | "deployed") => number, total: number, deployes: string): Mesure => ({
      libre: v("ready"),
      total,
      parts: (["ready", "standby", "deployed"] as const).map((k) => ({ pct: part(v(k), total), fond: DISPO_FILL[k] })),
      faits: [
        { label: dispoLabel("standby", t), value: n(v("standby")), fond: DISPO_FILL.standby },
        { label: deployes, value: n(v("deployed")), fond: DISPO_FILL.deployed },
      ],
    });

    // --- santé : seuls les établissements qui ont DÉCLARÉ leur occupation ------
    const declares = hospitals.filter(isReported);
    const nonDeclares = hospitals.length - declares.length;
    const litsTot = declares.reduce((s, h) => s + h.lits, 0);
    const litsOcc = declares.reduce((s, h) => s + h.occ, 0);
    // Libres = armés − occupés − RÉSERVÉS : un lit tenu pour une évacuation en
    // route n'est plus engageable.
    const litsLibres = declares.reduce((s, h) => s + Math.max(0, h.lits - h.occ - (h.reserved ?? 0)), 0);
    const reaTot = declares.reduce((s, h) => s + h.rea, 0);
    const reaOcc = declares.reduce((s, h) => s + Math.min(h.rea, h.reaOcc), 0);
    const reaLibres = declares.reduce((s, h) => s + Math.max(0, h.rea - h.reaOcc), 0);
    const sansChiffres: Fait[] = nonDeclares > 0 ? [{ label: o.unreported, value: n(nonDeclares) }] : [];
    const soins = (libre: number, total: number, occ: number): Mesure => {
      const occupation = taux(occ, total);
      const etat = etatSaturation(occupation);
      return { libre, total, parts: niveau(libre, total, etat), etat, faits: [{ label: t.occupancy, value: pct(occupation) }, ...sansChiffres] };
    };
    const sansLits = hospitals.length === 0 ? o.beds_empty : o.beds_unreported;

    const campTot = fieldHosps.reduce((s, f) => s + f.cap, 0);
    const campLibres = fieldHosps.reduce((s, f) => s + fieldFree(f), 0);
    const campEtat = etatSaturation(taux(campTot - campLibres, campTot));

    // Un site fermé ou une morgue mobile repliée ne reçoit pas : ses emplacements ne comptent pas.
    const sites = openMorgues(morgues);
    const sitesPleins = sites.filter((s) => s.statut === "full").length;
    const emplacements = sites.reduce((s, x) => s + x.capacity, 0);
    const presents = records ? sites.reduce((s, x) => s + presentBodies(x, records), 0) : 0;
    const morgueEtat = etatSaturation(taux(presents, emplacements));

    // --- soutien : abris et stocks -------------------------------------------
    const places = shelters.reduce((s, x) => s + x.capacity, 0);
    const heberges = shelters.reduce((s, x) => s + x.occupants, 0);
    const ruptures = shelters.filter((x) => x.supplies === "critical").length;
    const abrisEtat = etatSaturation(taux(heberges, places));

    // Même règle que l'écran des moyens : une référence est en alerte sous son seuil.
    const sousSeuil = equipment.filter((e) => e.stock < e.threshold).length;
    const horsService = equipment.filter((e) => e.cond === "oos").length;
    const stocksEtat: Etat = sousSeuil > 0 || horsService > 0 ? "tendu" : "ok";

    // --- registres nominatifs : personnes et véhicules libres -----------------
    // Libre = disponible ET sans engagement (la règle du serveur pour engager).
    const gens = peopleDir?.people ?? [];
    const gensLibres = gens.filter(isFree).length;
    const gensEngages = gens.filter((p) => p.engagement).length;
    const releves = (peopleDir?.open ?? []).filter((e) => e.relief).length;
    const gensEtat = etatSaturation(taux(gens.length - gensLibres, gens.length));
    const parc = meansDir?.vehicles ?? [];
    const parcLibres = parc.filter(isFree).length;
    const parcEngages = parc.filter((v) => v.engagement).length;
    const parcArret = parc.filter((v) => v.status === "maintenance" || v.status === "out_of_service").length;
    const parcEtat = etatSaturation(taux(parc.length - parcLibres, parc.length));

    return [
      { key: "units", nav: "opsnet", icon: NAV_ICONS.units, label: o.units, vide: o.units_empty, mesure: units.length > 0 ? repartition((k) => par(k).length, units.length, t.ops_deployed) : null },
      { key: "strength", nav: "opsnet", icon: KPI_ICONS.personnel, label: o.strength, vide: o.strength_empty, mesure: effTotal > 0 ? repartition(eff, effTotal, o.strength_deployed) : null },
      { key: "beds", nav: "hospitals", icon: UI_ICONS.beds, label: o.beds, vide: sansLits, mesure: litsTot > 0 ? soins(litsLibres, litsTot, litsOcc) : null },
      {
        key: "icu",
        nav: "hospitals",
        icon: UI_ICONS.heart,
        label: o.icu,
        vide: declares.length > 0 ? o.icu_empty : sansLits,
        mesure: reaTot > 0 ? soins(reaLibres, reaTot, reaOcc) : null,
      },
      {
        key: "field",
        nav: "hospitals",
        icon: UI_ICONS.tent,
        label: o.field,
        vide: o.field_empty,
        mesure:
          campTot > 0
            ? { libre: campLibres, total: campTot, parts: niveau(campLibres, campTot, campEtat), etat: campEtat, faits: [{ label: o.field_sites, value: n(fieldHosps.length) }] }
            : null,
      },
      {
        key: "morgue",
        nav: "morgue",
        icon: NAV_ICONS.morgue,
        label: o.morgue_places,
        vide: o.morgue_empty,
        mesure:
          records && emplacements > 0
            ? {
                libre: Math.max(0, emplacements - presents),
                total: emplacements,
                parts: niveau(Math.max(0, emplacements - presents), emplacements, morgueEtat),
                etat: morgueEtat,
                faits: [
                  { label: o.morgue, value: n(sites.length) },
                  ...(sitesPleins > 0 ? [{ label: o.morgue_full, value: n(sitesPleins), alerte: true }] : []),
                ],
              }
            : null,
      },
      {
        key: "shelters",
        nav: "shelters",
        icon: NAV_ICONS.shelters,
        label: o.shelters,
        vide: o.shelters_empty,
        mesure:
          places > 0
            ? {
                libre: Math.max(0, places - heberges),
                total: places,
                parts: niveau(Math.max(0, places - heberges), places, abrisEtat),
                etat: abrisEtat,
                faits: [
                  { label: t.occupancy, value: pct(taux(heberges, places)) },
                  ...(ruptures > 0 ? [{ label: o.shelters_critical, value: n(ruptures), alerte: true }] : []),
                ],
              }
            : null,
      },
      {
        key: "people",
        nav: "personnel",
        icon: KPI_ICONS.personnel,
        // Un Responsable Unité ne lit que la liste de son unité : la tuile le dit.
        label: peopleDir?.restricted ? o.people_mine : o.people,
        vide: peopleDir?.restricted ? o.people_mine_empty : o.people_empty,
        mesure:
          gens.length > 0
            ? {
                libre: gensLibres,
                total: gens.length,
                parts: niveau(gensLibres, gens.length, gensEtat),
                etat: gensEtat,
                faits: [
                  { label: o.people_engaged, value: n(gensEngages) },
                  ...(releves > 0 ? [{ label: o.people_relief, value: n(releves), alerte: true }] : []),
                ],
              }
            : null,
      },
      {
        key: "vehicles",
        nav: "equip",
        icon: UI_ICONS.truck,
        label: o.vehicles,
        vide: o.vehicles_empty,
        mesure:
          parc.length > 0
            ? {
                libre: parcLibres,
                total: parc.length,
                parts: niveau(parcLibres, parc.length, parcEtat),
                etat: parcEtat,
                faits: [
                  { label: o.vehicles_engaged, value: n(parcEngages) },
                  ...(parcArret > 0 ? [{ label: o.vehicles_down, value: n(parcArret) }] : []),
                ],
              }
            : null,
      },
      {
        key: "stock",
        nav: "equip",
        icon: NAV_ICONS.res,
        label: o.stock,
        vide: o.stock_empty,
        mesure:
          equipment.length > 0
            ? {
                libre: equipment.length - sousSeuil,
                total: equipment.length,
                parts: niveau(equipment.length - sousSeuil, equipment.length, stocksEtat),
                etat: stocksEtat,
                faits: [
                  ...(sousSeuil > 0 ? [{ label: o.stock_low, value: n(sousSeuil), alerte: true }] : []),
                  ...(horsService > 0 ? [{ label: m.equip.cond_oos, value: n(horsService), alerte: true }] : []),
                ],
              }
            : null,
      },
    ];
  }, [t, m, o, n, pct, units, hospitals, fieldHosps, morgues, records, shelters, equipment, peopleDir, meansDir]);
}
