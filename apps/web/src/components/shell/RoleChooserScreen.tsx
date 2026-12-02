"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ROLE_ICONS, type Role } from "@/lib/roles";
import { api, loadSessionContext } from "@/lib/api";
import { AuthAccount, AuthAlert, AuthStage, AuthSubmit } from "@/components/shell/LoginScreen";

/**
 * Sélecteur de rôle affiché après le login d'un compte multi-rôles : une carte
 * par rôle ; l'utilisateur en choisit un seul → l'API émet un nouveau jeton
 * portant ce rôle (`POST /auth/select-role`).
 */
export function RoleChooserScreen() {
  const m = useModules();
  const a = m.admin;
  const sessionUser = useArgos((s) => s.sessionUser);
  const chooseRole = useArgos((s) => s.chooseRole);
  const setFlags = useArgos((s) => s.setFlags);
  const setRoleFeatures = useArgos((s) => s.setRoleFeatures);

  const roles = sessionUser?.roles ?? [];
  const [picked, setPicked] = useState<Role | null>(roles[0] ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const uid = useId();
  const titleId = `${uid}-titre`;

  const confirm = async (role: Role) => {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const res = await api.selectRole(role);
      const token = res.data?.access_token;
      if (!token) {
        setError(true);
        return;
      }
      chooseRole(token, role);
      // Recharge le contexte avec le rôle actif (flags + fonctionnalités).
      const ctx = await loadSessionContext();
      if (ctx.flags) setFlags(ctx.flags);
      if (ctx.roleFeatures) setRoleFeatures(ctx.roleFeatures as Record<Role, Record<string, boolean>>);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (picked) void confirm(picked);
  };

  // Groupe de boutons radio : les flèches déplacent le choix ET le focus, un
  // seul arrêt de tabulation pour tout le groupe.
  const onArrows = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0 || roles.length === 0) return;
    e.preventDefault();
    const next = (roles.indexOf(picked ?? roles[0]) + step + roles.length) % roles.length;
    setPicked(roles[next]);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };

  return (
    <AuthStage>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <div>
          <p className="surtitre flex items-center gap-2 text-accent">
            <Icon path={UI_ICONS.users} size={13} />
            {a.step_role}
          </p>
          <h1 id={titleId} className="mt-2 text-xl font-semibold tracking-tight text-fg sm:text-[22px]">
            {m.users.rc_title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-2">{m.users.rc_hint}</p>
        </div>

        <AuthAccount />

        {/* Une carte par rôle, toute cliquable. Le double-clic reste l'accès
            direct au pointeur. */}
        <div role="radiogroup" aria-labelledby={titleId} onKeyDown={onArrows} className="flex flex-col gap-2">
          {roles.map((r, i) => {
            const on = picked === r;
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on || (picked === null && i === 0) ? 0 : -1}
                onClick={() => setPicked(r)}
                onDoubleClick={() => void confirm(r)}
                disabled={busy}
                className={`flex min-h-[60px] w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-start transition-colors duration-150 disabled:cursor-wait ${
                  on ? "border-accent bg-accent-fill/10" : "border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3"
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    on ? "bg-accent-fill text-accent-on" : "bg-surface-3 text-fg-2"
                  }`}
                >
                  <Icon path={ROLE_ICONS[r]} size={19} />
                </span>
                <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-fg">{m.roles[r]}</span>
                <span
                  aria-hidden
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    on ? "border-accent-fill bg-accent-fill text-accent-on" : "border-line-strong"
                  }`}
                >
                  {on && <Icon path={UI_ICONS.check} size={12} strokeWidth={3.2} />}
                </span>
              </button>
            );
          })}
        </div>

        {error && <AuthAlert>{a.rc_error}</AuthAlert>}

        <AuthSubmit busy={busy} busyLabel={a.rc_busy} disabled={!picked}>
          {m.users.rc_enter}
        </AuthSubmit>
      </form>
    </AuthStage>
  );
}
