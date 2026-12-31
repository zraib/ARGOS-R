"use client";

// ============================================================================
// IRIS — pièces communes des registres de Capacité (ADR 0032) : droits
// d'engagement du compte, phrase d'échec, case de sélection, barre d'actions
// d'une sélection.
// ============================================================================

import type { ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { hasPermission } from "@/lib/permissions";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import type { RosterFailure } from "@/lib/store/slices/roster";
import type { RegistresDict } from "@/lib/i18n/areas/registres.fr";

/**
 * Ce que le compte peut faire des engagements, d'après la matrice : affecter
 * (`assignments:create`, le COIA et le PC FAR) et libérer (`assignments:update`). Le serveur le redit à
 * chaque lecture (`canAssign`, `canRelease`) et retranche les incidents hors
 * de portée.
 */
export function useEngagementRights(): { canAssign: boolean; canRelease: boolean } {
  const permissions = useArgos((s) => s.permissions);
  return { canAssign: hasPermission(permissions, "assignments:create"), canRelease: hasPermission(permissions, "assignments:update") };
}

/** La phrase d'un refus : le motif du serveur quand il en écrit un (conflit, saisie). */
export function registresFailure(reason: RosterFailure, d: RegistresDict, message?: string): string {
  if (reason === "denied") return d.err_denied;
  if (reason === "missing") return d.err_missing;
  if (reason === "conflict") return message ?? d.err_conflict;
  if (reason === "invalid") return message ?? d.err_invalid;
  return d.err_network;
}

/** Case de sélection d'une ligne, à 44 px au doigt. */
export function SelectBox({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center md:min-h-0 md:min-w-0 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40">
      <input
        type="checkbox"
        className="h-4 w-4 cursor-pointer accent-accent-fill disabled:cursor-not-allowed"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

/**
 * La barre d'une sélection en cours : combien, engager, vider. Elle reste en
 * bas de l'écran tant qu'il y a une sélection, pour qu'on puisse choisir en
 * faisant défiler une longue liste.
 */
export function SelectionBar({ count, onAssign, onClear, extra }: { count: number; onAssign?: () => void; onClear: () => void; extra?: ReactNode }) {
  const d = useModules().registres;
  if (count === 0) return null;
  return (
    <div
      role="region"
      aria-label={count === 1 ? d.selected_one : tpl(d.selected, { n: String(count) })}
      className="sticky bottom-3 z-20 mx-auto flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-2.5 shadow-lg"
    >
      <span className="px-1.5 text-sm font-semibold text-fg" aria-live="polite">
        {count === 1 ? d.selected_one : tpl(d.selected, { n: String(count) })}
      </span>
      <div className="ms-auto flex flex-wrap items-center gap-2">
        {extra}
        <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={onClear}>
          <Icon path={UI_ICONS.close} size={14} />
          {d.clear_selection}
        </button>
        {onAssign && (
          <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={onAssign}>
            <Icon path={UI_ICONS.target} size={14} />
            {d.assign_selection}
          </button>
        )}
      </div>
    </div>
  );
}
