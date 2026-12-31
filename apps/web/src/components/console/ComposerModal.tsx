"use client";

// ============================================================================
// IRIS — la fenêtre d'ajout ou de modification, partout la même
//
// Règle du commandement (31 décembre 2026) : toute fenêtre qui ajoute ou
// modifie, sur n'importe quel écran, suit celles d'une unité, d'un hôpital ou
// d'un abri. Ce composant porte ce qu'elles ont en commun : à gauche les étapes
// numérotées, à droite l'aperçu de ce qu'on enregistre, la liste de ce qui
// manque, puis l'action. Un écran n'écrit que ses étapes et son aperçu.
// ============================================================================

import type { ReactNode } from "react";
import { useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { UI_ICONS } from "@/lib/icons";
import { Composer, ComposerPreview, Preflight, type PreflightItem } from "@/components/console/Composer";
import { FactList } from "@/components/console/Dossier";
import type { Signal } from "@/components/console/signal";

export function ComposerModal({
  open = true,
  title,
  eyebrow,
  onClose,
  onSubmit,
  submitLabel,
  submitIcon = UI_ICONS.check,
  cancelLabel,
  danger = false,
  busy = false,
  error,
  checks = [],
  blocked = false,
  preview,
  previewHint,
  size = "xl",
  extra,
  footer,
  children,
}: {
  open?: boolean;
  title: string;
  /** Le domaine de la fiche, en petites capitales (« Nouvelle unité · réseau d'action »). */
  eyebrow: string;
  onClose: () => void;
  /** Absent : la fenêtre se lit, elle n'enregistre rien (seul « Fermer » reste). */
  onSubmit?: () => void;
  submitLabel?: string;
  submitIcon?: string;
  cancelLabel?: string;
  /** Un geste qui retire ou refuse : le bouton le dit par sa couleur. */
  danger?: boolean;
  /** Envoi en cours : la fenêtre ne se ferme plus, le bouton attend. */
  busy?: boolean;
  error?: string | null;
  checks?: readonly PreflightItem[];
  /** Bloqué pour une raison que la liste ne porte pas (rien n'a changé…). */
  blocked?: boolean;
  /** Ce qu'on enregistre, tel qu'on le relira. */
  preview?: ReactNode;
  previewHint?: string;
  size?: "lg" | "xl" | "2xl";
  /** Sous « Annuler » : un geste à part (retirer la fiche, supprimer). */
  extra?: ReactNode;
  /** Sous les étapes, sur toute la largeur : ce qui s'est passé avant (l'historique d'une fiche). */
  footer?: ReactNode;
  /** Des `ComposerStep`. */
  children: ReactNode;
}) {
  const t = useDict();
  const k = useModules().console.compose;
  const ready = !blocked && checks.every((c) => c.ok || c.optional);
  const fermer = () => {
    if (!busy) onClose();
  };
  return (
    <Modal open={open} title={title} onClose={fermer} size={size}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) onSubmit?.();
        }}
      >
        <Composer
          eyebrow={eyebrow}
          aside={
            <>
              {preview && (
                <ComposerPreview title={k.preview_record} hint={previewHint ?? (!onSubmit ? undefined : danger ? k.preview_danger_hint : k.preview_record_hint)}>
                  {preview}
                </ComposerPreview>
              )}
              {checks.length > 0 && <Preflight title={k.checks_save} items={checks} />}
              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium leading-snug text-red-700 dark:text-danger-400">
                  <Icon path={UI_ICONS.alert} size={15} className="mt-0.5 shrink-0" />
                  {error}
                </p>
              )}
              <div className="flex flex-col gap-2">
                {onSubmit && (
                  <button type="submit" className={`${danger ? "btn-danger" : "btn-primaire"} cible-tactile w-full justify-center text-sm`} disabled={!ready || busy} aria-busy={busy}>
                    <Icon path={submitIcon} size={15} />
                    {submitLabel}
                  </button>
                )}
                <button type="button" className={`${onSubmit ? "btn-discret" : "btn-secondaire"} cible-tactile w-full justify-center text-sm`} onClick={fermer} disabled={busy}>
                  {cancelLabel ?? (onSubmit ? t.cancel : t.cp_close)}
                </button>
                {extra}
              </div>
            </>
          }
        >
          {children}
        </Composer>
        {footer && <div className="mt-6 border-t border-line pt-5">{footer}</div>}
      </form>
    </Modal>
  );
}

/** L'aperçu d'une fiche qui n'est pas un nœud du réseau (un besoin, un ordre, une demande) : son titre, ses marques, ses faits. */
export function ComposerSummary({ code, title, marks, facts }: { code?: string; title: ReactNode; marks?: ReactNode; facts?: { label: string; value: ReactNode; signal?: Signal }[] }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3.5 shadow-card">
      <div>
        {(code || marks) && (
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {code && <span dir="ltr" className="font-mono text-[11px] text-fg-3">{code}</span>}
            {marks}
          </div>
        )}
        <p dir="auto" className="break-words text-[14px] font-semibold leading-snug text-fg [text-align:match-parent]">{title}</p>
      </div>
      {facts && facts.length > 0 && <FactList facts={facts} />}
    </div>
  );
}
