"use client";

// ============================================================================
// IRIS — compositeur d'une fiche (console de réseau)
//
// La création d'une unité, d'un établissement ou d'un abri se fait dans le
// même langage que les listes qu'elle alimente : des étapes numérotées
// reliées par un rail (chacune s'allume quand elle est complète), et à côté
// l'APERÇU de la carte telle qu'elle apparaîtra dans le réseau, sous lequel
// une liste de contrôle dit ce qui manque avant de créer.
//
// Les pièces : `Composer` (la mise en page), `ComposerStep` (une étape),
// `ChoiceTiles` (un choix exclusif en tuiles, au clavier comme à la souris),
// `Stepper` (un nombre, − / + et des valeurs rapides), `RangeMeter` (un
// pourcentage réglé directement sur la jauge à graduations) et `Preflight`
// (la liste de contrôle).
// ============================================================================

import { useId, type KeyboardEvent, type ReactNode } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { TickMeter } from "@/components/console/TickMeter";
import { SIGNAL_FILL, SIGNAL_TEXT, type Signal } from "@/components/console/signal";

const MINUS = "M5 12h14";
export const COMPOSE_LABEL = "mb-1.5 block text-xs font-medium text-fg-2";
// 16 px sur téléphone : sous cette taille, iOS zoome à la mise au point.
export const COMPOSE_INPUT = "input-champ text-base md:text-sm";

// ---------------------------------------------------------------------------
// Mise en page
// ---------------------------------------------------------------------------

/** `steps={false}` : une fiche qui se lit, en sections, sans rail ni numéros. */
export function Composer({ eyebrow, children, aside, steps = true }: { eyebrow: string; children: ReactNode; aside: ReactNode; steps?: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="surtitre flex items-center gap-2">
        <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-sec" />
        {eyebrow}
      </p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]">
        {steps ? <ol className="flex min-w-0 flex-col">{children}</ol> : <div className="flex min-w-0 flex-col gap-6">{children}</div>}
        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-0 lg:self-start">{aside}</aside>
      </div>
    </div>
  );
}

/**
 * Une étape : son numéro sur le rail (une coche quand elle est complète), son
 * titre, une phrase qui dit à quoi elle sert, puis ses champs.
 */
