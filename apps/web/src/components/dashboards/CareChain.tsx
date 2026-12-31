"use client";

// ============================================================================
// IRIS — schéma de la chaîne de prise en charge
//
// Le parcours d'une victime, de l'équipe qui part au lieu qui la reçoit, et ce
// qui reste libre à chaque maillon. Une chaîne vaut son maillon le plus
// chargé : il est nommé en tête et marqué dans le dessin. Chaque maillon mène
// au registre qui le détaille.
//
// Au bureau, quatre étapes côte à côte reliées par des traits ; au téléphone,
// elles se suivent de haut en bas.
// ============================================================================

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { SIGNAL_EDGE, SIGNAL_FILL, SIGNAL_TEXT, type Signal } from "@/components/console/signal";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { SIGNAL_STROKE } from "@/components/dashboards/parts";
import { tightestLink, type ChainLink, type Level, type LinkKey } from "@/lib/dashboards/synthese";

type StageKey = "rescue" | "evac" | "care" | "after";

const STAGES: readonly { key: StageKey; links: readonly LinkKey[] }[] = [
  { key: "rescue", links: ["rescue"] },
  { key: "evac", links: ["evac"] },
  { key: "care", links: ["field", "beds", "icu"] },
  { key: "after", links: ["shelter", "morgue"] },
];

const ICON: Record<LinkKey, string> = {
  rescue: KPI_ICONS.personnel,
  evac: UI_ICONS.ambulance,
  field: UI_ICONS.tent,
  beds: UI_ICONS.beds,
  icu: UI_ICONS.heart,
  shelter: NAV_ICONS.shelters,
  morgue: NAV_ICONS.morgue,
};

export const LEVEL_SIGNAL: Record<Level, Signal> = { ok: "ok", tight: "warn", full: "crit" };

/** Le centre d'un maillon dans sa colonne, en pour cent : les cases d'une étape ont toutes la même hauteur, chaque maillon au milieu de la sienne. */
const center = (i: number, n: number) => (100 * (i + 0.5)) / n;

/** Les traits d'une étape à la suivante : chaque maillon de gauche alimente ceux de droite. */
function Wires({ from, to, rtl }: { from: readonly ChainLink[]; to: readonly ChainLink[]; rtl: boolean }) {
  return (
    <div dir="ltr" className={`relative h-full w-full ${rtl ? "-scale-x-100" : ""}`} aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        {from.flatMap((a, i) =>
          to.map((b, j) => {
            const [y0, y1] = [center(i, from.length), center(j, to.length)];
            const tense = b.level !== "ok";
            return (
              <path
                key={`${a.key}-${b.key}`}
                d={`M0,${y0}C50,${y0} 50,${y1} 100,${y1}`}
                fill="none"
                stroke={tense ? SIGNAL_STROKE[LEVEL_SIGNAL[b.level]] : "rgb(var(--line-strong))"}
                strokeWidth={tense ? 2 : 1.25}
                strokeOpacity={from.length > 1 && tense ? 0.7 : 1}
                vectorEffect="non-scaling-stroke"
              />
            );
          }),
        )}
      </svg>
      {to.map((b, j) => (
        <span
          key={b.key}
          className="absolute end-0 h-0 w-0 -translate-y-1/2 border-y-[4px] border-s-[6px] border-y-transparent"
          style={{ top: `${center(j, to.length)}%`, borderInlineStartColor: b.level !== "ok" ? SIGNAL_STROKE[LEVEL_SIGNAL[b.level]] : "rgb(var(--line-strong))" }}
        />
      ))}
    </div>
  );
}

