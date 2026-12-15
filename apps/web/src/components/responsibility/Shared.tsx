"use client";

// Briques partagées par les écrans de capacité tenus par un responsable
// (« Ma responsabilité », supervision, Hospinet, service morgue) : états
// d'exception, en-tête d'identité, jauges de charge, gabarits de formulaire.

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { UI_ICONS } from "@/lib/icons";
import type { Tone } from "@/components/ui/Pill";
import type { ResponsibilityKind } from "@/lib/roles";
import type { components } from "@/lib/api-client/openapi";
import { HREF } from "@/lib/nav";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EventTime } from "@/components/ui/EventTime";

/**
 * Mode SUPERVISION : le tableau de bord est consulté par un superviseur (le
 * superadmin depuis la supervision), pas par le responsable de l'entité.
 * On masque alors les liens d'édition, qui pointent vers l'entité AFFECTÉE —
 * impasse pour un compte non rattaché.
 */
const SupervisionContext = createContext(false);

export const SupervisionProvider = SupervisionContext.Provider;

/** Le tableau de bord courant est-il affiché en supervision ? */
export function useSupervision(): boolean {
  return useContext(SupervisionContext);
}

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

/** Teinte par statut d'un site mortuaire. */
export const MORGUE_SITE_TONES: Record<"op" | "partial" | "closed" | "full", Tone> = {
  op: "green",
  partial: "amber",
  closed: "gray",
  full: "red",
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
/** Ligne d'une liste éditable (service, dossier, article). */
export const ROW = "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface-2 p-3";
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

/** Jauge de charge : libellé, « occupés sur total », taux, barre au palier. */
export function Gauge({
  label, value, total, pct, level, height = "h-2",
}: { label: ReactNode; value: number | string; total: number | string; pct: number; level?: LoadLevel; height?: string }) {
  const s = useModules().sante;
  const { n, pct: pourcent } = useFormat();
  const lvl = level ?? loadLevel(pct);
  const nombre = (v: number | string) => (typeof v === "number" ? n(v) : v);
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
        {/* Le libellé est souvent un nom venu des données : sa direction suit son écriture. */}
        <span dir="auto" className="min-w-0 truncate font-medium text-fg [text-align:match-parent]">{label}</span>
        <span className="shrink-0 tabular-nums text-fg-2">
          {tpl(s.ratio, { n: nombre(value), total: nombre(total) })} · <span className={`font-semibold ${LOAD_TEXT[lvl]}`}>{pourcent(pct)}</span>
        </span>
      </div>
      <ProgressBar value={pct} fill={LOAD_FILL[lvl]} height={height} />
    </div>
  );
}

/** Entité pas encore chargée (premier rendu / requête en vol). */
/**
 * Fiche en cours de chargement. `children` — ce qui attend un geste (ordres
 * reçus, demande de moyen, compte rendu) — ne dépend pas d'elle : il reste
 * affiché au-dessus, y compris si la fiche ne se résout jamais.
 */
export function Loading({ children }: { children?: ReactNode }) {
  const m = useModules();
  const note = (
    <div className="carte p-6 text-sm text-fg-2" role="status" aria-live="polite">
      {m.resp.loading}
    </div>
  );
  if (!children) return note;
  return (
    <section className="flex flex-col gap-4">
      {children}
      {note}
    </section>
  );
}

/**
 * Où en est le compte rendu de l'entité : en retard, jamais rendu, ou
 * simplement attendu à la cadence du niveau d'alerte. Le silence d'une entité
 * est un signal pour l'état-major ; son responsable doit le lire en premier.
 */
function SitrepStatus({ kind, entityId }: { kind: ResponsibilityKind; entityId: string }) {
  const s = useModules().sante;
  const missing = useArgos((st) => st.sitrepMissing);
  const cadence = useArgos((st) => st.sitrepCadenceMin);
  const late = missing.find((x) => x.entityKind === kind && x.entityId === entityId);
  if (late) {
    const never = late.lastAt === null || late.overdueMin < 0;
    return (
      <li className="flex items-center gap-1.5 font-semibold text-red-700 dark:text-danger-400">
        <Icon path={UI_ICONS.alert} size={13} />
        {never ? s.rs_sitrep_never : tpl(s.rs_sitrep_late, { h: Math.max(1, Math.round(late.overdueMin / 60)) })}
      </li>
    );
  }
  return (
    <li className="flex items-center gap-1.5 text-fg-2">
      <Icon path={UI_ICONS.clock} size={13} className="text-fg-3" />
      {cadence >= 1440 ? s.rs_sitrep_daily : tpl(s.rs_sitrep_due, { h: Math.max(1, Math.round(cadence / 60)) })}
    </li>
  );
}

