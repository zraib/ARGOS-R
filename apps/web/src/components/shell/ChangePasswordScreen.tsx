"use client";

import { useId, useState, type FormEvent } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { api, passwordRefusal } from "@/lib/api";
import { AuthAccount, AuthAlert, AuthStage, AuthSubmit, PasswordField } from "@/components/shell/LoginScreen";

/**
 * Écran de premier login : l'utilisateur remplace son code temporaire par un
 * mot de passe personnel via l'API (`POST /auth/change-password`), ce qui active
 * son compte côté serveur.
 */
export function ChangePasswordScreen() {
  const m = useModules();
  const a = m.admin;
  const completePasswordChange = useArgos((s) => s.completePasswordChange);
  const showToast = useArgos((s) => s.showToast);

  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const uid = useId();
  const errorId = `${uid}-erreur`;
  const rulesId = `${uid}-regles`;

  const submit = async () => {
    if (busy) return;
    if (pass.length < 8) {
      setError(m.users.cp_weak);
      return;
    }
    if (pass !== confirm) {
      setError(m.users.cp_mismatch);
      return;
    }
    setBusy(true);
    try {
      const res = await api.changePassword(pass);
      if (!res.response.ok) {
        // Le nouveau mot de passe ne peut pas être le code provisoire lui-même.
        setError(passwordRefusal(res.error) === "password_unchanged" ? m.users.cp_same : m.users.cp_failed);
        return;
      }
      completePasswordChange();
      showToast(m.users.cp_done);
    } catch {
      // Liaison coupée : rien n'a été enregistré.
      setError(m.users.cp_failed);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submit();
  };

  // Les deux règles se cochent pendant la saisie : on sait ce qui manque avant
  // d'envoyer, pas après un refus.
  const rules = [
    { ok: pass.length >= 8, label: a.pw_rule_len },
    { ok: pass.length > 0 && pass === confirm, label: a.pw_rule_match },
  ];
  const described = [rulesId, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <AuthStage>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <div>
          <p className="surtitre flex items-center gap-2 text-accent">
            <Icon path={UI_ICONS.key} size={13} />
            {a.step_first_login}
          </p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-fg sm:text-[22px]">{m.users.cp_title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-2">{m.users.cp_hint}</p>
        </div>

        <AuthAccount />

        <div className="flex flex-col gap-4">
          <PasswordField
            id={`${uid}-nouveau`}
            label={m.users.cp_new}
            value={pass}
            onChange={(e) => {
              setPass(e.target.value);
              setError(null);
            }}
            autoComplete="new-password"
            autoFocus
            invalid={!!error}
            describedBy={described}
          />
          <PasswordField
            id={`${uid}-confirmation`}
            label={m.users.cp_confirm}
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              setError(null);
            }}
            autoComplete="new-password"
            invalid={!!error}
            describedBy={described}
          />
          <ul id={rulesId} aria-label={a.pw_rules} className="flex flex-col gap-1.5">
            {rules.map((r) => (
              <li key={r.label} className={`flex items-center gap-2 text-[13px] ${r.ok ? "text-emerald-700 dark:text-emerald-400" : "text-fg-3"}`}>
                {/* L'état tient à la forme (coche ou cercle vide) et au texte lu, pas à la teinte seule. */}
                <span
                  aria-hidden
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${r.ok ? "border-current" : "border-line-strong"}`}
                >
                  {r.ok && <Icon path={UI_ICONS.check} size={10} strokeWidth={3.2} />}
                </span>
                <span>{r.label}</span>
                <span className="sr-only">— {r.ok ? a.rule_ok : a.rule_ko}</span>
              </li>
            ))}
          </ul>
        </div>

        {error && <AuthAlert id={errorId}>{error}</AuthAlert>}

        <AuthSubmit busy={busy} busyLabel={a.saving}>
          {m.users.cp_submit}
        </AuthSubmit>
      </form>
    </AuthStage>
  );
}
