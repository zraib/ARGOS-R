"use client";

import type { CSSProperties, ReactNode } from "react";
import { useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { headProgress, type SpreadPoiKind, type SpreadRun } from "@/lib/sim/spread";
import { MAP_WELL } from "@/lib/map/overlay";

// ============================================================================
// Pièces communes aux panneaux de simulation de la carte (crues, feux,
// panache) : un réglage qui se tape ou se glisse, le choix du point de départ,
// le lecteur (lire / pause / rejouer, horloge simulée, curseur), les chiffres
// d'un résultat, la liste des points atteints avec leur heure, les encarts, et
// deux formats. Un seul style pour tous les aléas : l'œil ne réapprend rien.
// ============================================================================

/** Libellé d'un champ dans un panneau. */
export const lbl = "text-[12px] font-medium text-fg-2";

/** « 13 500 », « 245 », « 36.3 » — un nombre lisible selon sa taille (espace fine insécable aux milliers). */
export function nombre(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 100) return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return n.toFixed(1);
}

/** Heures et minutes d'une durée simulée, pour l'horloge « t + 2 h 35 ». */
export function hm(seconds: number): { h: number; m: string } {
  const total = Math.max(0, Math.round(seconds / 60));
  return { h: Math.floor(total / 60), m: String(total % 60).padStart(2, "0") };
}

/**
 * Curseur des panneaux de carte. La part parcourue de la piste est teintée :
 * la position se lit sans chercher le bouton (`--pct`, voir `.carte-range`).
 */
export function Curseur({
  value, min, max, step, onChange, label, decorative = false, disabled = false,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  label?: string;
  /** Double un champ voisin : retiré de l'ordre de tabulation et de l'arbre d'accessibilité. */
  decorative?: boolean;
  disabled?: boolean;
}) {
  const pct = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      className="carte-range w-full"
      style={{ "--pct": `${pct}%` } as CSSProperties}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? "true" : undefined}
      tabIndex={decorative ? -1 : undefined}
    />
  );
}

/** Un réglage numérique : la valeur se tape ou se glisse. */
export function Reglage({
  label, value, unit, min, max, step, onChange,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const poser = (raw: string) => {
    const v = Number(raw);
    if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
  };
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center justify-between gap-2">
        <span className={`min-w-0 ${lbl}`}>{label}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => poser(e.target.value)}
            className="input-champ h-11 w-24 px-2 py-0 text-end font-mono text-base tabular-nums lg:h-8 lg:w-20 lg:text-[13px]"
            aria-label={label}
          />
          <span className="w-9 text-[12px] text-fg-3">{unit}</span>
        </span>
      </span>
      {/* Le curseur double le champ : au clavier, le champ suffit. */}
      <Curseur value={value} min={min} max={max} step={step} onChange={(v) => poser(String(v))} decorative />
    </label>
  );
}

/**
 * Le point de départ d'une simulation : ses coordonnées, et le bouton qui arme
 * la carte — le prochain clic pose le point.
 */
export function PointDepart({ seed, arming, onArm }: { seed: [number, number] | null; arming: boolean; onArm: () => void }) {
  const t = useDict();
  return (
    <div className={`flex items-center gap-2 p-2 ${MAP_WELL}`}>
      <Icon path={UI_ICONS.target} size={16} className={`shrink-0 ${seed ? "text-accent" : "text-fg-3"}`} />
      <span className={`min-w-0 flex-1 truncate ${seed ? "font-mono text-[12.5px] tabular-nums text-fg" : "text-[12.5px] text-fg-3"}`}>
        {seed ? `${seed[1].toFixed(4)}, ${seed[0].toFixed(4)}` : t.sim_seed_none}
      </span>
      <button
        type="button"
        onClick={onArm}
        aria-pressed={arming}
        className={`min-h-11 shrink-0 rounded-lg border px-2.5 text-[12.5px] font-semibold transition-colors lg:min-h-8 ${
          arming ? "border-accent/50 bg-accent-fill/20 text-accent" : "border-line-strong bg-surface text-fg hover:bg-surface-3"
        }`}
      >
        {arming ? t.sim_picking : t.sim_pick}
      </button>
    </div>
  );
}

/**
 * Le lecteur d'une course : lire / pause / rejouer, l'horloge simulée
 * « t + 2 h 35 », l'avancement du calcul tant qu'il court, le curseur — le
 * tirer met en pause à l'instant choisi, jamais au-delà de ce qui est calculé.
 */
