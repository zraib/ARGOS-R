"use client";

import Link from "next/link";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { itemVisible, navItem } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { Swatch } from "@/components/triage/Category";
import { START_ORDER } from "@/components/triage/start";
import { flowsOf, pieceHref, pieceName, type CareChain, type CareFlow, type Piece } from "@/lib/care-chain";
import type { PieceFacts } from "./PieceCard";

/** Le détail d'une pièce : ses chiffres, d'où viennent ses victimes, où elles vont, et l'écran où elle s'ouvre. */
export function PieceDetail({ piece, facts, chain, nameOf, onClose }: { piece: Piece; facts: PieceFacts; chain: CareChain; nameOf: (key: string) => string; onClose: () => void }) {
  const m = useModules();
  const c = m.chaine;
  const t = m.conduite.triage;
  const { n } = useFormat();
  const ctx = useNavContext();
  const { from, to } = flowsOf(chain.flows, piece.key);
  const target = pieceHref(piece, chain.incidentId);
  const item = target && navItem(target.nav);
  const label = "morgue" in piece ? c.open.morgue : "shelter" in piece ? c.open.shelter : c.open[piece.stage as "rescue" | "triage" | "care"];
  const extra = [
    ...("site" in piece && piece.site.icuFree !== null ? [tpl(c.site.icu, { n: n(piece.site.icuFree) })] : []),
    ...("point" in piece && piece.point.released > 0 ? [tpl(c.point.released, { n: n(piece.point.released) })] : []),
    ...("morgue" in piece ? [tpl(c.morgue.identified, { n: n(piece.morgue.identified) })] : []),
    ...("shelter" in piece && piece.shelter.supplies === "ok" ? [c.shelter.supplies.ok] : []),
  ];
  const ville = "site" in piece ? piece.site.ville : "morgue" in piece ? piece.morgue.ville : "shelter" in piece ? piece.shelter.ville : "";

  return (
    <section aria-label={pieceName(piece)} className="rounded-xl border border-line-strong bg-surface-2/70 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h4 dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">
            {pieceName(piece)}
            {ville && <span className="font-normal text-fg-3"> · {ville}</span>}
          </h4>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-fg-2">
            <span>{facts.main}</span>
            {facts.notes.map((x) => (
              <span key={x.text} className={x.signal ? `font-semibold ${SIGNAL_TEXT[x.signal]}` : ""}>{x.text}</span>
            ))}
            {extra.filter((x) => !facts.notes.some((y) => y.text === x)).map((x) => (
              <span key={x}>{x}</span>
            ))}
          </p>
          {"point" in piece && (
            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-fg-2">
              {START_ORDER.map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <Swatch color={k} className="h-2.5 w-2.5" /> {t.names[k]} {n(piece.point.colors[k])}
                </span>
              ))}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {target && item && itemVisible(item, ctx) && (
            <Link href={target.href} className="btn-secondaire text-[13px] max-lg:min-h-[44px]">{label}</Link>
          )}
          <button type="button" onClick={onClose} aria-label={c.clear} title={c.clear} className="flex h-9 w-9 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg max-lg:h-11 max-lg:w-11">
            <Icon path={UI_ICONS.close} size={15} />
          </button>
        </div>
      </div>
      {piece.stage !== "rescue" && !("shelter" in piece) && (
        <div className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
          {from.length + to.length === 0 && <p className="text-xs text-fg-3">{c.no_flow}</p>}
          <FlowList title={c.from} flows={from} other={(f) => nameOf(f.from)} />
          <FlowList title={c.to} flows={to} other={(f) => nameOf(f.to)} />
        </div>
      )}
    </section>
  );
}

function FlowList({ title, flows, other }: { title: string; flows: readonly CareFlow[]; other: (f: CareFlow) => string }) {
  if (flows.length === 0) return null;
  return (
    <div className="min-w-0">
      <h5 className="surtitre mb-1.5">{title}</h5>
      <ul className="flex flex-col gap-1.5">
        {flows.map((f) => (
          <li key={`${f.from}>${f.to}`} className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
            <span dir="auto" className="min-w-0 break-words text-fg [text-align:match-parent]">{other(f)}</span>
            <FlowWords flow={f} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Un flux en mots : ce qui attend, ce qui roule, ce qui est arrivé. */
export function FlowWords({ flow, arrived = true }: { flow: CareFlow; arrived?: boolean }) {
  const c = useModules().chaine;
  const { n } = useFormat();
  return (
    <span className="flex flex-wrap gap-x-2.5 tabular-nums">
      {flow.asked > 0 && <span className={`font-semibold ${SIGNAL_TEXT.warn}`}>{tpl(c.site.asked, { n: n(flow.asked) })}</span>}
      {flow.reserved > 0 && <span className={`font-semibold ${SIGNAL_TEXT.warn}`}>{tpl(c.site.reserved, { n: n(flow.reserved) })}</span>}
      {flow.coming > 0 && <span className={`font-semibold ${SIGNAL_TEXT.info}`}>{tpl(c.site.coming, { n: n(flow.coming) })}</span>}
      {arrived && flow.arrived > 0 && <span className="text-fg-2">{tpl(c.arrived, { n: n(flow.arrived) })}</span>}
    </span>
  );
}
