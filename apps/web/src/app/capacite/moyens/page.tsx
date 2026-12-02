"use client";

import { useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { type EquipCondition, type MovementType } from "@/lib/data/modules";
import { StatTile } from "@/components/ui/StatTile";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Champ, Chargement, Compteur, ETAT_TEXTE, Recherche, useNombre } from "@/components/opsnet/OpsnetParts";

const CONDITION: Record<EquipCondition, { tone: Tone; key: "cond_ok" | "cond_repair" | "cond_oos" }> = {
  ok: { tone: "green", key: "cond_ok" },
  repair: { tone: "amber", key: "cond_repair" },
  oos: { tone: "red", key: "cond_oos" },
};
const MOVE: Record<MovementType, Tone> = { in: "green", out: "amber", transfer: "blue" };

/** Le catalogue entier, ses seules références sous le seuil, ou le journal des mouvements. */
type Vue = "catalog" | "alerts" | "movements";

/**
 * Inventaire — articles et mouvements tirés du catalogue (`/catalog`) ; aucune
 * route ne sert encore le journal des mouvements de stock. Sans données : un
 * état vide par vue.
 */
export default function InventairePage() {
  const catalog = useArgos((s) => s.catalog);
  const loaded = useArgos((s) => s.domainLoaded);
  const EQUIPMENT = catalog.equipment;
  const MOVEMENTS = catalog.movements;
  const m = useModules();
  const t = useDict();
  const c = m.capacite;
  const n = useNombre();
  const [vue, setVue] = useState<Vue>("catalog");
  const [q, setQ] = useState("");

  const refs = EQUIPMENT.length;
  const okCount = EQUIPMENT.filter((e) => e.cond === "ok").length;
  const oosCount = EQUIPMENT.filter((e) => e.cond === "oos").length;
  const alerts = EQUIPMENT.filter((e) => e.stock < e.threshold).length;

  const rows = useMemo(() => {
    const motif = q.trim().toLowerCase();
    return EQUIPMENT.filter((e) => (vue !== "alerts" || e.stock < e.threshold) && (!motif || `${e.desig}${e.cat}${e.unit}${e.id}`.toLowerCase().includes(motif)));
  }, [q, vue, EQUIPMENT]);
  const moves = useMemo(() => {
    const motif = q.trim().toLowerCase();
    return motif ? MOVEMENTS.filter((mv) => `${mv.item} ${mv.from} ${mv.to} ${mv.by} ${mv.date}`.toLowerCase().includes(motif)) : MOVEMENTS;
  }, [q, MOVEMENTS]);

  const enLecture = !loaded && refs === 0 && MOVEMENTS.length === 0;
  const chiffre = (v: number) => (enLecture ? "—" : n(v));
  const options: SegmentedOption<Vue>[] = [
    { value: "catalog", label: m.equip.tab_catalog, count: refs },
    { value: "alerts", label: c.equip.tab_alerts, count: alerts },
    { value: "movements", label: m.equip.tab_movements, count: MOVEMENTS.length },
  ];
  const moveLabel = (type: MovementType) => (type === "in" ? m.equip.mv_in : type === "out" ? m.equip.mv_out : m.equip.mv_transfer);
  const bas = `font-semibold ${ETAT_TEXTE.critique}`;

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.equip.kpi_refs} value={chiffre(refs)} icon={NAV_ICONS.res} tint="gray" />
        <StatTile label={m.equip.kpi_ok} value={chiffre(okCount)} icon={UI_ICONS.check} tint="green" />
        <StatTile label={m.equip.kpi_alerts} value={chiffre(alerts)} icon={UI_ICONS.alert} tint={alerts > 0 ? "danger" : "gray"} />
        <StatTile label={m.equip.cond_oos} value={chiffre(oosCount)} icon={UI_ICONS.power} tint={oosCount > 0 ? "danger" : "gray"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={options} value={vue} onChange={setVue} label={c.equip.views} />
        <div className="flex min-w-0 items-center gap-2 max-sm:w-full sm:ms-auto">
          <Recherche value={q} onChange={setQ} label={c.equip.search} className="min-w-0 flex-1 sm:w-72 sm:flex-none" />
          {vue === "movements" ? <Compteur n={moves.length} total={MOVEMENTS.length} /> : <Compteur n={rows.length} total={refs} />}
        </div>
      </div>

      {enLecture ? (
        <Chargement />
      ) : vue !== "movements" ? (
        <>
          {rows.length === 0 && <EmptyState carte label={refs === 0 ? m.equip.empty : vue === "alerts" && !q.trim() ? c.equip.alerts_empty : m.common.none} />}

          {/* Tableau : à partir de `md`, la densité redevient lisible. */}
          {rows.length > 0 && (
            <div className="hidden md:block">
              <Table caption={c.equip.catalog_caption} headers={[m.common.ref, m.equip.col_item, m.common.unit, m.equip.col_stock, m.equip.col_threshold, m.common.status]}>
                {rows.map((e) => {
                  const low = e.stock < e.threshold;
                  const cond = CONDITION[e.cond];
                  return (
                    <tr key={e.id} className={TR}>
                      <td className={TD_MONO}>{e.id}</td>
                      <td className={TD_STRONG}>
                        {e.desig}
                        <span className="ms-2 text-xs font-normal text-fg-3">{e.cat}</span>
                      </td>
                      <td className={TD_MUTED}>{e.unit}</td>
                      <td className={TD}>
                        <span className="inline-flex items-center gap-2">
                          <span className={`font-mono text-xs tabular-nums ${low ? bas : "text-fg-2"}`}>{n(e.stock)}</span>
                          {/* « Stock bas » est écrit : le rouge du chiffre ne suffirait pas à le dire. */}
                          {low && <Pill tone="red" label={m.equip.low_stock} />}
                        </span>
                      </td>
                      <td className={TD_MONO}>{n(e.threshold)}</td>
                      <td className={TD}>
                        <Pill tone={cond.tone} label={m.equip[cond.key]} />
                      </td>
                    </tr>
                  );
                })}
              </Table>
            </div>
          )}

          {/* Sous `md` : une carte par référence — mêmes colonnes, rien de perdu. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((e) => {
              const low = e.stock < e.threshold;
              const cond = CONDITION[e.cond];
              return (
                <li key={e.id} className="carte flex flex-col gap-2.5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="break-words text-sm font-semibold text-fg">{e.desig}</div>
                      <div className="mt-0.5 text-xs text-fg-2">{e.cat}</div>
                    </div>
                    <span className="shrink-0">
                      <Pill tone={cond.tone} label={m.equip[cond.key]} />
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                    <Champ label={m.common.ref} mono>
                      {e.id}
                    </Champ>
                    <Champ label={m.common.unit}>{e.unit}</Champ>
                    <Champ label={m.equip.col_stock}>
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span className={`font-mono tabular-nums ${low ? bas : ""}`}>{n(e.stock)}</span>
                        {low && <Pill tone="red" label={m.equip.low_stock} size="sm" />}
                      </span>
                    </Champ>
                    <Champ label={m.equip.col_threshold} mono>
                      {n(e.threshold)}
                    </Champ>
                  </dl>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          {moves.length === 0 && <EmptyState carte label={MOVEMENTS.length === 0 ? m.equip.mv_empty : m.common.none} />}

          {/* Tableau : à partir de `md`, la densité redevient lisible. */}
          {moves.length > 0 && (
            <div className="hidden md:block">
              <Table caption={c.equip.movements_caption} headers={[m.common.date, m.equip.col_type, m.equip.col_item, t.h_qty, m.equip.col_from, m.equip.col_to, m.common.author]}>
                {moves.map((mv) => (
                  <tr key={mv.id} className={TR}>
                    <td className={TD_MONO}>{mv.date}</td>
                    <td className={TD}>
                      <Pill tone={MOVE[mv.type]} label={moveLabel(mv.type)} />
                    </td>
                    <td className={TD_STRONG}>{mv.item}</td>
                    <td className={`${TD} font-mono text-xs tabular-nums text-fg-2`}>{n(mv.qty)}</td>
                    <td className={TD_MUTED}>{mv.from}</td>
                    <td className={TD_MUTED}>{mv.to}</td>
                    <td className={TD_MUTED}>{mv.by}</td>
                  </tr>
                ))}
              </Table>
            </div>
          )}

          {/* Sous `md` : une carte par mouvement. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {moves.map((mv) => (
              <li key={mv.id} className="carte flex flex-col gap-2.5 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words text-sm font-semibold text-fg">{mv.item}</span>
                  <span className="shrink-0">
                    <Pill tone={MOVE[mv.type]} label={moveLabel(mv.type)} />
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                  <Champ label={m.common.date} mono>
                    {mv.date}
                  </Champ>
                  <Champ label={t.h_qty} mono>
                    {n(mv.qty)}
                  </Champ>
                  <Champ label={m.equip.col_from}>{mv.from}</Champ>
                  <Champ label={m.equip.col_to}>{mv.to}</Champ>
                  <Champ label={m.common.author}>{mv.by}</Champ>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
