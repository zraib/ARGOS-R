"use client";

// ============================================================================
// IRIS — schéma d'une suite d'étapes : des cases reliées par des flèches
//
// Chaque case porte son chiffre du moment et, en pied, qui la tient. Elle mène
// à un écran (`href`), fait un geste (`onOpen`) ou filtre ce qui suit
// (`pressed`). Au bureau les cases se suivent de gauche à droite (de droite à
// gauche en arabe) ; au téléphone, de haut en bas.
// ============================================================================

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { SIGNAL_EDGE, SIGNAL_TEXT, type Signal } from "@/components/console/signal";

export interface ChainStep {
  key: string;
  icon: string;
  title: string;
  signal: Signal;
  value: string;
  label?: string;
  sub?: string;
  /** Qui tient l'étape. */
  who: ReactNode;
  /** Où l'étape se fait ; absent quand l'écran n'est pas ouvert à ce compte. */
  href?: string | null;
  onOpen?: () => void;
  /** Ce que fait le clic, quand le titre ne le dit pas. */
  act?: string;
  /** La case filtre ce qui suit : enfoncée ou non. */
  pressed?: boolean;
  /** Une case à part : aucune flèche n'y mène. */
  apart?: boolean;
  /** Le pied dit des noms, et se lit comme le corps. */
  named?: boolean;
}

const Arrow = () => (
  <svg width={22} height={12} className="max-lg:rotate-90 rtl:lg:rotate-180">
    <path d="M0,6H15" stroke="currentColor" strokeWidth={1.5} />
    <path d="M14,1.5L21,6L14,10.5Z" fill="currentColor" />
  </svg>
);

export function StepChain({ label, steps }: { label: string; steps: readonly ChainStep[] }) {
  return (
    <ol aria-label={label} className="flex flex-col lg:flex-row lg:items-stretch">
      {steps.map((s, i) => (
        <Fragment key={s.key}>
          {i > 0 && (
            <li role="presentation" aria-hidden className="flex shrink-0 items-center justify-center text-line-strong max-lg:h-5 lg:w-7">
              {!s.apart && <Arrow />}
            </li>
          )}
          <li className="min-w-0 lg:flex-1 lg:basis-0">
            <Step s={s} />
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

function Step({ s }: { s: ChainStep }) {
  const body = (
    <>
      <span aria-hidden className={`absolute inset-y-2 start-0 w-[3px] rounded-full ${SIGNAL_EDGE[s.signal]}`} />
      <span className="flex items-center gap-2 text-xs font-semibold text-fg">
        <Icon path={s.icon} size={15} className="shrink-0 text-sec" />
        {s.title}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className={`text-2xl font-semibold leading-none tabular-nums ${s.signal === "idle" || s.signal === "ok" ? "text-fg" : SIGNAL_TEXT[s.signal]}`}>{s.value}</span>
        {s.label && <span className="min-w-0 text-xs leading-snug text-fg-2">{s.label}</span>}
      </span>
      {s.sub && <span className="text-[11px] leading-snug text-fg-3">{s.sub}</span>}
      <span className={`border-t border-line/70 pt-1.5 leading-snug ${s.named ? "mt-1 text-xs text-fg-2" : "mt-auto text-[11px] text-fg-3"}`}>{s.who}</span>
    </>
  );
  const box = `relative flex h-full w-full min-w-0 flex-col gap-1.5 rounded-lg border py-2.5 pe-3 ps-3.5 text-start ${s.pressed ? "border-sec/60 bg-sec/10" : "border-line bg-surface"}`;
  const live = `${box} transition-colors hover:border-line-strong hover:bg-surface-2 focus-visible:outline focus-visible:outline-2`;
  if (s.onOpen) return <button type="button" title={s.act} aria-pressed={s.pressed} className={live} onClick={s.onOpen}>{body}</button>;
  if (s.href?.startsWith("#")) return <a href={s.href} className={live}>{body}</a>;
  return s.href ? <Link href={s.href} className={live}>{body}</Link> : <div className={box}>{body}</div>;
}
