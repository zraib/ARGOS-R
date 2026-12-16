"use client";

import { useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TR, TD, TD_MUTED, TD_STRONG } from "@/components/ui/Table";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { AddUnitModal } from "@/components/org/AddEntityModals";
import { dispoLabel } from "@/lib/helpers";
import { unitCounts } from "@/lib/units";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import {
  Champ,
  Chargement,
  Compteur,
  DISPOS,
  EtatUnite,
  GRILLE_CARTES,
  Mesure,
  Recherche,
  UnitCard,
  etatSaturation,
  useNombre,
} from "@/components/opsnet/OpsnetParts";
import type { components } from "@/lib/api-client/openapi";
import type { Unit } from "@/lib/types";
import { CapabilityList } from "@/components/units/CapabilityPicker";
import { MembersPanel, VehiclesPanel, useUnitRoster } from "@/components/roster/RosterPanels";

type EquipItem = components["schemas"]["EquipItem"];
/** Parc lu sur l'API : `null` pendant la lecture, `"denied"` si la lecture est refusée. */
type Park = EquipItem[] | "denied" | null;
type Filtre = "all" | Unit["dispo"];
type Volet = "pers" | "equip" | "veh";

const COND_TONES: Record<EquipItem["cond"], Tone> = { ok: "green", repair: "amber", oos: "red" };

/**
 * Unités — la liste et la fiche d'une unité. Équipement : le parc réel de
 * l'unité (`/equipment-parks/:id/items`). Personnel et véhicules : la liste
 * nominative et le parc de véhicules tenus par le serveur
 * (`/units/:id/members`, `/units/:id/vehicles`, ADR 0026), chacun lu
 * seulement si le rôle en a le droit.
 */
export default function EquipesPage() {
  const units = useArgos((s) => s.units);
  const selUnit = useArgos((s) => s.selUnit);
  const unit = selUnit ? units.find((u) => u.id === selUnit) : null;
  // `key` : passer d'une unité à l'autre rouvre la fiche sur son premier volet.
  return unit ? <FicheUnite key={unit.id} unit={unit} /> : <ListeUnites />;
}

// --- liste ---------------------------------------------------------------------

