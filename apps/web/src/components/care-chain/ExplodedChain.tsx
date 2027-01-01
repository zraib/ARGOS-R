"use client";

// ============================================================================
// IRIS — la chaîne de prise en charge d'une opération, en vue éclatée (ADR 0049)
//
// En haut, l'axe : les cinq étapes et leur chiffre. Dessous, chaque étape ouverte
// sur ses pièces, et entre elles les victimes réellement parties de l'une vers
// l'autre. L'évacuation n'a pas de pièces : ce sont les traits.
//
// Désigner une pièce éteint ce qui ne lui est pas relié. Un manque désigne les
// pièces en cause.
//
// Sous 900 pixels de large, les étapes se suivent de haut en bas ; les traits
// deviennent la liste des trajets en cours.
// ============================================================================

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { itemVisible, navItem, type NavKey } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { CARE_STAGES, COLUMN_CAP, linked, pieceName, piecesOf, shown, triageHref, type CareChain, type CareGap, type CareStage } from "@/lib/care-chain";
import { PieceCard, usePieceFacts } from "./PieceCard";
import { FlowWords, PieceDetail } from "./PieceDetail";
import { Wires } from "./Wires";

type AxisKey = CareStage | "evac";
const AXIS: readonly AxisKey[] = ["rescue", "triage", "evac", "care", "after"];

/** Largeur à partir de laquelle les cinq étapes tiennent côte à côte. */
const WIDE_FROM = 900;
/** Secours | Tri | évacuation (les traits) | Soins | passage | Suites. */
const COLUMNS = "minmax(0,0.95fr) 20px minmax(0,1.15fr) minmax(110px,0.75fr) minmax(0,1.4fr) 56px minmax(0,1.15fr)";
const COLUMN: Record<AxisKey, number> = { rescue: 1, triage: 3, evac: 4, care: 5, after: 7 };

const NONE: ReadonlySet<string> = new Set();