export function Lecteur({
  run, progress, playing, onToggle, onSeek,
}: {
  run: SpreadRun;
  progress: number;
  playing: boolean;
  onToggle: () => void;
  onSeek: (p: number) => void;
}) {
  const t = useDict();
  const pct = Math.round(progress * 100);
  const tete = Math.round(headProgress(run) * 100);
  const horloge = tpl(t.sim_clock, hm(progress * run.horizonS));
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onToggle}
        aria-label={playing ? t.sim_pause : pct >= 100 ? t.sim_replay : t.sim_play}
        title={playing ? t.sim_pause : pct >= 100 ? t.sim_replay : t.sim_play}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-fill text-accent-on transition-opacity hover:opacity-90 lg:h-10 lg:w-10"
      >
        <Icon path={playing ? UI_ICONS.pause : pct >= 100 ? UI_ICONS.refresh : UI_ICONS.play} size={16} strokeWidth={2.2} />
      </button>
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-[15px] font-semibold tabular-nums text-fg">{horloge}</span>
          <span className="font-mono text-[11px] tabular-nums text-fg-3">{!run.done && !run.aborted ? tpl(t.sim_computing, { pct: tete }) : `${pct} %`}</span>
        </span>
        <Curseur value={pct} min={0} max={100} step={1} label={t.sim_progress} onChange={(v) => onSeek(Math.min(v / 100, headProgress(run)))} />
      </label>
    </div>
  );
}

/** Un chiffre de résultat : grand, aligné, avec son unité et son libellé. `fort` met le chiffre clé en avant. */
export function Chiffre({ label, value, unit, fort = false }: { label: string; value: string; unit?: string; fort?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 px-2.5 py-2 ${MAP_WELL}`}>
      <dt className="truncate text-[11px] text-fg-3">{label}</dt>
      <dd className="flex items-baseline gap-1">
        <span className={`font-semibold leading-none tabular-nums text-fg ${fort ? "text-[20px]" : "text-[15px]"}`}>{value}</span>
        {unit && <span className="text-[11px] font-medium text-fg-3">{unit}</span>}
      </dd>
    </div>
  );
}

/** Encart d'un panneau : une précision (`info`), une réserve (`warn`) ou un échec (`danger`). Le ton est doublé d'une icône. */
export function Encart({ tone = "info", role, children }: { tone?: "info" | "warn" | "danger"; role?: "alert" | "status"; children: ReactNode }) {
  const tones = {
    info: "border-line bg-surface-2 text-fg-2",
    warn: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    danger: "border-danger-500/30 bg-danger-500/10 text-danger-600 dark:text-danger-400",
  } as const;
  return (
    <p role={role} className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[12px] leading-snug ${tones[tone]}`}>
      <Icon path={tone === "info" ? UI_ICONS.info : UI_ICONS.alert} size={14} className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** La méthode et ses limites, repliées : à portée de clic sans repousser les réglages sous le pli. */
export function Methode({ children }: { children: ReactNode }) {
  const c = useModules().carte;
  return (
    <details className="group rounded-lg border border-line bg-surface-2 text-[12px] text-fg-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-2.5 font-medium text-fg-2 hover:text-fg focus-visible:-outline-offset-2 lg:min-h-8 [&::-webkit-details-marker]:hidden">
        <Icon path={UI_ICONS.info} size={14} className="shrink-0 text-fg-3" />
        <span className="min-w-0 flex-1">{c.method}</span>
        <Icon path={UI_ICONS.caretDown} size={11} strokeWidth={2.4} className="shrink-0 text-fg-3 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <p className="px-2.5 pb-2.5 leading-relaxed">{children}</p>
    </details>
  );
}

/** Les points atteints par le phénomène, avec l'heure ; ceux que l'instant lu n'a pas encore atteints restent en retrait. */
export function Impacts({ run, tSim }: { run: SpreadRun; tSim: number }) {
  const t = useDict();
  const c = useModules().carte;
  const kindLabel: Record<SpreadPoiKind, string> = { hospital: t.sim_hospitals, unit: t.sim_units, shelter: t.sim_shelters, city: t.sim_cities };
  const atteints = run.impacts.filter((i) => i.reachedAt <= tSim).length;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="surtitre">{t.sim_impacts}</h4>
        {run.impacts.length > 0 && (
          <span className="text-[11px] tabular-nums text-fg-3">{tpl(c.impacts_count, { n: atteints, total: run.impacts.length })}</span>
        )}
      </div>
      {run.impacts.length === 0 ? (
        <p className="text-[12px] text-fg-3">{t.sim_none_hit}</p>
      ) : (
        <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>
          {run.impacts.map((i) => {
            const { h, m } = hm(i.reachedAt);
            const atteint = i.reachedAt <= tSim;
            return (
              <li key={i.id} className="flex items-center gap-2 px-2.5 py-1.5">
                {/* Atteint ou à venir : la pastille pleine ou creuse le dit, pas seulement l'estompage. */}
                <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full border ${atteint ? "border-danger-500 bg-danger-500" : "border-fg-3"}`} />
                <span className={`min-w-0 flex-1 truncate text-[12.5px] ${atteint ? "text-fg" : "text-fg-3"}`}>
                  <span className="font-semibold">{i.nom}</span>
                  <span className="text-fg-3"> · {kindLabel[i.kind]}</span>
                </span>
                <span className={`shrink-0 font-mono text-[11px] tabular-nums ${atteint ? "text-fg-2" : "text-fg-3"}`}>{tpl(t.sim_reached_at, { t: `${h} h ${m}` })}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
