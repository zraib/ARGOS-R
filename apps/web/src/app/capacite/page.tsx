"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { SectionLanding } from "@/components/sections/SectionLanding";
import { Icon } from "@/components/ui/Icon";
import { useArgos, useDict, useModules } from "@/lib/store";
import { isReported } from "@/lib/hospitals";
import { itemVisible, navItem, type NavKey } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { DISPO_FILL, dispoLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ETAT_FOND, ETAT_TEXTE, etatSaturation, useNombre, type Etat } from "@/components/opsnet/OpsnetParts";
import { isFree } from "@/lib/registres";

// ============================================================================
// Accueil de la section Capacité — « que puis-je engager maintenant ? »
//
// Dix tuiles, rangées comme les six registres du menu (OPSnet, Hospinet,
// Morgues, Abris, Personnel, Moyens et équipement). Chacune dit ce qui reste
// LIBRE sur ce qui existe, avec une jauge dont la longueur est ce rapport :
// pleine, tout est disponible ; presque vide, il ne reste rien à engager. La
// tuile mène à l'écran qui détaille son chiffre. Les personnes et les véhicules
// viennent des deux recherches de la station (ADR 0032), lues seulement par un
// rôle qui en a le droit.
//
// RIEN N'EST INVENTÉ. Une station qui n'a rien déclaré ne montre pas « 0 sur 0 » :
// la tuile dit qu'il n'y a rien encore. Un établissement qui n'a pas déclaré
// son occupation n'a pas « tous ses lits libres » : il est compté à part, comme
// le fait Hospinet.
// ============================================================================

/** Une part de la jauge : sa largeur (0–100) et sa couleur. */
interface Part {
  pct: number;
  fond: string;
}

/** Un fait sous la jauge : « En alerte 1 ». La pastille le relie à sa part de jauge. */
interface Fait {
  label: string;
  value: string;
  fond?: string;
  /** Le fait signale un manque : il passe au rouge, son libellé le dit déjà. */
  alerte?: boolean;
}

interface Mesure {
  libre: number;
  total: number;
  parts: Part[];
  /** État d'ensemble, écrit devant les faits. Absent quand la jauge est une répartition. */
  etat?: Etat;
  faits: Fait[];
}

