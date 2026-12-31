"use client";

// ============================================================================
// IRIS — la fiche d'une entité du réseau (unité, établissement, abri)
//
// Une même forme pour les trois registres, en pleine page (jamais par-dessus
// la liste) : à gauche la colonne d'identité, qui reste en vue pendant qu'on
// parcourt ; à droite les volets (personnel, véhicules, engagements…). Sous
// 1024 px, la colonne passe au-dessus des volets.
//
// La colonne d'identité dit en un regard QUI (insigne, identifiant, nom,
// lieu), DANS QUEL ÉTAT (pastille, cadran) et QUOI d'essentiel (liste de
// faits). Les gestes de gestion (modifier, effacer) sont dans la barre du
// haut, à côté du retour : on ne les cherche pas au fond d'un volet.
// ============================================================================

import type { ReactNode } from "react";
import type { Side } from "@/lib/sides";
import { SideMark } from "@/components/console/SideMark";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import { usePoste } from "@/components/poste/PosteContext";
import { SIGNAL_FILL, SIGNAL_HALO, SIGNAL_TEXT, type Signal } from "@/components/console/signal";

export function Dossier({
  back,
  trail,
  actions,
  identity,
  children,
}: {
  /** Le retour à la liste ; absent sur le poste d'un responsable, qui n'a pas de liste. */
  back?: { label: string; onClick: () => void };
  /** Le chemin de la fiche, en petit (« FAR · U2 »). */
  trail?: ReactNode;
  actions?: ReactNode;
  identity: ReactNode;
  children: ReactNode;
}) {
  const c = useModules().console;
  // Sur son poste, un responsable sait ce qu'il tient : au téléphone, ce qui l'attend passe avant la carte d'identité.
  const poste = usePoste() !== null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {back && (
          <button type="button" onClick={back.onClick} className="btn-discret -ms-2 px-2 text-[13px] max-lg:min-h-[44px]">
            <Icon path={UI_ICONS.arrowLeft} size={15} className="rtl:rotate-180" />
            {back.label}
          </button>
        )}
        {trail && <span className="truncate font-mono text-[11px] uppercase tracking-[0.08em] text-fg-3">{trail}</span>}
        {actions && (
          <div role="group" aria-label={c.record_actions} className="ms-auto flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside aria-label={c.identity} className={`carte trame-console relative overflow-hidden lg:sticky lg:top-4 ${poste ? "max-lg:order-last" : ""}`}>
          {identity}
        </aside>
        <div className="flex min-w-0 flex-col gap-4">{children}</div>
      </div>
    </div>
  );
}

export function DossierIdentity({
  insignia,
  code,
  title,
  place,
  side,
  status,
  gauge,
  children,
}: {
  insignia?: ReactNode;
  code: string;
  title: string;
  place?: ReactNode;
  /** Militaire ou civil : qui le tient, donc qui l'engage et qui le voit. */
  side?: Side;
  status: { label: string; signal: Signal };
  gauge?: ReactNode;
  /** Faits, puces, carte du responsable… sous le cadran. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3 p-5">
        <div className="flex items-start gap-3">
          {insignia}
          <div className="min-w-0 flex-1">
            <p dir="ltr" className="font-mono text-[11px] tracking-[0.08em] text-fg-3 [text-align:match-parent]">
              {code}
            </p>
            <h2 className="mt-0.5 text-lg font-semibold leading-snug tracking-tight text-fg">
              <span dir="auto">{title}</span>
            </h2>
            {place && <p className="mt-0.5 text-[13px] text-fg-2">{place}</p>}
          </div>
        </div>
        <p className="flex items-center gap-2">
          <span aria-hidden className={`h-2 w-2 rounded-full ${SIGNAL_FILL[status.signal]} ${SIGNAL_HALO[status.signal]}`} />
          <span className={`text-[11px] font-semibold uppercase tracking-[0.1em] ${SIGNAL_TEXT[status.signal]}`}>{status.label}</span>
          {side && <SideMark side={side} className="ms-auto" />}
        </p>
      </div>
      {gauge && <div className="border-t border-line px-5 py-4">{gauge}</div>}
      {children && <div className="flex flex-col gap-4 border-t border-line px-5 py-4">{children}</div>}
    </div>
  );
}

/** Faits de la colonne d'identité : libellé à gauche, valeur à droite, trait fin entre deux. */
export function FactList({ facts }: { facts: { label: string; value: ReactNode; signal?: Signal }[] }) {
  return (
    <dl className="flex flex-col divide-y divide-line">
      {facts.map((f) => (
        <div key={f.label} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
          <dt className="shrink-0 text-xs text-fg-3">{f.label}</dt>
          <dd className={`min-w-0 text-end text-[13px] font-medium tabular-nums ${f.signal ? SIGNAL_TEXT[f.signal] : "text-fg"}`}>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Cadran : un arc de 240° gradué, la valeur au centre. Il dit la grandeur
 * qui résume l'entité (préparation d'une unité, occupation d'un hôpital ou
 * d'un abri). Sans valeur, l'arc reste éteint et le centre dit « — ».
 */
export function ArcGauge({
  value,
  signal,
  label,
  display,
  sub,
}: {
  value: number | null;
  signal: Signal;
  label: string;
  display?: string;
  sub?: ReactNode;
}) {
  const v = value === null ? null : Math.max(0, Math.min(100, value));
  // « 78 % » : le chiffre en chasse fixe, l'unité plus petite et collée, sans
  // l'espace large que la police mono donne à l'espace insécable.
  const text = display ?? (v === null ? "—" : `${Math.round(v)}`);
  const unitMatch = /^(.*?)[\s\u00a0\u202f\u200e\u200f]*([%\u066a])[\u200e\u200f]*$/.exec(text);
  const shown = unitMatch ? { figure: unitMatch[1], unit: unitMatch[2] } : { figure: text, unit: "" };
  const TICKS = 40;
  const lit = v === null ? 0 : Math.round((v / 100) * TICKS);
  const cx = 80;
  const cy = 80;
  const start = 150; // degrés, sens horaire depuis l'axe des x
  const sweep = 240;
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const a = ((start + (sweep * i) / (TICKS - 1)) * Math.PI) / 180;
    const major = i % 5 === 0;
    const r1 = major ? 58 : 61;
    const r2 = 70;
    return { x1: cx + r1 * Math.cos(a), y1: cy + r1 * Math.sin(a), x2: cx + r2 * Math.cos(a), y2: cy + r2 * Math.sin(a), on: i < lit };
  });
  return (
    <figure className="flex flex-col items-center">
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={v ?? undefined}
        aria-valuetext={display}
        className="relative h-[136px] w-[160px]"
      >
        <svg viewBox="0 0 160 140" className="h-full w-full" aria-hidden>
          {ticks.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              strokeWidth={2.2}
              strokeLinecap="round"
              className={t.on ? `${SIGNAL_TEXT[signal]} [stroke:currentColor]` : "[stroke:rgb(var(--line-strong))]"}
            />
          ))}
        </svg>
        <div className="absolute inset-x-0 top-[42px] flex flex-col items-center">
          <span dir="ltr" className={`inline-flex items-baseline gap-0.5 font-semibold leading-none ${v === null ? "text-fg-3" : SIGNAL_TEXT[signal]}`}>
            <span className="font-mono text-[28px] tabular-nums">{shown.figure}</span>
            {shown.unit && <span className="text-sm">{shown.unit}</span>}
          </span>
          <span className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-fg-3">{label}</span>
        </div>
      </div>
      {sub && <figcaption className="-mt-2 text-center text-xs text-fg-2">{sub}</figcaption>}
    </figure>
  );
}