export function CareChain({ chain, hrefOf, actions }: { chain: readonly ChainLink[]; hrefOf: (key: LinkKey) => string | null; actions?: ReactNode }) {
  const m = useModules();
  const d = m.tableaux;
  const c = d.ov.chain;
  const etat = m.capacite.etat;
  const { n, pct } = useFormat();
  const rtl = useArgos((s) => s.lang) === "ar";
  const worst = tightestLink(chain);
  const label = (l: ChainLink) => c.links[l.key];
  const state: Record<Level, string> = { ok: etat.ok, tight: etat.tendu, full: etat.critique };
  const stages = STAGES.map((s) => ({ key: s.key, links: s.links.map((k) => chain.find((l) => l.key === k)).filter((l): l is ChainLink => !!l) })).filter((s) => s.links.length > 0);

  const node = (l: ChainLink) => {
    const href = hrefOf(l.key);
    const signal = LEVEL_SIGNAL[l.level];
    const flagged = worst?.key === l.key;
    const body = (
      <>
        <span aria-hidden className={`absolute inset-y-2 start-0 w-[3px] rounded-full ${SIGNAL_EDGE[signal]}`} />
        <span className="flex items-start gap-2">
          <Icon path={ICON[l.key]} size={15} className="mt-px shrink-0 text-sec" />
          <span className="min-w-0 flex-1 text-xs leading-snug text-fg-2">{label(l)}</span>
          {flagged && <span className={`shrink-0 rounded border border-current px-1 text-[10.5px] font-semibold leading-[1.35rem] ${SIGNAL_TEXT[signal]}`}>{c.flag}</span>}
        </span>
        <span className="flex items-baseline gap-1.5">
          <span className="text-2xl font-semibold leading-none tabular-nums text-fg">{n(l.free)}</span>
          <span className="text-xs tabular-nums text-fg-3">{tpl(m.capacite.of_total, { t: n(l.total) })}</span>
        </span>
        <span className="h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <span className={`block h-full rounded-full ${SIGNAL_FILL[signal]}`} style={{ width: `${l.pct}%` }} />
        </span>
        <span className="text-[11px] tabular-nums text-fg-3">
          <span className={`font-semibold ${SIGNAL_TEXT[signal]}`}>{state[l.level]}</span> · {tpl(d.taken, { p: pct(l.pct) })}
        </span>
      </>
    );
    const box = "relative flex w-full min-w-0 flex-col justify-center gap-1.5 rounded-lg border border-line bg-surface py-2.5 pe-3 ps-3.5";
    return href ? (
      <Link href={href} className={`${box} transition-colors hover:border-line-strong hover:bg-surface-2 focus-visible:outline focus-visible:outline-2`}>
        {body}
      </Link>
    ) : (
      <div className={box}>
        {body}
      </div>
    );
  };

  return (
    <DashPanel
      title={c.title}
      className={SPAN.full}
      actions={actions}
      insight={worst ? tpl(c.worst, { label: label(worst), p: pct(worst.pct) }) : c.calm}
      empty={chain.length === 0 && c.empty}
      table={{
        headers: [c.title, d.col_free, d.col_total, d.col_occupancy, d.col_state],
        rows: chain.map((l) => ({ key: l.key, cells: [label(l), n(l.free), n(l.total), pct(l.pct), state[l.level]] })),
      }}
    >
      <div
        className="flex flex-col gap-2.5 lg:grid lg:gap-0"
        style={{ gridTemplateColumns: stages.map(() => "minmax(0,1fr)").join(" clamp(28px,4vw,64px) "), gridTemplateRows: "auto minmax(0,1fr)" }}
      >
        {stages.map((s, i) => (
          <Fragment key={s.key}>
            <h3 className="surtitre flex items-center gap-2 lg:mb-2" style={{ gridColumn: 2 * i + 1, gridRow: 1 }}>
              <span className="tabular-nums text-sec">{n(i + 1)}</span>
              {c.stages[s.key]}
            </h3>
            <div className="grid auto-rows-fr gap-2" style={{ gridColumn: 2 * i + 1, gridRow: 2 }}>
              {s.links.map((l) => (
                <div key={l.key} className="flex items-center">{node(l)}</div>
              ))}
            </div>
            {i < stages.length - 1 && (
              <div className="hidden lg:block" style={{ gridColumn: 2 * i + 2, gridRow: 2 }}>
                <Wires from={s.links} to={stages[i + 1].links} rtl={rtl} />
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </DashPanel>
  );
}
