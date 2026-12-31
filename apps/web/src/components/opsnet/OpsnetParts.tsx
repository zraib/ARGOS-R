"use client";

import type { ReactNode } from "react";
import { useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { DISPO_TONE, dispoLabel } from "@/lib/helpers";
import type { Shelter } from "@/lib/data/modules";
import type { Unit } from "@/lib/types";

// ============================================================================
// OPSnet — pièces communes aux écrans des forces et du soutien
//
// Les petites pièces partagées par Opsnet, Abris et les fiches (recherche,
// compteur, états, seuils). Les cartes des réseaux sont celles de la console
// (`components/console`), communes à Opsnet, Hospinet et Abris.
//
// LES COULEURS D'ÉTAT SONT ICI AUSSI. La section est verte : ce vert est un
// repère (icônes, traits), jamais un état. Le vert, l'ambre et le rouge d'une
// jauge viennent de `ETAT_*`, et l'état est toujours écrit à côté.
// ============================================================================

/** État d'une grandeur qui se sature : occupation, engagement. */
export type Etat = "ok" | "tendu" | "critique";

/** Seuils communs à toute la section : tendu à 75 %, critique à 92 %. */
export function etatSaturation(pct: number): Etat {
  return pct >= 92 ? "critique" : pct >= 75 ? "tendu" : "ok";
}

/** Remplissage d'une jauge, texte d'un état, trait d'un anneau SVG. */
export const ETAT_FOND: Record<Etat, string> = { ok: "bg-emerald-500", tendu: "bg-amber-500", critique: "bg-danger-500" };
export const ETAT_TEXTE: Record<Etat, string> = {
  ok: "text-emerald-700 dark:text-emerald-400",
  tendu: "text-amber-800 dark:text-amber-400",
  critique: "text-red-700 dark:text-danger-400",
};
export const ETAT_TRAIT: Record<Etat, string> = { ok: "stroke-emerald-500", tendu: "stroke-amber-500", critique: "stroke-danger-500" };
/** Teinte de la tuile de chiffre clé qui porte cet état. */

export const DISPOS: Unit["dispo"][] = ["ready", "standby", "deployed"];

const APPRO_TON: Record<Shelter["supplies"], Tone> = { ok: "green", low: "amber", critical: "red" };

/** Nombres dans la langue de l'écran (chiffres latins en arabe, comme au Maroc). */
export function useNombre(): (v: number) => string {
  return useFormat().n;
}

// --- pastilles d'état ----------------------------------------------------------

/** Disponibilité d'une unité : le vocabulaire et les teintes communs à toute la plateforme. */
export function EtatUnite({ dispo }: { dispo: Unit["dispo"] }) {
  const t = useDict();
  return <Pill tone={DISPO_TONE[dispo]} label={dispoLabel(dispo, t)} />;
}

export function EtatAppro({ niveau }: { niveau: Shelter["supplies"] }) {
  const m = useModules();
  const label: Record<Shelter["supplies"], string> = { ok: m.shelters.sup_ok, low: m.shelters.sup_low, critical: m.shelters.sup_critical };
  return <Pill tone={APPRO_TON[niveau]} label={label[niveau]} />;
}

// --- petits rendus -------------------------------------------------------------

/** Une jauge légendée : ce qu'elle mesure à gauche, la valeur à droite, la barre dessous. */
export function Mesure({ label, value, pct, etat }: { label: string; value: ReactNode; pct: number; etat: Etat }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
        <span className="text-fg-2">{label}</span>
        <span className="font-medium tabular-nums text-fg">{value}</span>
      </div>
      <ProgressBar value={pct} fill={ETAT_FOND[etat]} />
    </div>
  );
}

/** Ligne « libellé … valeur » d'une carte. */
export function Ligne({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-fg-2">{label}</dt>
      <dd className="min-w-0 break-words text-end font-medium text-fg">{children}</dd>
    </div>
  );
}

/** Couple libellé/valeur d'une fiche (modale, carte mobile). */
export function Champ({ label, mono, className = "", children }: { label: string; mono?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-[11px] font-medium uppercase tracking-wider text-fg-3">{label}</dt>
      <dd className={`mt-0.5 break-words text-[13px] text-fg ${mono ? "font-mono tabular-nums" : ""}`}>{children}</dd>
    </div>
  );
}

/** Champ de recherche d'une barre d'outils : il filtre la liste, sans suggestions. */
export function Recherche({ value, onChange, label, className = "" }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <Icon path={UI_ICONS.search} size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-fg-3" />
      {/* 16 px sur téléphone : sous cette taille, iOS zoome à la mise au point. */}
      <input
        type="search"
        className="input-champ w-full ps-8 text-base md:text-sm"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
      />
    </div>
  );
}

/** « 4 sur 12 » à côté de la recherche : ce que le filtre laisse voir. */
export function Compteur({ n, total }: { n: number; total: number }) {
  const c = useModules().capacite;
  const nombre = useNombre();
  return (
    <span className="shrink-0 text-xs tabular-nums text-fg-3" role="status" aria-label={tpl(c.shown, { n: nombre(n), total: nombre(total) })}>
      {nombre(n)} {tpl(c.of_total, { t: nombre(total) })}
    </span>
  );
}

/** Liste en cours de lecture : trois traits qui battent, jamais de contenu factice. */
export function Chargement() {
  const c = useModules().capacite;
  return (
    <div className="carte flex flex-col gap-3 p-4" role="status" aria-busy="true">
      <span className="sr-only">{c.loading}</span>
      {["w-2/3", "w-1/2", "w-3/5"].map((w) => (
        <span key={w} aria-hidden className={`h-3 animate-pulse rounded-full bg-surface-3 motion-reduce:animate-none ${w}`} />
      ))}
    </div>
  );
}

/**
 * Message d'alerte en clair : un énoncé qui se lit et se transmet, pas une
 * pastille. `vif` l'annonce aux lecteurs d'écran dès qu'il paraît — pour une
 * erreur qui suit un geste, pas pour un constat affiché avec la page.
 */
export function Alerte({ vif, children }: { vif?: boolean; children: ReactNode }) {
  return (
    <p role={vif ? "alert" : undefined} className="flex items-start gap-2 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium leading-snug text-red-700 dark:text-danger-400">
      <Icon path={UI_ICONS.alert} size={15} className="mt-0.5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** Ce qu'on sait de la nature d'un abri : camp de tentes et son gabarit, ou bâtiment en dur. */
export function useTypologie(): (a: Shelter) => string | null {
  const m = useModules();
  return (a) => {
    if (a.kind === "tentes" && a.tents) return tpl(m.capacite.opsnet.tents, { n: a.tents, p: a.perTent ?? "—" });
    if (a.kind === "hybride") {
      const batiment = m.shelters[`b_${a.building ?? "autre"}` as const];
      // Un plan composé peut mêler des tentes de tailles différentes : il n'a alors pas de « par tente ».
      return a.perTent ? tpl(m.capacite.opsnet.hybrid, { b: batiment, n: a.tents ?? "—", p: a.perTent }) : tpl(m.capacite.opsnet.hybrid_mixed, { b: batiment, n: a.tents ?? "—" });
    }
    return a.building ? m.shelters[`b_${a.building}` as const] : null;
  };
}

export const GRILLE_CARTES = "grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-4";
