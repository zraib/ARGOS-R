"use client";

// ============================================================================
// IRIS — une pièce de la chaîne : unité, point de tri, établissement, morgue, abri
//
// Un bouton : le choisir suit ses victimes dans le dessin et ouvre son détail.
// Chaque genre de pièce dit ce qui décide pour lui, dans le même gabarit : un nom,
// une jauge quand il a une capacité, et une ligne de chiffres.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { SideMark } from "@/components/console";
import { SIGNAL_EDGE, SIGNAL_FILL, SIGNAL_TEXT, type Signal } from "@/components/console/signal";
import { LEVEL_SIGNAL } from "@/components/dashboards/CareChain";
import { START, START_ORDER } from "@/components/triage/start";
import { levelOf } from "@/lib/dashboards/synthese";
import type { Side } from "@/lib/sides";
import { pieceName, type CareUnit, type Piece } from "@/lib/care-chain";

const UNIT_SIGNAL: Record<CareUnit["state"], Signal> = { named: "idle", ordered: "warn", moving: "info", on_site: "ok", impeded: "crit" };

export interface PieceFacts {
  icon: string;
  signal: Signal;
  side?: Side;
  /** Le chiffre qui décide, en clair. */
  main: string;
  /** Part déjà prise, en pour cent ; absente quand la pièce n'a pas de capacité connue. */
  taken?: number;
  notes: { text: string; signal?: Signal }[];
}

/** Ce qu'une pièce dit d'elle-même. */
export function usePieceFacts(): (p: Piece) => PieceFacts {
  const c = useModules().chaine;
  const { n } = useFormat();
  const gauge = (free: number, total: number) => {
    const taken = total > 0 ? Math.min(100, Math.max(0, Math.round((100 * (total - free)) / total))) : 100;
    return { taken, signal: LEVEL_SIGNAL[levelOf(taken)] };
  };
  return (p) => {
    if ("unit" in p) {
      const { unit } = p;
      return { icon: KPI_ICONS.personnel, signal: UNIT_SIGNAL[unit.state], side: unit.side, main: c.unit.states[unit.state], notes: [{ text: tpl(c.unit.eff, { n: n(unit.eff) }) }] };
    }
    if ("point" in p) {
      const { point } = p;
      const tagged = START_ORDER.reduce((s, k) => s + point.colors[k], 0);
      return {
        icon: NAV_ICONS.triage,
        signal: !point.open ? "idle" : point.waiting > 0 ? "warn" : "ok",
        main: tpl(c.point.tagged, { n: n(tagged) }),
        notes: [
          ...(point.open ? [] : [{ text: c.point.shut }]),
          ...(point.onSite > 0 ? [{ text: tpl(c.point.on_site, { n: n(point.onSite) }) }] : []),
          ...(point.waiting > 0 ? [{ text: tpl(c.point.waiting, { n: n(point.waiting) }), signal: "warn" as const }] : []),
          ...(point.onSite === 0 && point.released > 0 ? [{ text: tpl(c.point.released, { n: n(point.released) }) }] : []),
        ],
      };
    }
    if ("site" in p) {
      const { site } = p;
      const known = site.beds !== null && site.free !== null;
      const g = known ? gauge(site.free!, site.beds!) : { signal: "idle" as const };
      const notes = [
        ...(site.coming > 0 ? [{ text: tpl(c.site.coming, { n: n(site.coming) }), signal: "info" as const }] : []),
        ...(site.asked > 0 ? [{ text: tpl(c.site.asked, { n: n(site.asked) }), signal: "warn" as const }] : []),
        ...(site.reserved > 0 ? [{ text: tpl(c.site.reserved, { n: n(site.reserved) }), signal: "warn" as const }] : []),
        ...(site.admitted > 0 ? [{ text: tpl(c.site.admitted, { n: n(site.admitted) }) }] : []),
      ];
      return {
        icon: site.kind === "field_hospital" ? UI_ICONS.tent : UI_ICONS.beds,
        side: site.side,
        main: known ? tpl(c.site.free, { n: n(site.free!), t: n(site.beds!) }) : site.beds === null ? c.site.untold : c.site.unknown,
        notes: notes.length > 0 ? notes : [{ text: c.site.idle }],
        ...g,
      };
    }
    if ("morgue" in p) {
      const { morgue } = p;
      const known = morgue.capacity !== null && morgue.free !== null;
      return {
        icon: NAV_ICONS.morgue,
        side: morgue.side,
        main: known ? tpl(c.morgue.free, { n: n(morgue.free!), t: n(morgue.capacity!) }) : c.site.untold,
        notes: [
          ...(morgue.mobile ? [{ text: c.morgue.mobile }] : []),
          { text: tpl(c.morgue.bodies, { n: n(morgue.bodies) }) },
          ...(morgue.expected > 0 ? [{ text: tpl(c.morgue.expected, { n: n(morgue.expected) }), signal: "info" as const }] : []),
        ],
        ...(known ? gauge(morgue.free!, morgue.capacity!) : { signal: "idle" as const }),
      };
    }
    const { shelter } = p;
    return {
      icon: NAV_ICONS.shelters,
      side: shelter.side,
      main: tpl(c.shelter.held, { n: n(shelter.occupants), t: n(shelter.capacity) }),
      notes: shelter.supplies === "ok" ? [] : [{ text: c.shelter.supplies[shelter.supplies], signal: shelter.supplies === "critical" ? "crit" : "warn" }],
      ...gauge(shelter.capacity - shelter.occupants, shelter.capacity),
    };
  };
}