interface Tuile {
  key: string;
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

function useTuiles(): Tuile[] {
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

  return useMemo((): Tuile[] => {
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
    const campLibres = fieldHosps.reduce((s, f) => s + Math.max(0, f.cap - f.occ), 0);
    const campEtat = etatSaturation(taux(campTot - campLibres, campTot));

    // Un site plein ou fermé ne reçoit plus : il existe, mais ne compte pas.
    const sitesOuverts = morgues.filter((s) => s.statut !== "closed" && s.statut !== "full");
    const sitesPleins = morgues.filter((s) => s.statut === "full").length;
    const sitesEtat: Etat = sitesOuverts.length === 0 ? "critique" : sitesPleins > 0 ? "tendu" : "ok";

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
        label: o.morgue,
        vide: o.morgue_empty,
        mesure:
          morgues.length > 0
            ? {
                libre: sitesOuverts.length,
                total: morgues.length,
                parts: niveau(sitesOuverts.length, morgues.length, sitesEtat),
                etat: sitesEtat,
                faits: [
                  { label: o.morgue_places, value: n(sitesOuverts.reduce((s, x) => s + x.capacity, 0)) },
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
  }, [t, m, o, n, pct, units, hospitals, fieldHosps, morgues, shelters, equipment, peopleDir, meansDir]);
}

function TuileCapacite({ tuile, href, loading }: { tuile: Tuile; href: string | null; loading: boolean }) {
  const c = useModules().capacite;
  const n = useNombre();
  const { mesure } = tuile;
  const vide = !loading && !mesure;

  const corps = (
    <>
      <span className="flex items-start gap-2.5 max-sm:min-h-[34px]">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sec/10 text-sec max-sm:hidden" aria-hidden>
          <Icon path={tuile.icon} size={16} />
        </span>
        <span className="min-w-0 flex-1 text-[13px] font-medium leading-tight text-fg-2 sm:self-center">{tuile.label}</span>
        {href && (
          <Icon
            path={UI_ICONS.chevronRight}
            size={14}
            strokeWidth={2.2}
            className="mt-0.5 shrink-0 text-fg-3 transition-colors group-hover:text-sec rtl:rotate-180 sm:self-center"
          />
        )}
      </span>

      {loading ? (
        <span className="flex flex-col gap-2.5" aria-hidden>
          <span className="h-[26px] w-24 animate-pulse rounded-md bg-surface-3 motion-reduce:animate-none" />
          <span className="h-1.5 w-full rounded-full bg-surface-3" />
          <span className="h-3 w-2/3 animate-pulse rounded-full bg-surface-3 motion-reduce:animate-none" />
        </span>
      ) : mesure ? (
        <>
          <span className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-[26px] font-semibold leading-none tabular-nums text-fg">{n(mesure.libre)}</span>
            <span className="text-sm tabular-nums text-fg-3">{tpl(c.of_total, { t: n(mesure.total) })}</span>
          </span>
          <span className="flex h-1.5 w-full gap-px overflow-hidden rounded-full bg-surface-3" aria-hidden>
            {mesure.parts.map(
              (p, i) => p.pct > 0 && <span key={i} className={`h-full ${p.fond}`} style={{ width: `${Math.min(100, p.pct)}%` }} />,
            )}
          </span>
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs leading-snug text-fg-2">
            {mesure.etat && <span className={`font-semibold ${ETAT_TEXTE[mesure.etat]}`}>{c.etat[mesure.etat]}</span>}
            {mesure.faits.map((f) => (
              <span key={f.label} className={`inline-flex items-center gap-1.5 ${f.alerte ? ETAT_TEXTE.critique : ""}`}>
                {f.fond && <span className={`h-2 w-2 shrink-0 rounded-sm ${f.fond}`} aria-hidden />}
                {f.label}
                <span className={`font-semibold tabular-nums ${f.alerte ? "" : "text-fg"}`}>{f.value}</span>
              </span>
            ))}
          </span>
        </>
      ) : (
        <>
          <span className="text-[26px] font-semibold leading-none text-fg-3" aria-hidden>
            —
          </span>
          <span className="text-xs leading-snug text-fg-3">{tuile.vide}</span>
        </>
      )}
    </>
  );

  // Une tuile sans donnée garde sa place, en pointillé : on voit ce qui manque.
  const cls = `carte group flex h-full min-w-0 flex-col gap-2.5 p-3 sm:p-3.5 ${vide ? "border-dashed shadow-none" : ""}`;
  return href ? (
    <Link
      href={href}
      aria-busy={loading || undefined}
      className={`${cls} transition-colors duration-150 hover:border-sec/50`}
    >
      {corps}
    </Link>
  ) : (
    <div className={cls} aria-busy={loading || undefined}>
      {corps}
    </div>
  );
}

function VueCapacite() {
  const o = useModules().capacite.overview;
  const ctx = useNavContext();
  const loaded = useArgos((s) => s.domainLoaded);
  const permissions = useArgos((s) => s.permissions);
  const loadPeople = useArgos((s) => s.loadPeople);
  const loadMeans = useArgos((s) => s.loadMeans);
  const tuiles = useTuiles();

  // Les deux recherches de la station, chacune seulement si le rôle la lit
  // (la tranche le vérifie) ; ensuite le flux temps réel les tient à jour.
  useEffect(() => {
    void loadPeople();
    void loadMeans();
  }, [permissions, loadPeople, loadMeans]);

  const vues = tuiles
    .map((tuile) => {
      const it = navItem(tuile.nav);
      return { tuile, href: it && itemVisible(it, ctx) ? it.href : null };
    })
    // Sans accès à l'écran ET sans donnée, rien ne distingue « rien de déclaré »
    // de « rien de lisible pour ce rôle » : la tuile se tait plutôt que de
    // trancher à tort.
    .filter(({ tuile, href }) => href !== null || tuile.mesure !== null);

  if (vues.length === 0) return null;
  const rienDeclare = loaded && vues.every(({ tuile }) => tuile.mesure === null);

  return (
    <div>
      {rienDeclare && <p className="mb-3 max-w-2xl text-[13px] leading-relaxed text-fg-2">{o.nothing}</p>}
      <ul className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {vues.map(({ tuile, href }) => (
          <li key={tuile.key} className="min-w-0">
            <TuileCapacite tuile={tuile} href={href} loading={!loaded} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function CapacitePage() {
  return (
    <SectionLanding area="capacite">
      <VueCapacite />
    </SectionLanding>
  );
}
