"use client";

import { useMemo, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import type { Shelter } from "@/lib/data/modules";
import type { Unit } from "@/lib/types";

// ============================================================================
// OPSnet — pièces communes aux écrans des forces et du soutien
//
// Une unité se présente pareil dans « Unités » et dans l'onglet d'OPSnet, un
// abri pareil dans « Abris » et dans OPSnet : la carte est écrite UNE fois,
// ici. Deux copies auraient divergé au premier retouchage, et l'état-major
// aurait eu à réapprendre la même unité d'un écran à l'autre.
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
  tendu: "text-amber-700 dark:text-amber-400",
  critique: "text-danger-600 dark:text-danger-400",
};
export const ETAT_TRAIT: Record<Etat, string> = { ok: "stroke-emerald-500", tendu: "stroke-amber-500", critique: "stroke-danger-500" };
/** Teinte de la tuile de chiffre clé qui porte cet état. */
export const ETAT_TEINTE: Record<Etat, "green" | "amber" | "danger"> = { ok: "green", tendu: "amber", critique: "danger" };

/**
 * Disponibilité d'une unité. Prête : vert. En alerte : ambre. Déployée : bleu —
 * une information, pas une alerte : l'unité travaille, elle n'est pas en défaut.
 */
export const DISPO_TON: Record<Unit["dispo"], Tone> = { ready: "green", standby: "amber", deployed: "blue" };
export const DISPO_FOND: Record<Unit["dispo"], string> = { ready: "bg-emerald-500", standby: "bg-amber-500", deployed: "bg-blue-500" };
export const DISPOS: Unit["dispo"][] = ["ready", "standby", "deployed"];

const APPRO_TON: Record<Shelter["supplies"], Tone> = { ok: "green", low: "amber", critical: "red" };

/** Nombres dans la langue de l'écran (chiffres latins en arabe, comme au Maroc). */
export function useNombre(): (v: number) => string {
  const lang = useArgos((s) => s.lang);
  // Fonction STABLE tant que la langue ne change pas : elle sert de dépendance
  // aux calculs mémorisés des écrans.
  return useMemo(() => {
    const locale = lang === "ar" ? "ar-MA" : lang;
    return (v: number) => v.toLocaleString(locale);
  }, [lang]);
}

// --- pastilles d'état ----------------------------------------------------------

