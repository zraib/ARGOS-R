"use client";

// ============================================================================
// IRIS — résultats de la recherche des moyens : véhicules et matériel des
// parcs, avec une sélection commune (ADR 0032)
//
// Un départ réel mêle des véhicules et du matériel (une ambulance, deux
// tentes, un groupe électrogène) : la sélection traverse les deux tableaux et
// part d'un seul geste vers un incident. Seuls les véhicules libres et le
// matériel en stock partent ; les autres lignes choisies sont laissées de
// côté et l'écran le dit. Les véhicules engagés choisis se libèrent d'ici.
// Tableau à partir de `md`, une carte par ligne en dessous.
// ============================================================================

import { useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill } from "@/components/ui/Pill";
import { Table, TR, TD, TD_MONO, TD_MUTED } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { Champ, useNombre } from "@/components/opsnet/OpsnetParts";
import { VehicleStatusPill } from "@/components/roster/RosterParts";
import { SelectBox, SelectionBar, useEngagementRights } from "@/components/registres/RegistresParts";
import { AssignModal } from "@/components/registres/AssignModal";
import { ReleaseModal } from "@/components/registres/ReleaseModal";
import { isFree, pickOfStock, pickOfVehicle, type Pick, type ReleaseTarget, type StockEntry, type VehicleCard } from "@/lib/registres";
import { isLow, stockEngageable } from "@/lib/materiel";
import { CondPill, HolderCell } from "@/components/materiel/MaterielParts";

type Geste = { kind: "assign"; picks: Pick[]; skipped: number } | { kind: "release"; targets: ReleaseTarget[] } | null;

const vKey = (id: string) => `v:${id}`;
const sKey = (id: string) => `s:${id}`;

/** Le nom d'une ligne qui ouvre sa fiche. */
function Ouvrir({ label, onClick, children, mono }: { label: string; onClick: () => void; children: string; mono?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`text-start font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline ${mono ? "font-mono tabular-nums" : ""}`}
      onClick={onClick}
    >
      <bdi>{children}</bdi>
    </button>
  );
}

/** L'incident d'un véhicule engagé, sous sa pastille. */
function SurIncident({ label }: { label?: string }) {
  if (!label) return null;
  return (
    <span dir="auto" className="mt-1 block max-w-[14rem] truncate text-[11px] text-fg-2 [text-align:match-parent]" title={label}>
      <bdi>{label}</bdi>
    </span>
  );
}

