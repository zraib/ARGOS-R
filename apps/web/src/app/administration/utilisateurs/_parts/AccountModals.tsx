"use client";

// ============================================================================
// IRIS — les fenêtres d'un compte, hors sa saisie : remettre les identifiants,
// régénérer le code provisoire, supprimer
//
// Le code provisoire n'est montré qu'ici, une fois, à remettre par un canal
// sûr : à la création comme à la réinitialisation, c'est la même remise, donc
// la même fenêtre. Une suppression ou une réinitialisation refusée par le
// serveur se lit dans la fenêtre, et le compte reste tel qu'il était.
// ============================================================================

import type { ReactNode } from "react";
import { useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { ComposerModal, ComposerStep, ComposerSummary, RecordModal, RecordNote, RecordSection } from "@/components/console";
import { useSave } from "@/components/console/useSave";
import { RoleChips } from "./RoleChips";
import { SummaryRow } from "./SummaryRow";
import { fullName, type ApiUser } from "./shared";

/** Le compte visé : son nom, ses rôles, son identifiant et son état. */
function AccountSheet({ user, marks }: { user: ApiUser; marks?: ReactNode }) {
  const m = useModules();
  const f = useFormat();
  const active = user.status === "active";
  return (
    <ComposerSummary
      title={fullName(user)}
      marks={
        <>
          <Pill tone={active ? "green" : "gray"} label={active ? m.users.status_active : m.users.status_inactive} size="sm" />
          {marks}
        </>
      }
      facts={[
        { label: m.users.matricule, value: <span dir="ltr" className="break-all font-mono">{user.matricule}</span> },
        { label: m.users.col_roles, value: <RoleChips roles={user.roles} /> },
        { label: m.users.last_login, value: user.lastLogin ? f.dayTime(user.lastLogin) : m.users.never },
      ]}
    />
  );
}

/** Les identifiants à remettre : compte créé, ou code régénéré pour un compte qui avait oublié son mot de passe. */
export function HandOverModal({ user, code, reset, onCopy, onClose }: { user: ApiUser; code: string; reset: boolean; onCopy: (text: string) => void; onClose: () => void }) {
  const m = useModules();
  return (
    <RecordModal
      size="lg"
      title={reset ? m.users.reset_pw_done_title : m.users.created_title}
      eyebrow={m.fenetres.eb.code}
      onClose={onClose}
      summary={<AccountSheet user={user} />}
      actions={
        <button type="button" className="btn-primaire cible-tactile w-full justify-center text-sm" onClick={() => onCopy(code)}>
          <Icon path={UI_ICONS.copy} size={15} />
          {m.users.copy_code}
        </button>
      }
    >
      <RecordSection title={m.fenetres.step.hand_over}>
        <dl className="flex flex-col gap-3">
          <SummaryRow label={m.users.matricule} value={user.matricule} mono onCopy={() => onCopy(user.matricule)} copyLabel={m.admin.us_copy_username} />
          {/* Lisible d'un coup d'œil, sans aplat de couleur : c'est un secret, pas une annonce. */}
          <div>
            <dt className="surtitre mb-1">{m.users.col_code}</dt>
            <dd className="flex min-h-[44px] items-center gap-2 rounded-xl border border-line-strong bg-surface-2 px-3.5 py-2">
              <Icon path={UI_ICONS.key} size={15} className="shrink-0 text-fg-3" />
              <span dir="ltr" className="min-w-0 flex-1 select-all break-all font-mono text-base font-semibold tracking-wider text-fg">{code}</span>
            </dd>
          </div>
        </dl>
      </RecordSection>
      <RecordNote>{reset ? m.users.reset_pw_done_hint : m.users.created_hint}</RecordNote>
    </RecordModal>
  );
}

/** Régénérer le code : l'ancien mot de passe cesse de valoir, le compte repasse par la première connexion. */
export function ResetCodeModal({ user, onClose, onDone }: { user: ApiUser; onClose: () => void; onDone: (code: string | null) => void }) {
  const m = useModules();
  const f = useFormat();
  const { busy, error, save } = useSave();
  const regenerer = () => {
    let code: string | null = null;
    void save(
      async () => {
        const res = await api.resetUserCode(user.id);
        code = res.data?.tempPassword || null;
        return res;
      },
      () => onDone(code),
    );
  };
  return (
    <ComposerModal
      size="lg"
      title={m.users.reset_pw}
      eyebrow={m.fenetres.eb.code}
      onClose={onClose}
      onSubmit={regenerer}
      submitLabel={m.users.reset_pw_confirm}
      submitIcon={UI_ICONS.key}
      cancelLabel={m.users.cancel}
      busy={busy}
      error={error}
      preview={<AccountSheet user={user} marks={user.resetRequestedAt && <Pill tone="amber" label={m.users.reset_requested} size="sm" />} />}
      previewHint={m.fenetres.account_target}
    >
      <ComposerStep index={1} last title={m.fenetres.step.effect} done>
        <div className="flex flex-col gap-3">
          <p className="text-[13px] leading-relaxed text-fg-2">{m.users.reset_pw_body}</p>
          {user.resetRequestedAt && (
            <p className="flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-400">
              <Icon path={UI_ICONS.key} size={14} className="shrink-0" />
              {m.users.reset_requested} · {f.dayTime(user.resetRequestedAt)}
            </p>
          )}
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}

export function DeleteUserModal({ user, onClose, onDone }: { user: ApiUser; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const { busy, error, save } = useSave();
  return (
    <ComposerModal
      danger
      size="lg"
      title={m.users.delete_title}
      eyebrow={m.fenetres.eb.erase}
      onClose={onClose}
      onSubmit={() => void save(() => api.deleteUser(user.id), onDone)}
      submitLabel={m.users.delete}
      submitIcon={UI_ICONS.trash}
      cancelLabel={m.users.cancel}
      busy={busy}
      error={error}
      preview={<AccountSheet user={user} />}
    >
      <ComposerStep index={1} last title={m.fenetres.step.effect} done>
        <p className="text-[13px] leading-relaxed text-fg-2">{m.users.delete_body}</p>
      </ComposerStep>
    </ComposerModal>
  );
}