export function ComposerStep({
  index,
  title,
  hint,
  done,
  last = false,
  optional,
  children,
}: {
  index: number;
  title: string;
  hint?: string;
  done: boolean;
  last?: boolean;
  /** Mention « facultatif » à côté du titre. */
  optional?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <li className={`relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 sm:gap-x-4 ${last ? "" : "pb-7"}`}>
      {!last && <span aria-hidden className={`absolute bottom-0 start-4 top-9 w-px ${done ? "bg-sec/50" : "bg-line"}`} />}
      <span
        aria-hidden
        className={`relative z-[1] flex h-8 w-8 items-center justify-center rounded-lg border font-mono text-[11px] font-semibold transition-colors duration-200 ${
          done ? "border-sec/60 bg-sec/10 text-sec" : "border-line-strong bg-surface-2 text-fg-3"
        }`}
      >
        {done ? <Icon path={UI_ICONS.check} size={14} strokeWidth={2.4} /> : String(index).padStart(2, "0")}
      </span>
      <section aria-labelledby={id} className="min-w-0 pt-1">
        <h3 id={id} className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-fg">
          {title}
          {optional && <span className="text-[11px] font-normal text-fg-3">{optional}</span>}
        </h3>
        {hint && <p className="mt-0.5 text-xs leading-snug text-fg-3">{hint}</p>}
        <div className="mt-3 flex flex-col gap-4">{children}</div>
      </section>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Choix exclusif en tuiles
// ---------------------------------------------------------------------------

export interface Tile<T extends string> {
  value: T;
  /** Sigle en chasse fixe (FAR, CHU…). */
  code?: string;
  icon?: string;
  title: string;
  sub?: string;
  /** Point d'état devant le titre (posture d'une unité). */
  signal?: Signal;
}

/**
 * Un groupe de boutons radio : une tuile par valeur, la tuile choisie cerclée.
 * Flèches pour passer d'une tuile à l'autre, comme un groupe radio natif ; une
 * seule tuile est dans l'ordre de tabulation.
 */
export function ChoiceTiles<T extends string>({
  label,
  tiles,
  value,
  onChange,
  columns = "grid-cols-2 sm:grid-cols-4",
  compact = false,
  hideLabel = false,
}: {
  label: string;
  tiles: readonly Tile<T>[];
  value: T | "";
  onChange: (v: T) => void;
  columns?: string;
  /** Tuiles basses, sans pictogramme (posture, nature d'un abri). */
  compact?: boolean;
  /** Le titre de l'étape dit déjà la question : le libellé ne reste que pour un lecteur d'écran. */
  hideLabel?: boolean;
}) {
  const labelId = useId();
  const focusable = tiles.some((t) => t.value === value) ? value : tiles[0]?.value;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const forward = e.key === "ArrowDown" || (e.key === "ArrowRight" && !rtl) || (e.key === "ArrowLeft" && rtl);
    const i = Math.max(0, tiles.findIndex((t) => t.value === value));
    const next = tiles[(i + (forward ? 1 : tiles.length - 1)) % tiles.length];
    onChange(next.value);
    const btn = e.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`);
    btn?.focus();
  };
  return (
    <div>
      <span id={labelId} className={hideLabel ? "sr-only" : COMPOSE_LABEL}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={labelId} onKeyDown={onKey} className={`grid gap-2 ${columns}`}>
        {tiles.map((t) => {
          const on = t.value === value;
          return (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={on}
              data-value={t.value}
              tabIndex={t.value === focusable ? 0 : -1}
              onClick={() => onChange(t.value)}
              className={`relative flex min-w-0 flex-col items-start rounded-xl border text-start transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--focus))] ${
                compact ? "min-h-[44px] justify-center gap-0.5 px-3 py-2" : "gap-2 p-3"
              } ${on ? "border-sec bg-sec/[0.07] shadow-[inset_0_0_0_1px_rgb(var(--sec))]" : "border-line bg-surface-2/50 hover:border-line-strong hover:bg-surface-2"}`}
            >
              {!compact && (
                <span className="flex w-full items-center gap-2">
                  {t.icon && (
                    <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${on ? "bg-sec/15 text-sec" : "bg-surface-3 text-fg-2"}`}>
                      <Icon path={t.icon} size={16} />
                    </span>
                  )}
                  {t.code && (
                    <span dir="ltr" className={`font-mono text-[11px] font-semibold tracking-[0.08em] ${on ? "text-sec" : "text-fg-3"}`}>
                      {t.code}
                    </span>
                  )}
                  <Radio on={on} />
                </span>
              )}
              <span className="flex w-full items-center gap-2">
                {t.signal && <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${SIGNAL_FILL[t.signal]}`} />}
                <span dir="auto" className="min-w-0 text-[13px] font-semibold leading-snug text-fg">
                  {t.title}
                </span>
                {compact && <Radio on={on} />}
              </span>
              {t.sub && <span className="text-[11px] leading-snug text-fg-3">{t.sub}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`ms-auto flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${on ? "border-sec" : "border-line-strong"}`}>
      {on && <span className="h-2 w-2 rounded-full bg-sec" />}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Nombres
// ---------------------------------------------------------------------------

/** Un nombre entier : − et + de part et d'autre, des valeurs rapides dessous. */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 100000,
  step = 1,
  presets,
  hideLabel = false,
}: {
  label: string;
  /** Le titre de l'étape dit déjà le libellé. */
  hideLabel?: boolean;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  presets?: readonly number[];
}) {
  const k = useModules().console.compose;
  const { n } = useFormat();
  const id = useId();
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)));
  const bouton =
    "flex w-11 shrink-0 items-center justify-center text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={hideLabel ? "sr-only" : COMPOSE_LABEL}>
        {label}
      </label>
      <div className="flex h-11 items-stretch overflow-hidden rounded-lg border border-line-strong bg-surface-2 focus-within:border-sec">
        <button type="button" className={`${bouton} border-e border-line`} onClick={() => onChange(clamp(value - step))} disabled={value <= min} aria-label={tpl(k.step_down, { label })}>
          <Icon path={MINUS} size={15} strokeWidth={2.2} />
        </button>
        <input
          id={id}
          dir="ltr"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(clamp(Number(e.target.value) || 0))}
          className="w-full min-w-0 bg-transparent text-center font-mono text-base font-semibold tabular-nums text-fg outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button type="button" className={`${bouton} border-s border-line`} onClick={() => onChange(clamp(value + step))} disabled={value >= max} aria-label={tpl(k.step_up, { label })}>
          <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.2} />
        </button>
      </div>
      {presets && presets.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange(clamp(p))}
              aria-pressed={value === p}
              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors max-lg:min-h-[32px] ${
                value === p ? "border-sec/60 bg-sec/10 text-sec" : "border-line text-fg-3 hover:border-line-strong hover:text-fg"
              }`}
            >
              {n(p)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Un pourcentage réglé sur la jauge elle-même : le curseur natif (clavier,
 * lecteur d'écran) est posé, transparent, sur les graduations.
 */
export function RangeMeter({ label, value, onChange, signal }: { label: string; value: number; onChange: (v: number) => void; signal: Signal }) {
  const { pct } = useFormat();
  const k = useModules().console.compose;
  const id = useId();
  const shown = pct(value);
  const figure = shown.replace(/[\s  ‎‏]*[%٪][‎‏]*$/, "");
  return (
    <div className="min-w-0">
      <div className="flex items-end justify-between gap-3">
        <label htmlFor={id} className={COMPOSE_LABEL}>
          {label}
        </label>
        <span aria-hidden dir="ltr" className={`inline-flex items-baseline gap-0.5 font-semibold leading-none ${SIGNAL_TEXT[signal]}`}>
          <span className="font-mono text-2xl tabular-nums">{figure}</span>
          <span className="text-sm">%</span>
        </span>
      </div>
      <div className="relative mt-2 rounded-md py-1.5 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[rgb(var(--focus))]">
        <div aria-hidden>
          <TickMeter value={value} signal={signal} label={label} ticks={40} showValue={false} />
        </div>
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          aria-valuetext={shown}
          title={k.readiness_scale}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      <div aria-hidden className="mt-1 flex justify-between font-mono text-[10px] text-fg-3">
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Aperçu et contrôle
// ---------------------------------------------------------------------------

/** L'encadré de l'aperçu : un titre discret et la carte. */
export function ComposerPreview({ title, hint, children }: { title?: string; hint?: string; children: ReactNode }) {
  const k = useModules().console.compose;
  return (
    <div className="trame-console relative flex flex-col gap-3 overflow-hidden rounded-xl border border-line bg-surface-2/40 p-3">
      <div>
        <p className="surtitre">{title ?? k.preview}</p>
        <p className="mt-0.5 text-[11px] text-fg-3">{hint ?? k.preview_hint}</p>
      </div>
      {children}
    </div>
  );
}

export interface PreflightItem {
  key: string;
  label: string;
  ok: boolean;
  optional?: boolean;
}

/** Ce qui manque avant de créer : chaque condition cochée ou non, le compte en tête. */
export function Preflight({ title, items }: { title?: string; items: readonly PreflightItem[] }) {
  const k = useModules().console.compose;
  const required = items.filter((i) => !i.optional);
  const ok = required.filter((i) => i.ok).length;
  const missing = required.filter((i) => !i.ok).map((i) => i.label.toLocaleLowerCase());
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="surtitre">{title ?? k.checks}</p>
        {required.length > 0 && (
          <span className={`font-mono text-[11px] font-semibold tabular-nums ${ok === required.length ? "text-sec" : "text-fg-3"}`}>
            {tpl(k.checks_count, { n: ok, total: required.length })}
          </span>
        )}
      </div>
      <ul className="mt-2 flex flex-col gap-1.5">
        {items.map((i) => (
          <li key={i.key} className="flex items-start gap-2 text-xs">
            <span
              aria-hidden
              className={`mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${i.ok ? "border-sec bg-sec text-surface" : "border-line-strong"}`}
            >
              {i.ok && <Icon path={UI_ICONS.check} size={10} strokeWidth={3} />}
            </span>
            <span className={i.ok ? "text-fg-2" : "text-fg"}>
              {i.label}
              {i.optional && <span className="text-fg-3"> · {k.optional}</span>}
            </span>
          </li>
        ))}
      </ul>
      {/* Pour un lecteur d'écran : la même chose en une phrase, annoncée quand elle change. */}
      <p className="sr-only" aria-live="polite">
        {missing.length === 0 ? k.ready_to_create : tpl(k.missing, { list: missing.join(", ") })}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bouton d'ouverture
// ---------------------------------------------------------------------------

/**
 * Le bouton qui ouvre le compositeur, le même sur Opsnet, Hospinet et Abris :
 * un « + » dans sa pastille, puis l'action. Un seul composant plutôt que trois
 * boutons qui se ressemblent : ils ne peuvent plus diverger.
 */
export function ComposeLauncher({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn-primaire group whitespace-nowrap py-2 pe-4 ps-2 text-sm max-sm:flex-auto">
      <span
        aria-hidden
        className="grid h-7 w-7 place-items-center rounded-md bg-black/15 transition-transform duration-150 group-hover:rotate-90 motion-reduce:transition-none motion-reduce:group-hover:rotate-0"
      >
        <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
      </span>
      {label}
    </button>
  );
}
