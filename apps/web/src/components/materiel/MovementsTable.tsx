"use client";

// ============================================================================
// IRIS — le journal des mouvements de stock, en lignes ou en cartes (ADR 0025)
//
// Le même tableau dans « Moyens et équipement » (tous les parcs) et dans la
// fiche d'un parc (les siens) : qui a sorti quoi, vers où, et ce qui reste.
// ============================================================================

import { useDict, useModules } from "@/lib/store";
import type { MovementType, StockMovement } from "@/lib/inventory";
import { useFormat } from "@/lib/i18n/useFormat";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { Champ } from "@/components/opsnet/OpsnetParts";

const MOVE: Record<MovementType, Tone> = { in: "green", out: "amber", transfer: "blue", adjust: "gray" };

export function MovementsTable({ moves }: { moves: readonly StockMovement[] }) {
  const m = useModules();
  const t = useDict();
  const c = m.capacite;
  const f = useFormat();
  const n = f.n;
  const moveLabel = (mv: StockMovement) =>
    mv.type === "in"
      ? m.equip.mv_in
      : mv.type === "out"
        ? m.equip.mv_out
        : mv.type === "transfer"
          ? m.equip.mv_transfer
          : mv.cause === "created"
            ? c.equip.cause_created
            : mv.cause === "removed"
              ? c.equip.cause_removed
              : c.equip.mv_adjust;
  /** Quantité affichée : l'écart signé pour une correction, sinon la quantité déplacée. */
  const qtyOf = (mv: StockMovement) => (mv.type === "adjust" ? `${mv.delta > 0 ? "+" : "−"}${n(Math.abs(mv.delta))}` : n(mv.qty));
  const lieu = (v: string) => v || "—";

  return (
    <>
      {/* Tableau : à partir de `md`, la densité redevient lisible. */}
      {moves.length > 0 && (
        <div className="hidden md:block">
          <Table
            caption={c.equip.movements_caption}
            headers={[m.common.date, m.equip.col_type, m.equip.col_item, t.h_qty, m.equip.col_from, m.equip.col_to, c.equip.col_after, m.common.author]}
          >
            {moves.map((mv) => (
              <tr key={mv.id} className={TR}>
                <td className={`${TD_MONO} whitespace-nowrap`}>{f.dayTime(mv.at)}</td>
                <td className={TD}>
                  <Pill tone={MOVE[mv.type]} label={moveLabel(mv)} />
                </td>
                <td className={TD_STRONG}>
                  {mv.item}
                  <span className="ms-2 font-mono text-xs font-normal text-fg-3">{mv.id}</span>
                  {mv.note && <span className="mt-0.5 block text-xs font-normal text-fg-2">{mv.note}</span>}
                </td>
                <td className={`${TD} font-mono text-xs tabular-nums text-fg-2`}>
                  {/* Le signe reste devant le chiffre, même en arabe. */}
                  <bdi dir="ltr">{qtyOf(mv)}</bdi>
                </td>
                <td className={TD_MUTED}>{lieu(mv.from)}</td>
                <td className={TD_MUTED}>{lieu(mv.to)}</td>
                <td className={TD_MONO}>{n(mv.stockAfter)}</td>
                <td className={TD_MUTED}>{mv.byName || mv.by}</td>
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
              <div className="min-w-0">
                <div className="break-words text-sm font-semibold text-fg">{mv.item}</div>
                {mv.note && <div className="mt-0.5 break-words text-xs text-fg-2">{mv.note}</div>}
              </div>
              <span className="shrink-0">
                <Pill tone={MOVE[mv.type]} label={moveLabel(mv)} />
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              <Champ label={m.common.date} mono>
                {f.dayTime(mv.at)}
              </Champ>
              <Champ label={t.h_qty} mono>
                <bdi dir="ltr">{qtyOf(mv)}</bdi>
              </Champ>
              <Champ label={m.equip.col_from}>{lieu(mv.from)}</Champ>
              <Champ label={m.equip.col_to}>{lieu(mv.to)}</Champ>
              <Champ label={c.equip.col_after} mono>
                {n(mv.stockAfter)}
              </Champ>
              <Champ label={m.common.author}>{mv.byName || mv.by}</Champ>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
