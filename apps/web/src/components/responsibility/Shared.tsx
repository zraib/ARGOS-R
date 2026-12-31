"use client";

// Briques partagées par les écrans de capacité (Hospinet, service morgue,
// poste d'un responsable) : états d'exception, paliers de charge, gabarits de
// formulaire.

import type { ReactNode } from "react";
import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import type { Tone } from "@/components/ui/Pill";
import type { components } from "@/lib/api-client/openapi";

/** Service de soins tel que servi par l'API (/hospitals/:id/wards, contrat OpenAPI). */
export type Ward = components["schemas"]["HospitalWard"];

export const WARD_STATUSES = ["open", "saturated", "closed"] as const;

/** Teinte de pastille par statut de service. */
export const WARD_TONES: Record<Ward["statut"], Tone> = {
  open: "green",
  saturated: "red",
  closed: "gray",
};

/**
 * Teinte par étape d'un dossier mortuaire. Volontairement sobre : un corps non
 * identifié appelle un travail, pas une alarme — le rouge reste au site plein.
 */
export const DVI_TONES: Record<"unidentified" | "in_progress" | "identified" | "released", Tone> = {
  unidentified: "amber",
  in_progress: "blue",
  identified: "green",
  released: "gray",
};

// ----------------------------------------------------------------------------
// Niveau de charge. Une occupation se lit sur trois paliers — nominal, tendu,
// critique — et se dit toujours avec son chiffre : la couleur ne fait
// qu'appuyer. L'ambre porte « tendu » ; l'or reste l'accent des actions.
// ----------------------------------------------------------------------------

export type LoadLevel = "ok" | "tight" | "critical";

/** Palier d'un taux d'occupation (0–100). Hospinet sature à 92 %, le reste à 90 %. */
export function loadLevel(pct: number, critical = 90, tight = 75): LoadLevel {
  if (pct >= critical) return "critical";
  if (pct >= tight) return "tight";
  return "ok";
}

export const LOAD_FILL: Record<LoadLevel, string> = {
  ok: "bg-emerald-500",
  tight: "bg-amber-500",
  critical: "bg-danger-500",
};

export const LOAD_TEXT: Record<LoadLevel, string> = {
  ok: "text-emerald-700 dark:text-emerald-400",
  tight: "text-amber-800 dark:text-amber-400",
  critical: "text-red-700 dark:text-danger-400",
};

export const LOAD_TONE: Record<LoadLevel, Tone> = { ok: "green", tight: "amber", critical: "red" };

// ----------------------------------------------------------------------------
// Gabarits de formulaire et de liste
// ----------------------------------------------------------------------------

/** Libellé d'un champ. */
export const LABEL = "mb-1 block text-xs font-medium text-fg-2";
/** Champ : 16 px sur téléphone (sous ce seuil iOS zoome au focus), 14 px au bureau. */
export const FIELD = "input-champ text-base md:text-sm";
/** Aide sous un champ. */
export const HINT = "mt-1 text-xs leading-snug text-fg-3";
/** Petit libellé de donnée dans une fiche. */
export const DT = "text-[11px] font-medium uppercase tracking-wide text-fg-3";

/**
 * Puce de choix ou de filtre. La sélection se lit sans la couleur : bordure
 * pleine et texte en demi-gras, l'or ne fait qu'appuyer.
 */
export function choiceCls(active: boolean): string {
  return `inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 max-lg:min-h-[44px] ${
    active ? "border-accent bg-accent-fill/15 font-semibold text-accent" : "border-line bg-surface font-medium text-fg-2 hover:border-line-strong hover:text-fg"
  }`;
}

/** Message d'erreur d'un formulaire, annoncé aux lecteurs d'écran. */
export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex items-start gap-1.5 text-xs font-semibold text-red-700 dark:text-danger-400">
      <Icon path={UI_ICONS.alert} size={13} className="mt-px shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Bouton d'icône seule : nom accessible obligatoire, 44 px au doigt. */
export function IconButton({
  icon, label, onClick, danger = false, disabled = false,
}: { icon: string; label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`cible-tactile flex shrink-0 items-center justify-center rounded-lg p-2 text-fg-3 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        danger ? "hover:bg-danger-500/10 hover:text-red-700 dark:hover:text-danger-400" : "hover:bg-surface-3 hover:text-fg"
      }`}
    >
      <Icon path={icon} size={15} />
    </button>
  );
}

/** Titre d'un bloc posé hors panneau (au-dessus d'une table, d'une grille de cartes). */
export function BlockTitle({ title, count, actions }: { title: string; count?: number; actions?: ReactNode }) {
  return (
    <header className="flex min-h-[32px] flex-wrap items-center gap-x-3 gap-y-2">
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      {count !== undefined && <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs font-medium tabular-nums text-fg-2">{count}</span>}
      {actions && <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

function Notice({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    // `dvh` et carte fluide : à 375 px, une largeur figée de 460 px déborderait.
    <section className="flex min-h-[60dvh] items-center justify-center">
      <div className="carte flex w-full max-w-[460px] flex-col items-center gap-3 p-6 text-center sm:p-8">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sec/10 text-sec">
          <Icon path={icon} size={22} />
        </span>
        <h2 className="text-base font-semibold text-fg">{title}</h2>
        <p className="text-sm leading-relaxed text-fg-2">{text}</p>
      </div>
    </section>
  );
}

/**
 * Le rôle actif n'est pas un rôle de responsable, ou aucune entité ne lui est
 * affectée (compte à corriger par l'administrateur — l'API refuserait de toute
 * façon toute action).
 */
export function NoResponsibility({ unassigned = false }: { unassigned?: boolean }) {
  const m = useModules();
  return (
    <Notice
      icon={UI_ICONS.shield}
      title={unassigned ? m.resp.unassigned_title : m.resp.none_title}
      text={unassigned ? m.resp.unassigned_text : m.resp.none_text}
    />
  );
}

