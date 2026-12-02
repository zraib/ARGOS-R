"use client";

// ============================================================================
// IRIS — graphiques en barres du produit
//
// Deux formes : barres horizontales (« bars », un classement) et colonnes
// (« columns », une série courte dans le temps ou par catégorie). Des aplats
// sans relief : une face de côté s'ajouterait à la hauteur lue et fausserait
// la comparaison.
//
// HTML et flex purs — aucune librairie de graphes, le bundle reste
// auto-hébergé, et le texte garde sa taille réelle quelle que soit celle de la
// carte (un SVG mis à l'échelle rétrécit ses étiquettes avec lui).
//
// La valeur de chaque marque est toujours ÉCRITE, en encre de texte : la
// couleur de la série (`couleur`, fournie par l'appelant — voir `palette.ts`)
// ne porte jamais l'information seule.
// ============================================================================

import { useDict, useModules } from "@/lib/store";
import { labelValue } from "@/lib/i18n/format";
import { Panel } from "@/components/ui/Panel";

export interface ChartDatum {
  label: string;
  subtitle?: string;
  value: number;
  couleur: string;
}

function fmtValue(v: number): string {
  if (!isFinite(v)) return "0";
  const cleaned = Math.round(v * 100) / 100;
  if (Math.abs(cleaned - Math.round(cleaned)) < 1e-9) return String(Math.round(cleaned));
  const s = cleaned.toFixed(2);
  return s.replace(/\.?0+$/, "");
}

/** Valeur telle qu'on l'écrit : avec son unité quand l'appelant la donne (« 93 % »). */
function ecrit(v: number, unite?: string): string {
  return unite ? `${fmtValue(v)}\u00a0${unite}` : fmtValue(v);
}

/** Phrase lue par un lecteur d'écran à la place du dessin. */
function resume(titre: string, data: ChartDatum[], unite?: string): string {
  const valeurs = data.map((d) => `${d.label} ${ecrit(d.value, unite)}`).join(", ");
  return titre ? `${titre} — ${valeurs}` : valeurs;
}

/** Ce que l'appelant sait de la mesure et que la série seule ne dit pas. */
interface Echelle {
  /** Unité écrite après chaque valeur (« % », « min »). */
  unite?: string;
  /**
   * Valeur qui remplit la barre. Sans elle, la plus grande valeur de la série
   * sert d'étalon — juste pour un classement, faux pour une part : 77 % ne doit
   * pas dessiner une barre pleine.
   */
  max?: number;
}

function Vide({ label }: { label: string }) {
  return (
    <div role="status" className="flex h-full min-h-[96px] items-center justify-center text-xs text-fg-3">
      {label}
    </div>
  );
}

/** Classement : libellé et valeur sur une ligne, la barre dessous sur toute la largeur. */
function Bars({ data, unite, max: plafond }: { data: ChartDatum[] } & Echelle) {
  const max = plafond && plafond > 0 ? plafond : Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="flex min-w-0 flex-col gap-3">
      {data.map((d, i) => (
        <li key={`${d.label}-${d.subtitle ?? ""}-${i}`} className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-[13px] leading-tight text-fg" title={d.subtitle ? `${d.label} · ${d.subtitle}` : d.label}>
              {d.label}
              {d.subtitle ? <span className="text-fg-3"> · {d.subtitle}</span> : null}
            </span>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-fg">{ecrit(d.value, unite)}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div
              className="h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
              style={{ width: `${Math.max(0, Math.min(100, (d.value / max) * 100))}%`, backgroundColor: d.couleur }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Hauteur réservée à la valeur écrite au-dessus de chaque colonne. */
const TETE = 18;

/** Colonnes à plat, ancrées sur la ligne de base, sommet arrondi. */
function Columns({ data, titre, unite, max: plafond }: { data: ChartDatum[]; titre: string } & Echelle) {
  const t = useDict();
  const max = plafond && plafond > 0 ? plafond : Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex h-full min-h-[180px] flex-col" role="img" aria-label={resume(titre, data, unite)}>
      <div className="flex min-h-0 flex-1 gap-1.5 border-b border-line-strong px-1 sm:gap-2">
        {data.map((d, i) => {
          const part = Math.max(0, Math.min(1, d.value / max));
          const hauteur = `calc((100% - ${TETE}px) * ${part})`;
          return (
            <div key={`${d.label}-${i}`} className="relative min-w-0 flex-1" title={labelValue(t, d.label, ecrit(d.value, unite))}>
              <span
                className={`absolute inset-x-0 text-center text-[11px] font-semibold leading-none tabular-nums ${d.value > 0 ? "text-fg" : "text-fg-3"}`}
                style={{ bottom: `calc(${hauteur} + 5px)` }}
              >
                {ecrit(d.value, unite)}
              </span>
              <span
                className={`absolute bottom-0 left-1/2 w-full max-w-[40px] -translate-x-1/2 rounded-t-[4px] transition-[height] duration-500 ease-out motion-reduce:transition-none ${d.value > 0 ? "" : "bg-line-strong"}`}
                style={{ height: hauteur, minHeight: 2, backgroundColor: d.value > 0 ? d.couleur : undefined }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-1.5 px-1 pt-1.5 sm:gap-2" aria-hidden>
        {data.map((d, i) => (
          <span key={`${d.label}-${i}`} className="min-w-0 flex-1 truncate text-center text-[11px] leading-tight text-fg-3">
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ChartCard({
  titre,
  type,
  data,
  bare = false,
  unite,
  max,
}: {
  titre: string;
  type: "bars" | "columns";
  data: ChartDatum[];
  /** Rend uniquement le corps (sans carte ni titre) — pour une tuile parente. */
  bare?: boolean;
} & Echelle) {
  const a = useModules().anticipation;
  const body =
    data.length === 0 ? (
      <Vide label={a.charts.empty} />
    ) : type === "bars" ? (
      <Bars data={data} unite={unite} max={max} />
    ) : (
      <Columns data={data} titre={titre} unite={unite} max={max} />
    );
  if (bare) return <div className="h-full min-w-0">{body}</div>;
  return (
    <Panel title={titre} className="h-full">
      {body}
    </Panel>
  );
}