export function ExplodedChain({ chain, civil = false }: { chain: CareChain; /** Lu par un compte civil : une colonne vide ne l'est que de ce qu'il voit. */ civil?: boolean }) {
  const c = useModules().chaine;
  const rtl = useArgos((s) => s.lang) === "ar";
  const factsOf = usePieceFacts();
  const pieces = useMemo(() => piecesOf(chain), [chain]);
  const byKey = useMemo(() => new Map(CARE_STAGES.flatMap((s) => pieces[s].map((p) => [p.key, p] as const))), [pieces]);
  const nameOf = (key: string) => {
    const p = byKey.get(key);
    return p ? pieceName(p) : "";
  };

  const [picked, setPicked] = useState<string | null>(null);
  const [gap, setGap] = useState<CareGap["kind"] | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [open, setOpen] = useState<ReadonlySet<CareStage>>(new Set());

  const pointed = chain.gaps.find((g) => g.kind === gap);
  const chosen = picked ? byKey.get(picked) : undefined;
  const focus = useMemo<ReadonlySet<string>>(() => {
    if (hovered) return new Set([hovered]);
    if (pointed) return new Set(pointed.keys);
    return chosen ? new Set([chosen.key]) : NONE;
  }, [hovered, pointed, chosen]);
  // Survoler désigne une pièce et ses liens ; un manque ne désigne que ses pièces.
  const near = useMemo(() => (pointed && !hovered ? focus : linked(chain.flows, focus)), [chain.flows, focus, pointed, hovered]);

  const frame = useRef<HTMLDivElement>(null);
  const held = useRef(new Map<string, HTMLElement>());
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWide(e.contentRect.width >= WIDE_FROM));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const always = useMemo<ReadonlySet<string>>(() => new Set([...(pointed?.keys ?? []), ...(picked ? [picked] : [])]), [pointed, picked]);
  const visible = (s: CareStage) => shown(pieces[s], open.has(s), always);
  const version = CARE_STAGES.map((s) => visible(s).map((p) => p.key).join()).join("|");

  const pick = (key: string) => {
    setGap(null);
    setPicked((k) => (k === key ? null : key));
  };
  const detail = chosen && <PieceDetail piece={chosen} facts={factsOf(chosen)} chain={chain} nameOf={nameOf} onClose={() => setPicked(null)} />;

  const column = (s: CareStage): ReactNode => {
    const list = visible(s);
    const rest = pieces[s].length - list.length;
    if (pieces[s].length === 0) return <p className="relative rounded-lg border border-dashed border-line-strong bg-surface px-3 py-2.5 text-xs text-fg-3">{civil && s !== "triage" ? c.civil[s] : c.none[s]}</p>;
    return (
      <>
        {list.map((p) => (
          <Fragment key={p.key}>
            <PieceCard
              piece={p}
              facts={factsOf(p)}
              picked={picked === p.key}
              dim={near.size > 0 && !near.has(p.key)}
              onPick={() => pick(p.key)}
              onHover={(on) => setHovered((k) => (on ? p.key : k === p.key ? null : k))}
              hold={(el) => {
                if (el) held.current.set(p.key, el);
                else held.current.delete(p.key);
              }}
            />
            {!wide && picked === p.key && <div className="sm:col-span-2">{detail}</div>}
          </Fragment>
        ))}
        {(rest > 0 || (open.has(s) && pieces[s].length > COLUMN_CAP + 1)) && (
          <Fold s={s} rest={rest} onToggle={() => setOpen((o) => new Set(o.has(s) ? [...o].filter((x) => x !== s) : [...o, s]))} />
        )}
      </>
    );
  };

  const moving = chain.flows.filter((f) => f.asked + f.reserved + f.coming > 0);

  return (
    <div className="flex flex-col gap-4">
      <Gaps chain={chain} civil={civil} active={gap} onPoint={(k) => { setPicked(null); setGap((g) => (g === k ? null : k)); }} />
      <div ref={frame} className="relative">
        {wide ? (
          <div className="grid items-start" style={{ gridTemplateColumns: COLUMNS }}>
            {AXIS.map((k, i) => (
              <div key={k} style={{ gridColumn: COLUMN[k], gridRow: 1 }} className="min-w-0">
                <Cap chain={chain} stage={k} index={i} last={i === AXIS.length - 1} axis />
              </div>
            ))}
            {CARE_STAGES.map((s) => (
              <div key={s} style={{ gridColumn: COLUMN[s], gridRow: 2 }} className="relative flex min-w-0 flex-col gap-2.5 pt-4">
                {/* Le trait mixte des vues éclatées : les pièces d'une étape tiennent au même axe. */}
                <span aria-hidden className="absolute inset-y-0 start-[13px] border-s border-dashed border-line-strong" />
                {column(s)}
              </div>
            ))}
            <Wires flows={chain.flows} pieces={held} frame={frame} rtl={rtl} lit={focus} version={version} />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {AXIS.map((k, i) => (
              <section key={k} aria-label={c.stages[k]} className="flex flex-col gap-2.5">
                <Cap chain={chain} stage={k} index={i} last />
                {k === "evac" ? (
                  moving.length === 0 ? (
                    <p className="text-xs text-fg-3">{c.none.evac}</p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
                      {moving.map((f) => (
                        <li key={`${f.from}>${f.to}`} className="flex flex-col gap-1 px-3 py-2 text-xs">
                          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-fg">
                            <bdi>{nameOf(f.from)}</bdi>
                            <span aria-hidden className="text-fg-3 rtl:-scale-x-100">→</span>
                            <bdi>{nameOf(f.to)}</bdi>
                          </span>
                          <FlowWords flow={f} arrived={false} />
                        </li>
                      ))}
                    </ul>
                  )
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{column(k)}</div>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
      {wide && (detail ?? (chain.flows.length > 0 && <Legend />))}
    </div>
  );
}

function Fold({ s, rest, onToggle }: { s: CareStage; rest: number; onToggle: () => void }) {
  const c = useModules().chaine;
  const t = useDict();
  const { n } = useFormat();
  const label = rest > 0 ? tpl(c.more, { n: n(rest) }) : c.less;
  return (
    <button type="button" onClick={onToggle} aria-label={labelValue(t, c.stages[s], label)} className="relative self-start rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-2 transition-colors hover:border-line-strong hover:text-fg max-lg:min-h-[44px]">
      {label}
    </button>
  );
}

/** La tête d'une étape sur l'axe : son rang, son nom, son chiffre. */
function Cap({ chain, stage, index, last, axis = false }: { chain: CareChain; stage: AxisKey; index: number; last: boolean; axis?: boolean }) {
  const c = useModules().chaine;
  const { n } = useFormat();
  const { totals: t, units, sites, shelters, morgues } = chain;
  const sum = <T,>(list: readonly T[], of: (x: T) => number) => list.reduce((a, x) => a + of(x), 0);
  const [value, sub]: [number, string] = {
    rescue: [sum(units, (u) => u.eff), tpl(c.caps.rescue_sub, { n: n(units.length) })] as [number, string],
    triage: [t.tagged, tpl(c.caps.triage_sub, { n: n(t.onSite) })] as [number, string],
    evac: [t.coming, tpl(c.caps.evac_sub, { n: n(t.asked + t.reserved) })] as [number, string],
    care: [t.admitted, tpl(c.caps.care_sub, { n: n(sum(sites, (s) => s.free ?? 0)) })] as [number, string],
    after: [sum(shelters, (s) => s.occupants), tpl(c.caps.after_sub, { n: n(sum(morgues, (m) => m.bodies)) })] as [number, string],
  }[stage];
  const moving = stage === "evac" && value > 0;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border border-sec/60 bg-surface text-xs font-semibold tabular-nums text-sec">{n(index + 1)}</span>
        <h3 className="surtitre whitespace-nowrap">{c.stages[stage]}</h3>
        {axis && !last && (
          <span aria-hidden className="me-1.5 flex min-w-0 flex-1 items-center rtl:-scale-x-100">
            <span className="h-px flex-1 bg-line-strong" />
            <span className="h-0 w-0 border-y-[4px] border-s-[6px] border-y-transparent" style={{ borderInlineStartColor: "rgb(var(--line-strong))" }} />
          </span>
        )}
      </div>
      <div className={axis ? "ps-[34px]" : "flex flex-wrap items-baseline gap-x-2 ps-[34px]"}>
        <p className={`text-[26px] font-semibold leading-none tabular-nums ${moving ? SIGNAL_TEXT.info : "text-fg"}`}>{n(value)}</p>
        <p className="mt-1 text-xs text-fg-2">{c.caps[stage]}</p>
        <p className="text-[11px] tabular-nums text-fg-3">{sub}</p>
      </div>
    </div>
  );
}

/** Où se comble un manque qui n'a pas encore de pièce. */
const GAP_NAV: Partial<Record<CareGap["kind"], NavKey>> = { no_point: "triage", no_morgue: "morgue" };

function Gaps({ chain, civil, active, onPoint }: { chain: CareChain; civil: boolean; active: CareGap["kind"] | null; onPoint: (k: CareGap["kind"]) => void }) {
  const c = useModules().chaine;
  const { n } = useFormat();
  const ctx = useNavContext();
  if (chain.gaps.length === 0) return null;
  const chip = "inline-flex min-h-[32px] items-center gap-2 rounded-full border px-3 py-1 text-start text-xs transition-colors max-lg:min-h-[44px]";
  return (
    <ul aria-label={c.gaps_title} className="flex flex-wrap gap-2">
      {chain.gaps.map((g) => {
        const text = `${tpl(civil && g.kind === "no_morgue" ? c.civil.no_morgue : c.gaps[g.kind], { n: n(g.count), m: n(g.minutes ?? 0) })}${g.nom ? ` · ${g.nom}` : ""}`;
        const dot = <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${g.level === "now" ? "bg-danger-500" : "bg-amber-500"}`} />;
        const nav = GAP_NAV[g.kind];
        const item = nav && navItem(nav);
        if (g.keys.length > 0) {
          return (
            <li key={g.kind}>
              <button type="button" aria-pressed={active === g.kind} onClick={() => onPoint(g.kind)} className={`${chip} ${active === g.kind ? "border-sec bg-sec/10 text-fg" : "border-line bg-surface text-fg hover:border-line-strong"}`}>
                {dot}
                <bdi>{text}</bdi>
              </button>
            </li>
          );
        }
        return (
          <li key={g.kind}>
            {item && itemVisible(item, ctx) ? (
              <Link href={nav === "triage" ? triageHref(chain.incidentId) : item.href} className={`${chip} border-line bg-surface text-fg hover:border-line-strong`}>
                {dot}
                <bdi>{text}</bdi>
                <Icon path={UI_ICONS.chevronRight} size={12} className="text-fg-3 rtl:rotate-180" />
              </Link>
            ) : (
              <span className={`${chip} border-line bg-surface text-fg`}>
                {dot}
                <bdi>{text}</bdi>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Legend() {
  const l = useModules().chaine.legend;
  const line = (cls: string) => <span aria-hidden className={`inline-block h-0 w-7 shrink-0 ${cls}`} />;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-fg-3">
      <span className="inline-flex items-center gap-2">{line("border-t-[3px] border-fg-3/50")}{l.arrived}</span>
      <span className="inline-flex items-center gap-2">{line("border-t-2 border-dashed border-blue-500")}{l.coming}</span>
      <span className="inline-flex items-center gap-2">{line("border-t-2 border-dotted border-amber-500")}{l.awaited}</span>
      <span className="ms-auto">{l.hint}</span>
    </p>
  );
}