function ListeUnites() {
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const n = useNombre();
  const units = useArgos((s) => s.units);
  const loaded = useArgos((s) => s.domainLoaded);
  const role = useArgos((s) => s.role);
  const setSelUnit = useArgos((s) => s.setSelUnit);
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);

  const canManage = role === "superadmin" || role === "admin";

  const compte = useMemo(() => unitCounts(units), [units]);
  const vues = useMemo(() => {
    const motif = q.trim().toLocaleLowerCase();
    return units.filter(
      (u) => (filtre === "all" || u.dispo === filtre) && (!motif || `${u.nom} ${u.ville} ${u.cmdt}`.toLocaleLowerCase().includes(motif)),
    );
  }, [units, filtre, q]);

  // Libellés de comptage, accordés au pluriel ; « En alerte » est invariable
  // et se lit comme sur les pastilles.
  const pluriel: Record<Unit["dispo"], string> = { ready: t.ops_ready, standby: dispoLabel("standby", t), deployed: t.ops_deployed };
  const options: SegmentedOption<Filtre>[] = [
    { value: "all", label: c.units.all, count: units.length },
    ...DISPOS.map((k) => ({ value: k, label: pluriel[k], count: compte[k] })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={c.units.kpi_total} value={loaded ? n(units.length) : "—"} icon={NAV_ICONS.units} tint="gray" />
        <StatTile label={t.ops_ready} value={loaded ? n(compte.ready) : "—"} icon={UI_ICONS.check} tint="green" />
        <StatTile label={pluriel.standby} value={loaded ? n(compte.standby) : "—"} icon={UI_ICONS.clock} tint="amber" />
        <StatTile label={t.ops_deployed} value={loaded ? n(compte.deployed) : "—"} icon={UI_ICONS.send} tint="blue" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={options} value={filtre} onChange={setFiltre} label={c.units.filter} />
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
          <Recherche value={q} onChange={setQ} label={c.units.search} className="min-w-0 flex-1 sm:w-72 sm:flex-none" />
          <Compteur n={vues.length} total={units.length} />
          {canManage && (
            <button className="btn-primaire text-sm max-sm:w-full" onClick={() => setAdding(true)}>
              <Icon path={UI_ICONS.plus} size={15} />
              {t.add_unit}
            </button>
          )}
        </div>
      </div>

      {/* Titre de niveau 2, hors écran : les cartes portent des titres de niveau 3. */}
      <section aria-labelledby="liste-unites">
        <h2 id="liste-unites" className="sr-only">
          {t.nav_units}
        </h2>
        {!loaded && units.length === 0 ? (
          <Chargement />
        ) : vues.length === 0 ? (
          <EmptyState carte label={units.length === 0 ? (canManage ? tpl(c.units.empty_manage, { action: t.add_unit }) : c.units.empty) : m.common.none} />
        ) : (
          <ul className={GRILLE_CARTES}>
            {vues.map((u) => (
              <UnitCard key={u.id} unit={u} onOpen={() => setSelUnit(u.id)} />
            ))}
          </ul>
        )}
      </section>

      <AddUnitModal open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

// --- fiche ---------------------------------------------------------------------

function FicheUnite({ unit }: { unit: Unit }) {
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const { n, pct } = useFormat();
  const setSelUnit = useArgos((s) => s.setSelUnit);
  const [volet, setVolet] = useState<Volet>("pers");
  const [park, setPark] = useState<Park>(null);
  const unitId = unit.id;
  const permissions = useArgos((s) => s.permissions);
  const membres = useArgos((s) => s.holderMembers);
  const vehicules = useArgos((s) => s.holderVehicles);

  // La liste nominative et le parc de l'unité ouverte.
  useUnitRoster(unitId);

  useEffect(() => {
    let vivant = true;
    setPark(null);
    void api
      .getParkItems(unitId)
      .then((res) => {
        if (vivant) setPark(Array.isArray(res.data) ? res.data : "denied");
      })
      .catch(() => {
        if (vivant) setPark("denied");
      });
    return () => {
      vivant = false;
    };
  }, [unitId]);

  const items = Array.isArray(park) ? park : [];
  // Un volet n'apparaît que pour un rôle qui le lit (matrice du serveur) ; droits encore inconnus : tous.
  const lit = (permission: string) => permissions === null || mayRead(permissions, permission);
  const volets: SegmentedOption<Volet>[] = [
    { value: "pers" as const, label: t.personnel, count: membres?.holderId === unitId && membres.holderKind === "unit" ? membres.members.length : undefined },
    { value: "equip" as const, label: t.equipment, count: Array.isArray(park) ? park.length : undefined },
    { value: "veh" as const, label: t.vehicles, count: vehicules?.holderId === unitId && vehicules.holderKind === "unit" ? vehicules.vehicles.length : undefined },
  ].filter((o) => lit(o.value === "pers" ? "personnel:view" : "equipment:view"));
  const courant: Volet | null = volets.some((o) => o.value === volet) ? volet : volets[0]?.value ?? null;

  return (
    <div className="flex flex-col gap-4">
      <section className="carte flex flex-col gap-4 p-4" aria-labelledby="fiche-unite">
        <div className="flex items-start gap-3">
          <button
            type="button"
            aria-label={t.back}
            title={t.back}
            className="cible-tactile -ms-1.5 flex shrink-0 items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
            onClick={() => setSelUnit(null)}
          >
            <Icon path={UI_ICONS.arrowLeft} size={16} strokeWidth={2} className="rtl:rotate-180" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 id="fiche-unite" dir="auto" className="break-words text-lg font-semibold leading-tight tracking-tight text-fg [text-align:match-parent]">
              {unit.nom}
            </h2>
            <p dir="auto" className="mt-0.5 break-words text-[13px] text-fg-2 [text-align:match-parent]">{unit.ville}</p>
          </div>
          <span className="mt-1 shrink-0">
            <EtatUnite dispo={unit.dispo} />
          </span>
        </div>
        {/* Libellé puis valeur, dans l'ordre de lecture : une jauge n'entre pas dans une liste de définitions. */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
            <p className="text-xs text-fg-2">{t.ops_strength}</p>
            <p className="mt-1 text-2xl font-semibold leading-none tabular-nums text-fg">{n(unit.eff)}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
            <p className="text-xs text-fg-2">{t.ops_commander}</p>
            <p dir="auto" className="mt-1 break-words text-sm font-semibold leading-tight text-fg [text-align:match-parent]">{unit.cmdt}</p>
          </div>
          <div className="col-span-2 rounded-xl border border-line bg-surface-2 px-3 py-2.5 lg:col-span-1">
            <Mesure label={t.ops_readiness} value={pct(unit.readiness)} pct={unit.readiness} etat={etatSaturation(100 - unit.readiness)} />
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-xs text-fg-2">{c.units.capabilities}</p>
          <CapabilityList value={unit.capabilities} />
        </div>
      </section>

      {courant && (
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={volets} value={courant} onChange={setVolet} label={c.units.tabs} />
        </div>
      )}

      {courant === "pers" && <MembersPanel />}
      {courant === "veh" && <VehiclesPanel />}

      {courant === "equip" && park === null && <Chargement />}
      {courant === "equip" && park === "denied" && <EmptyState carte label={t.not_provided} />}
      {courant === "equip" && Array.isArray(park) && items.length === 0 && <EmptyState carte label={m.resp.e_empty} />}

      {/* Tableau : à partir de `md`, quatre colonnes redeviennent lisibles. */}
      {courant === "equip" && items.length > 0 && (
        <div className="hidden md:block">
          <Table caption={c.units.equipment_caption} headers={[t.h_desig, t.h_cat, t.h_qty, t.h_state]}>
            {items.map((e) => {
              const low = e.stock < e.threshold;
              return (
                <tr key={e.id} className={TR}>
                  <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{e.desig}</td>
                  <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{e.cat}</td>
                  <td className={`${TD} font-mono text-xs tabular-nums ${low ? "font-semibold text-red-700 dark:text-danger-400" : "text-fg-2"}`}>{n(e.stock)}</td>
                  <td className={TD}>
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <Pill tone={COND_TONES[e.cond]} label={m.resp.equip_cond[e.cond]} />
                      {low && <Pill tone="red" label={m.resp.e_low} />}
                    </span>
                  </td>
                </tr>
              );
            })}
          </Table>
        </div>
      )}

      {/* Sous `md` : une carte par article — mêmes colonnes, aucune donnée perdue. */}
      {courant === "equip" && items.length > 0 && (
        <ul className="flex flex-col gap-2 md:hidden">
          {items.map((e) => {
            const low = e.stock < e.threshold;
            return (
              <li key={e.id} className="carte flex flex-col gap-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span dir="auto" className="min-w-0 break-words text-sm font-semibold text-fg">{e.desig}</span>
                  <span className="shrink-0">
                    <Pill tone={COND_TONES[e.cond]} label={m.resp.equip_cond[e.cond]} />
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  <Champ label={t.h_cat}>
                    <span dir="auto">{e.cat}</span>
                  </Champ>
                  <Champ label={t.h_qty}>
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <span className={`font-mono tabular-nums ${low ? "font-semibold text-red-700 dark:text-danger-400" : ""}`}>{n(e.stock)}</span>
                      {low && <Pill tone="red" label={m.resp.e_low} size="sm" />}
                    </span>
                  </Champ>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