export function EtatUnite({ dispo }: { dispo: Unit["dispo"] }) {
  const c = useModules().capacite;
  return <Pill tone={DISPO_TON[dispo]} label={c.unit_state[dispo]} />;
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

/** « 1 305 / 3 450 » : le chiffre fort, puis son total en retrait. Passe à la ligne entre les deux, jamais dedans. */
export function Ratio({ value, total }: { value: string; total: string }) {
  return (
    <>
      <span className="whitespace-nowrap">{value}</span>{" "}
      <span className="whitespace-nowrap text-sm font-medium text-fg-3">/ {total}</span>
    </>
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
        className="input-champ w-full py-2 ps-8 text-base md:text-sm"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
      />
    </div>
  );
}

/** « 4 / 12 » à côté de la recherche : ce que le filtre laisse voir. */
export function Compteur({ n, total }: { n: number; total: number }) {
  const c = useModules().capacite;
  return (
    <span className="shrink-0 font-mono text-xs tabular-nums text-fg-3" role="status" aria-label={tpl(c.shown, { n, total })}>
      {n} / {total}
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
    <p role={vif ? "alert" : undefined} className="flex items-start gap-2 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium leading-snug text-danger-600 dark:text-danger-400">
      <Icon path={UI_ICONS.alert} size={15} className="mt-0.5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

// --- cartes d'unité et d'abri ----------------------------------------------------

const CARTE = "carte group relative flex flex-col gap-3 p-4 transition-[border-color,box-shadow] duration-150 hover:border-sec/50 hover:shadow-raised";
/** Le bouton du titre couvre toute la carte : une seule cible, au doigt comme au clavier. */
const TITRE_ETENDU =
  "text-start outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[rgb(var(--focus))]";
const PUCE = "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sec/10 text-sec";

function Pied({ label }: { label: string }) {
  return (
    <div aria-hidden className="mt-auto flex items-center justify-end gap-1 border-t border-line pt-2.5 text-xs font-medium text-fg-3 transition-colors group-hover:text-sec">
      {label}
      <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.2} className="rtl:rotate-180" />
    </div>
  );
}

/** Ce qu'on sait de la nature d'un abri : camp de tentes et son gabarit, ou bâtiment en dur. */
export function useTypologie(): (a: Shelter) => string | null {
  const m = useModules();
  return (a) => {
    if (a.kind === "tentes" && a.tents) return tpl(m.capacite.opsnet.tents, { n: a.tents, p: a.perTent ?? "—" });
    return a.building ? m.shelters[`b_${a.building}` as const] : null;
  };
}

export function UnitCard({ unit: u, onOpen }: { unit: Unit; onOpen: () => void }) {
  const t = useDict();
  const c = useModules().capacite;
  const n = useNombre();
  return (
    <li className={CARTE}>
      <div className="flex items-start gap-3">
        <span className={PUCE} aria-hidden>
          <Icon path={NAV_ICONS.units} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-semibold leading-snug text-fg">
            <button type="button" onClick={onOpen} aria-label={tpl(c.open_sheet, { nom: u.nom })} className={TITRE_ETENDU}>
              {u.nom}
            </button>
          </h3>
          <p className="mt-0.5 truncate text-xs text-fg-2">{u.ville}</p>
        </div>
        <span className="shrink-0">
          <EtatUnite dispo={u.dispo} />
        </span>
      </div>
      {/* Une préparation ÉLEVÉE est bonne : la barre se lit à l'envers d'un taux
          d'occupation, d'où le complément. */}
      <Mesure label={t.ops_readiness} value={`${u.readiness} %`} pct={u.readiness} etat={etatSaturation(100 - u.readiness)} />
      <dl className="flex flex-col gap-1.5 text-xs">
        <Ligne label={t.ops_commander}>{u.cmdt}</Ligne>
        <Ligne label={t.ops_strength}>
          <span className="tabular-nums">{n(u.eff)}</span>
        </Ligne>
      </dl>
      <Pied label={t.view} />
    </li>
  );
}

export function ShelterCard({ shelter: a, onOpen }: { shelter: Shelter; onOpen: () => void }) {
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const n = useNombre();
  const typologie = useTypologie()(a);
  const pct = Math.round((100 * a.occupants) / Math.max(1, a.capacity));
  const ages = [
    { label: t.ops_children, value: a.children },
    { label: t.ops_adults, value: a.adults },
    { label: t.ops_elderly, value: a.elderly },
  ];
  const recense = ages.some((d) => d.value > 0);

  return (
    <li className={CARTE}>
      <div className="flex items-start gap-3">
        <span className={PUCE} aria-hidden>
          <Icon path={NAV_ICONS.shelters} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-semibold leading-snug text-fg">
            <button type="button" onClick={onOpen} aria-label={tpl(c.open_sheet, { nom: a.nom })} className={TITRE_ETENDU}>
              {a.nom}
            </button>
          </h3>
          <p className="mt-0.5 truncate text-xs text-fg-2">
            {a.ville}
            {typologie ? ` · ${typologie}` : ""}
          </p>
        </div>
        <span className="shrink-0">
          <EtatAppro niveau={a.supplies} />
        </span>
      </div>
      <Mesure label={t.ops_occupancy} value={`${n(a.occupants)} / ${n(a.capacity)} · ${pct} %`} pct={pct} etat={etatSaturation(pct)} />
      {recense ? (
        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-surface-2 px-2 py-2 text-center">
          {ages.map((d) => (
            <div key={d.label} className="flex min-w-0 flex-col-reverse">
              <dt className="truncate text-[11px] text-fg-3">{d.label}</dt>
              <dd className="text-sm font-semibold tabular-nums text-fg">{n(d.value)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        // Un recensement absent est DIT : trois zéros se liraient « aucun enfant ».
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-fg-3">{c.opsnet.census_missing}</p>
      )}
      <dl className="flex flex-col gap-1.5 text-xs">
        <Ligne label={t.ops_staff}>
          <span className="tabular-nums">{n(a.staff)}</span>
        </Ligne>
        <Ligne label={t.ops_needs}>{a.needs.trim() || "—"}</Ligne>
      </dl>
      <Pied label={t.view} />
    </li>
  );
}

/** Grille des cartes d'entité : une colonne au téléphone, trois sur un poste, quatre sur un mur d'images. */
export const GRILLE_CARTES = "grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-4";