export function PieceCard({
  piece,
  facts,
  picked,
  dim,
  onPick,
  onHover,
  hold,
}: {
  piece: Piece;
  facts: PieceFacts;
  picked: boolean;
  /** Une autre pièce est désignée, et celle-ci ne lui est pas reliée. */
  dim: boolean;
  onPick: () => void;
  onHover: (on: boolean) => void;
  hold: (el: HTMLElement | null) => void;
}) {
  return (
    <button
      type="button"
      ref={hold}
      aria-pressed={picked}
      onClick={onPick}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && onHover(false)}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover(true)}
      onBlur={() => onHover(false)}
      className={`relative flex w-full min-w-0 flex-col gap-1.5 rounded-lg border bg-surface py-2.5 pe-2.5 ps-3.5 text-start transition-colors duration-150 [&>*]:transition-opacity [&>*]:duration-150 hover:border-line-strong hover:bg-surface-2 motion-reduce:transition-none motion-reduce:[&>*]:transition-none ${
        picked ? "border-sec bg-surface-2" : "border-line"
      } ${dim ? "[&>*]:opacity-35" : ""}`}
    >
      <span aria-hidden className={`absolute inset-y-2 start-0 w-[3px] rounded-full ${SIGNAL_EDGE[facts.signal]}`} />
      <span className="flex w-full items-start gap-1.5">
        <Icon path={facts.icon} size={14} className="mt-px shrink-0 text-sec" />
        <span dir="auto" className="line-clamp-2 min-w-0 flex-1 text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{pieceName(piece)}</span>
      </span>
      {"point" in piece && <ColorBar piece={piece} />}
      <span className="flex w-full items-center justify-between gap-2">
        <span className="min-w-0 text-xs tabular-nums text-fg-2">{facts.main}</span>
        {facts.side && <SideMark side={facts.side} size="xs" />}
      </span>
      {facts.taken !== undefined && (
        <span className="h-1 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <span className={`block h-full rounded-full ${SIGNAL_FILL[facts.signal]}`} style={{ width: `${facts.taken}%` }} />
        </span>
      )}
      {facts.notes.length > 0 && (
        <span className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] leading-snug tabular-nums">
          {facts.notes.map((x) => (
            <span key={x.text} className={x.signal ? `font-semibold ${SIGNAL_TEXT[x.signal]}` : "text-fg-3"}>{x.text}</span>
          ))}
        </span>
      )}
    </button>
  );
}

/** Les quatre catégories START d'un point, en proportion ; le détail les écrit. */
function ColorBar({ piece }: { piece: Extract<Piece, { stage: "triage" }> }) {
  const { colors } = piece.point;
  if (START_ORDER.every((k) => colors[k] === 0)) return null;
  return (
    <span aria-hidden className="flex h-1.5 w-full gap-px overflow-hidden rounded-full">
      {START_ORDER.filter((k) => colors[k] > 0).map((k) => (
        <span key={k} className={`h-full min-w-[4px] ${START[k].fill} ${START[k].edge}`} style={{ flexGrow: colors[k], flexBasis: 0 }} />
      ))}
    </span>
  );
}
