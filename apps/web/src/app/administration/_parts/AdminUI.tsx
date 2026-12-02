"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

// ============================================================================
// Pièces communes aux écrans d'administration et au profil : libellés de
// champ, interrupteur, ligne de réglage, encarts. Une seule définition, pour
// qu'un réglage se présente de la même façon d'un écran à l'autre.
// ============================================================================

/** Libellé d'un champ. */
export const LABEL = "mb-1.5 block text-[13px] font-medium text-fg-2";
/** Champ : 16 px sous `md` — en dessous, iOS zoome à la prise de focus. */
export const FIELD = "input-champ text-base md:text-sm";
/** Aide sous un champ. */
export const HINT = "mt-1.5 text-xs leading-snug text-fg-3";
/** Erreur sous un champ. */
export const FIELD_ERROR = "mt-1.5 flex items-start gap-1.5 text-xs font-medium leading-snug text-danger-600 dark:text-danger-400";
/** Bouton-pictogramme d'une ligne, sans couleur (44 px au doigt, compact au pointeur). */
export const ICON_BTN_BASE =
  "cible-tactile flex shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 lg:h-8 lg:w-8";
/** Le même, neutre : la couleur ne vient qu'au survol. */
export const ICON_BTN = `${ICON_BTN_BASE} text-fg-3 hover:bg-surface-3 hover:text-fg`;

/** Erreur d'un champ, annoncée dès qu'elle paraît. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className={FIELD_ERROR}>
      <Icon path={UI_ICONS.info} size={13} className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

const NOTICE_TONES = {
  info: "border-line bg-surface-2 text-fg-2",
  warn: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  danger: "border-danger-500/30 bg-danger-500/10 text-danger-600 dark:text-danger-400",
} as const;

/**
 * Encart : une précision (neutre), une mise en garde (ambre) ou un échec
 * (rouge). Le pictogramme et le texte portent le sens, la teinte l'appuie.
 */
export function Notice({
  tone = "info",
  icon = UI_ICONS.info,
  role,
  action,
  children,
}: {
  tone?: keyof typeof NOTICE_TONES;
  icon?: string;
  role?: "status" | "alert";
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div role={role} className={`flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border px-3 py-2.5 text-[13px] leading-snug ${NOTICE_TONES[tone]}`}>
      <Icon path={icon} size={15} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 basis-48">{children}</div>
      {action}
    </div>
  );
}

/** Écran réservé : ce que c'est, et à qui il s'adresse — sans dramatiser. */
export function AccessNotice({ title, text }: { title: string; text: string }) {
  return (
    <section className="flex min-h-[50dvh] animate-fade-in items-center justify-center motion-reduce:animate-none">
      <div className="carte flex w-full max-w-[420px] flex-col items-center gap-3 p-6 text-center sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface-3 text-fg-2">
          <Icon path={UI_ICONS.shield} size={22} />
        </span>
        <h2 className="text-base font-semibold text-fg">{title}</h2>
        <p className="text-sm leading-relaxed text-fg-2">{text}</p>
      </div>
    </section>
  );
}

/**
 * Interrupteur. L'état est ÉCRIT à côté du curseur (`onLabel` / `offLabel`) :
 * une teinte seule ne dit rien à qui ne distingue pas l'or du gris.
 */
export function Toggle({
  checked,
  onChange,
  label,
  onLabel,
  offLabel,
  disabled = false,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Nom du réglage, pour les lecteurs d'écran. */
  label: string;
  onLabel: string;
  offLabel: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-[32px] shrink-0 items-center gap-2 rounded-lg px-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 max-lg:min-h-[44px]"
    >
      <span aria-hidden className={checked ? "text-fg" : "text-fg-3"}>
        {checked ? onLabel : offLabel}
      </span>
      <span
        aria-hidden
        className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full border px-0.5 transition-colors ${
          checked ? "border-transparent bg-accent-fill" : "border-line-strong bg-surface-3"
        }`}
      >
        <span
          className={`flex h-3.5 w-3.5 items-center justify-center rounded-full transition-transform duration-150 motion-reduce:transition-none ${
            checked ? "translate-x-4 bg-accent-on text-accent-fill rtl:-translate-x-4" : "bg-fg-3"
          }`}
        >
          {checked && <Icon path={UI_ICONS.check} size={9} strokeWidth={4} />}
        </span>
      </span>
    </button>
  );
}

/**
 * Une ligne de réglage : à gauche ce qu'on règle et ce que cela change, à
 * droite la commande. Sous `sm` la commande passe sous le texte.
 */
export function SettingRow({
  label,
  description,
  htmlFor,
  wide = false,
  children,
}: {
  label: ReactNode;
  description?: ReactNode;
  htmlFor?: string;
  /** Commande large (champ de texte, zone de saisie) : toujours sous le texte. */
  wide?: boolean;
  children: ReactNode;
}) {
  const Label = htmlFor ? "label" : "div";
  return (
    <div className={`flex gap-x-6 gap-y-2 px-4 py-3.5 ${wide ? "flex-col" : "flex-col sm:flex-row sm:items-center"}`}>
      <div className="min-w-0 flex-1">
        <Label {...(htmlFor ? { htmlFor } : {})} className="block text-sm font-medium text-fg">
          {label}
        </Label>
        {description && <p className="mt-0.5 text-[13px] leading-snug text-fg-2">{description}</p>}
      </div>
      <div className={wide ? "min-w-0" : "min-w-0 shrink-0 sm:max-w-[55%]"}>{children}</div>
    </div>
  );
}

/** Bloc fantôme pendant un chargement. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-surface-3 motion-reduce:animate-none ${className}`} />;
}

/** Pastille de présence : pleine = connecté, creuse = absent. */
export function PresenceDot({ online, label, ring = "ring-surface" }: { online: boolean; label: string; ring?: string }) {
  return (
    <span
      title={label}
      className={`absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full ring-2 ${ring} ${online ? "bg-emerald-500" : "border-2 border-fg-3 bg-surface"}`}
    >
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Initiales d'un compte sur un disque neutre, avec sa présence éventuelle. */
export function AccountDisc({ text, size = 36, children }: { text: string; size?: number; children?: ReactNode }) {
  return (
    <span
      className="relative flex shrink-0 items-center justify-center rounded-full bg-surface-3 font-semibold text-fg-2"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.32) }}
    >
      <span aria-hidden>{text}</span>
      {children}
    </span>
  );
}