/**
 * En-tête d'un écran de responsabilité.
 *
 * Tableau de bord : l'identité de l'entité (qui, où, dans quel état), où en est
 * son compte rendu, et le chemin d'édition — une seule action principale.
 * Gestion (`back`) : le retour au tableau de bord et le titre de la saisie.
 */
export function RespHeader({
  icon, title, subtitle, badge, back = false, sitrep, meta, action,
}: {
  icon: string;
  title: string;
  subtitle: string;
  /** Pastille d'état de l'entité (posture, approvisionnement, statut du site). */
  badge?: ReactNode;
  back?: boolean;
  /** L'entité rend compte : affiche l'état de son compte rendu. */
  sitrep?: { kind: ResponsibilityKind; entityId: string };
  /** Repères supplémentaires de la ligne d'état (date de déclaration…). */
  meta?: ReactNode;
  /** Action principale à la place du lien d'édition (entité sans écran de gestion distinct). */
  action?: ReactNode;
}) {
  const m = useModules();
  const supervised = useSupervision();

  if (back) {
    return (
      <header className="flex items-center gap-3">
        <Link
          href={HREF.myresp}
          aria-label={m.sante.rs_back}
          title={m.sante.rs_back}
          className="cible-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-fg-2 transition-colors hover:border-line-strong hover:text-fg"
        >
          {/* La flèche de retour suit le sens de lecture (RTL en arabe). */}
          <Icon path={UI_ICONS.arrowLeft} size={16} strokeWidth={2} className="rtl:rotate-180" />
        </Link>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold tracking-tight text-fg">{title}</h2>
          <p className="truncate text-[13px] text-fg-2">{subtitle}</p>
        </div>
      </header>
    );
  }

  return (
    <header className="carte flex flex-wrap items-start gap-x-4 gap-y-3 p-4 sm:p-5">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sec/10 text-sec">
        <Icon path={icon} size={24} />
      </span>
      {/* `basis-56` : le titre RÉCLAME de la place, sinon (basis 0) l'action
          reste sur la première ligne et l'écrase à quelques pixels. */}
      <div className="min-w-0 flex-1 basis-56">
        {/* En supervision seulement : rappelle que le tableau est celui d'un autre. */}
        {supervised && <p className="surtitre mb-0.5 text-sec">{m.sup.viewing}</p>}
        <h2 className="break-words text-xl font-semibold leading-tight tracking-tight text-fg">{title}</h2>
        <p className="mt-0.5 text-[13px] text-fg-2">{subtitle}</p>
        {(badge || sitrep || meta) && (
          <ul className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            {badge && <li className="flex items-center">{badge}</li>}
            {sitrep && <SitrepStatus kind={sitrep.kind} entityId={sitrep.entityId} />}
            {meta}
          </ul>
        )}
      </div>
      {/* Le lien d'édition mène à l'entité AFFECTÉE : sans objet en supervision.
          Une action propre à l'écran, elle, reste offerte à qui le consulte. */}
      {action ??
        (!supervised && (
          <Link href={HREF.myrespManage} className="btn-primaire shrink-0 text-sm max-sm:w-full">
            <Icon path={UI_ICONS.edit} size={15} />
            {m.sante.rs_update}
          </Link>
        ))}
    </header>
  );
}

/** Panneau titré avec compteur optionnel. */
export function Section({ title, count, actions, children }: { title: string; count?: number; actions?: ReactNode; children: ReactNode }) {
  return (
    <Panel
      title={title}
      actions={
        (count !== undefined || actions) && (
          <>
            {count !== undefined && <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs font-medium tabular-nums text-fg-2">{count}</span>}
            {actions}
          </>
        )
      }
    >
      <div className="flex flex-col gap-3">{children}</div>
    </Panel>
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

/** Incidents qui engagent l'entité : identifiant, titre, déclaration. */
export function IncidentRows({ items }: { items: readonly { id: string; titre: string; time: string; createdAt?: string }[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((i) => (
        <li key={i.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 px-3 py-2.5">
          <Icon path={UI_ICONS.alert} size={15} className="shrink-0 text-fg-3" />
          <span className="shrink-0 font-mono text-xs text-fg-2">{i.id}</span>
          <span dir="auto" className="min-w-0 flex-1 truncate text-[13px] text-fg [text-align:match-parent]">{i.titre}</span>
          <EventTime at={i.createdAt} time={i.time} className="shrink-0 font-mono text-xs text-fg-3" />
        </li>
      ))}
    </ul>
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