export function MeansResults({
  vehicles,
  stock,
  canAssign: serverAssign,
  canRelease: serverRelease,
  onOpenVehicle,
  onOpenStock,
}: {
  vehicles: readonly VehicleCard[];
  stock: readonly StockEntry[];
  canAssign: boolean;
  canRelease: boolean;
  onOpenVehicle: (id: string) => void;
  onOpenStock: (s: StockEntry) => void;
}) {
  const m = useModules();
  const d = m.materiel;
  const r = m.capacite.roster;
  const reg = m.registres;
  const n = useNombre();
  const rights = useEngagementRights();
  const canAssign = serverAssign && rights.canAssign;
  const canRelease = serverRelease && rights.canRelease;
  const selectable = canAssign || canRelease;
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [geste, setGeste] = useState<Geste>(null);

  const toggle = (key: string, on: boolean) =>
    setSel((cur) => {
      const next = new Set(cur);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  const setAll = (keys: string[], on: boolean) =>
    setSel((cur) => {
      const next = new Set(cur);
      for (const k of keys) {
        if (on) next.add(k);
        else next.delete(k);
      }
      return next;
    });
  const clear = () => setSel(new Set());

  // La sélection ne garde que des lignes encore montrées et encore existantes.
  const chosenV = vehicles.filter((v) => sel.has(vKey(v.id)));
  const chosenS = stock.filter((s) => sel.has(sKey(s.id)));
  const count = chosenV.length + chosenS.length;
  const freeV = chosenV.filter(isFree);
  const freeS = chosenS.filter((s) => stockEngageable(s) > 0);
  const picks = [...freeV.map(pickOfVehicle), ...freeS.map((s) => pickOfStock(s, 1))];
  const skipped = count - picks.length;
  const engagedV = canRelease ? chosenV.filter((v) => v.engagement) : [];
  const allV = vehicles.length > 0 && vehicles.every((v) => sel.has(vKey(v.id)));
  const allS = stock.length > 0 && stock.every((s) => sel.has(sKey(s.id)));
  const bas = "font-semibold text-red-700 dark:text-danger-400";

  if (vehicles.length === 0 && stock.length === 0) return <EmptyState carte label={d.empty_results} />;

  const vHeaders = [r.col_plate, r.col_kind, r.col_model, d.col_holder, r.col_vstatus];
  const sHeaders = [m.equip.col_item, d.col_park, m.equip.col_stock, m.equip.col_threshold, d.col_engaged, d.col_cond];

  return (
    <div className="flex flex-col gap-5">
      {selectable && count === 0 && <p className="text-xs text-fg-3">{d.select_hint}</p>}

      {vehicles.length > 0 && (
        <section aria-labelledby="moyens-vehicules" className="flex flex-col gap-2">
          <h2 id="moyens-vehicules" className="flex items-baseline gap-2 text-sm font-semibold text-fg">
            {d.vehicles_title}
            <span className="text-xs font-normal tabular-nums text-fg-3">{n(vehicles.length)}</span>
          </h2>
          <div className="hidden md:block">
            <Table
              caption={d.vehicles_caption}
              headers={selectable ? [<SelectBox key="all" checked={allV} onChange={(on) => setAll(vehicles.map((v) => vKey(v.id)), on)} label={reg.select_all} />, ...vHeaders] : vHeaders}
            >
              {vehicles.map((v) => (
                <tr key={v.id} className={TR}>
                  {selectable && (
                    <td className="w-10 px-4 py-2.5">
                      <SelectBox checked={sel.has(vKey(v.id))} onChange={(on) => toggle(vKey(v.id), on)} label={tpl(reg.select_row, { label: v.plate })} />
                    </td>
                  )}
                  <td className={TD}>
                    <Ouvrir label={tpl(r.open_vehicle, { plate: v.plate })} onClick={() => onOpenVehicle(v.id)} mono>{v.plate}</Ouvrir>
                  </td>
                  <td className={TD_MUTED}>{r.vehicle_kind[v.kind]}</td>
                  <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}><bdi>{v.model || "—"}</bdi></td>
                  <td className={`${TD} max-w-[16rem]`}><HolderCell name={v.holderName} city={v.holderCity} /></td>
                  <td className={TD}>
                    <VehicleStatusPill status={v.status} />
                    <SurIncident label={v.engagement?.incidentLabel} />
                  </td>
                </tr>
              ))}
            </Table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {vehicles.map((v) => (
              <li key={v.id} className="carte flex flex-col gap-2.5 p-3">
                <div className="flex items-start justify-between gap-2">
                  {selectable && (
                    <span className="-ms-2 -mt-2 shrink-0">
                      <SelectBox checked={sel.has(vKey(v.id))} onChange={(on) => toggle(vKey(v.id), on)} label={tpl(reg.select_row, { label: v.plate })} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <Ouvrir label={tpl(r.open_vehicle, { plate: v.plate })} onClick={() => onOpenVehicle(v.id)} mono>{v.plate}</Ouvrir>
                    <div dir="auto" className="mt-0.5 text-xs text-fg-2 [text-align:match-parent]">
                      <bdi>{[r.vehicle_kind[v.kind], v.model].filter(Boolean).join(" · ")}</bdi>
                    </div>
                  </div>
                  <span className="shrink-0">
                    <VehicleStatusPill status={v.status} />
                  </span>
                </div>
                <dl className="grid grid-cols-1 gap-y-2">
                  {v.engagement?.incidentLabel && (
                    <Champ label={d.col_incident}>
                      <span dir="auto" className="block [text-align:match-parent]">
                        <bdi>{v.engagement.incidentLabel}</bdi>
                      </span>
                    </Champ>
                  )}
                  <Champ label={d.col_holder}>
                    <HolderCell name={v.holderName} city={v.holderCity} />
                  </Champ>
                </dl>
              </li>
            ))}
          </ul>
        </section>
      )}

      {stock.length > 0 && (
        <section aria-labelledby="moyens-materiel" className="flex flex-col gap-2">
          <h2 id="moyens-materiel" className="flex items-baseline gap-2 text-sm font-semibold text-fg">
            {d.stock_title}
            <span className="text-xs font-normal tabular-nums text-fg-3">{n(stock.length)}</span>
          </h2>
          <div className="hidden md:block">
            <Table
              caption={d.stock_caption}
              headers={selectable ? [<SelectBox key="all" checked={allS} onChange={(on) => setAll(stock.map((s) => sKey(s.id)), on)} label={reg.select_all} />, ...sHeaders] : sHeaders}
            >
              {stock.map((s) => {
                const low = isLow(s);
                return (
                  <tr key={s.id} className={TR}>
                    {selectable && (
                      <td className="w-10 px-4 py-2.5">
                        <SelectBox checked={sel.has(sKey(s.id))} onChange={(on) => toggle(sKey(s.id), on)} label={tpl(reg.select_row, { label: s.desig })} />
                      </td>
                    )}
                    <td dir="auto" className={`${TD} [text-align:match-parent]`}>
                      <Ouvrir label={tpl(d.open_stock, { item: s.desig, park: s.unitName })} onClick={() => onOpenStock(s)}>{s.desig}</Ouvrir>
                      <span className="block text-[11px] text-fg-3">
                        <bdi>{s.cat}</bdi> · <span className="font-mono">{s.id}</span>
                      </span>
                    </td>
                    <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}><bdi>{s.unitName}</bdi></td>
                    <td className={TD}>
                      <span className="inline-flex items-center gap-2">
                        <span className={`font-mono text-xs tabular-nums ${low ? bas : "text-fg-2"}`}>{n(s.stock)}</span>
                        {low && <Pill tone="red" label={m.equip.low_stock} size="sm" />}
                      </span>
                    </td>
                    <td className={TD_MONO}>{n(s.threshold)}</td>
                    <td className={TD_MONO}>{s.engaged > 0 ? n(s.engaged) : "—"}</td>
                    <td className={TD}><CondPill cond={s.cond} /></td>
                  </tr>
                );
              })}
            </Table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {stock.map((s) => {
              const low = isLow(s);
              return (
                <li key={s.id} className="carte flex flex-col gap-2.5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    {selectable && (
                      <span className="-ms-2 -mt-2 shrink-0">
                        <SelectBox checked={sel.has(sKey(s.id))} onChange={(on) => toggle(sKey(s.id), on)} label={tpl(reg.select_row, { label: s.desig })} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <Ouvrir label={tpl(d.open_stock, { item: s.desig, park: s.unitName })} onClick={() => onOpenStock(s)}>{s.desig}</Ouvrir>
                      <div dir="auto" className="mt-0.5 text-xs text-fg-2 [text-align:match-parent]"><bdi>{s.cat}</bdi></div>
                    </div>
                    <span className="shrink-0"><CondPill cond={s.cond} /></span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                    <Champ label={d.col_park}><bdi>{s.unitName}</bdi></Champ>
                    <Champ label={m.equip.col_stock}>
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span className={`font-mono tabular-nums ${low ? bas : ""}`}>{n(s.stock)}</span>
                        {low && <Pill tone="red" label={m.equip.low_stock} size="sm" />}
                      </span>
                    </Champ>
                    <Champ label={m.equip.col_threshold} mono>{n(s.threshold)}</Champ>
                    <Champ label={d.col_engaged} mono>{s.engaged > 0 ? n(s.engaged) : "—"}</Champ>
                  </dl>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {selectable && (
        <SelectionBar
          count={count}
          onClear={clear}
          onAssign={canAssign && picks.length > 0 ? () => setGeste({ kind: "assign", picks, skipped }) : undefined}
          extra={
            engagedV.length > 0 ? (
              <button
                type="button"
                className="btn-discret text-sm max-lg:min-h-[44px]"
                onClick={() =>
                  setGeste({
                    kind: "release",
                    targets: engagedV.map((v) => ({ id: v.engagement!.engagementId, kind: "vehicle", label: v.plate, detail: v.model, incidentLabel: v.engagement!.incidentLabel, qty: 1 })),
                  })
                }
              >
                <Icon path={UI_ICONS.check} size={14} />
                {engagedV.length === 1 ? reg.release.title : tpl(reg.release.title_n, { n: String(engagedV.length) })}
              </button>
            ) : undefined
          }
        />
      )}

      {geste?.kind === "assign" && <AssignModal picks={geste.picks} skipped={geste.skipped} onClose={() => setGeste(null)} onDone={clear} />}
      {geste?.kind === "release" && <ReleaseModal targets={geste.targets} onClose={() => setGeste(null)} onDone={clear} />}
    </div>
  );
}
