"use client";

import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ICON_BTN, ICON_BTN_BASE } from "@/app/administration/_parts/AdminUI";

/**
 * Actions d'un compte : (dés)activation, réinitialisation du mot de passe,
 * édition, suppression. Une commande qui ouvre une boîte porte le titre de
 * cette boîte.
 */
export function RowActions({
  name, active, showPower, canManage, canReset, resetPending, canDelete, onToggleActive, onReset, onEdit, onDelete,
}: {
  /** Nom du compte : chaque commande dit sur QUI elle agit. */
  name: string;
  active: boolean;
  showPower: boolean;
  canManage: boolean;
  /** Régénérer un code provisoire — jamais pour soi-même ni pour un compte qu'on ne gère pas. */
  canReset: boolean;
  /** Le compte a demandé de l'aide : la clé s'allume. */
  resetPending: boolean;
  canDelete: boolean;
  onToggleActive: (next: boolean) => void;
  onReset: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const m = useModules();
  const nomme = (action: string) => `${action} — ${name}`;
  return (
    <>
      {showPower &&
        (active ? (
          <button type="button" title={m.users.deactivate} aria-label={nomme(m.users.deactivate)} onClick={() => onToggleActive(false)} className={ICON_BTN}>
            <Icon path={UI_ICONS.power} size={15} />
          </button>
        ) : (
          <button
            type="button"
            title={m.users.activate}
            aria-label={nomme(m.users.activate)}
            onClick={() => onToggleActive(true)}
            className={`${ICON_BTN_BASE} text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400`}
          >
            <Icon path={UI_ICONS.check} size={15} />
          </button>
        ))}
      {canReset && (
        <button
          type="button"
          title={m.users.reset_pw}
          aria-label={nomme(m.users.reset_pw)}
          onClick={onReset}
          className={resetPending ? `${ICON_BTN_BASE} text-amber-800 hover:bg-amber-500/10 dark:text-amber-400` : ICON_BTN}
        >
          <Icon path={UI_ICONS.key} size={15} />
        </button>
      )}
      <button type="button" title={m.users.edit_user} aria-label={nomme(m.users.edit_user)} disabled={!canManage} onClick={onEdit} className={ICON_BTN}>
        <Icon path={UI_ICONS.edit} size={15} />
      </button>
      <button
        type="button"
        title={m.users.delete_title}
        aria-label={nomme(m.users.delete_title)}
        disabled={!canDelete}
        onClick={onDelete}
        className={`${ICON_BTN_BASE} text-fg-3 hover:bg-danger-500/10 hover:text-red-700 dark:hover:text-danger-400`}
      >
        <Icon path={UI_ICONS.trash} size={15} />
      </button>
    </>
  );
}
