"use client";

import Image from "next/image";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { useArgos, useDict, useModules, type Role } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { UI_ICONS } from "@/lib/icons";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";
import { api, loadSessionContext } from "@/lib/api";
import { SECTIONS, areaLabel, type SectionKey } from "@/lib/nav";

// ============================================================================
// Écrans d'accès : la scène commune et ses pièces de formulaire
//
// La connexion, le premier mot de passe et le choix du rôle se suivent ; ils
// partagent donc la même scène (`AuthStage`) et les mêmes pièces — champ de mot
// de passe, message d'erreur, bouton d'envoi — pour que l'utilisateur ne change
// pas de décor entre deux étapes d'un même geste.
// ============================================================================

/** Libellé et champ des écrans d'accès. 16 px sous `md` : en deçà, iOS zoome à la prise de focus. */
export const AUTH_LABEL = "mb-1.5 block text-[13px] font-medium text-fg-2";
export const AUTH_INPUT = "input-champ h-11 text-base md:text-sm";

/** Trame et halo de la scène : tirés des tokens, ils suivent le thème. */
const TRAME = {
  backgroundImage:
    "linear-gradient(rgb(var(--line) / 0.6) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--line) / 0.6) 1px, transparent 1px)",
  backgroundSize: "56px 56px",
  maskImage: "radial-gradient(110% 85% at 30% 42%, rgb(var(--fg)) 15%, transparent 78%)",
  WebkitMaskImage: "radial-gradient(110% 85% at 30% 42%, rgb(var(--fg)) 15%, transparent 78%)",
} as const;
const HALO = {
  background: "radial-gradient(48% 42% at 26% 36%, rgb(var(--accent-fill) / 0.11), transparent 72%)",
} as const;

/**
 * Scène des écrans d'accès : l'identité de la plateforme d'un côté, le geste
 * demandé de l'autre. Sur téléphone, l'identité se réduit à une ligne et le
 * geste prend la place.
 *
 * La langue et le thème se règlent AVANT la session : un opérateur arabophone
 * doit pouvoir lire l'écran de connexion lui-même.
 */
export function AuthStage({ children }: { children: ReactNode }) {
  const t = useDict();
  const m = useModules();
  const dark = useArgos((s) => s.dark);
  const toggleTheme = useArgos((s) => s.toggleTheme);
  const themeLabel = dark ? m.shell.top_theme_light : m.shell.top_theme_dark;

  return (
    // `min-h-dvh` et non `h-screen` : sur mobile la barre d'adresse se rétracte
    // et `100vh` déborde alors de l'écran. La page défile si le contenu dépasse
    // (quinze rôles sur un téléphone).
    <div className="relative flex min-h-dvh w-full flex-col bg-app font-sans text-fg lg:flex-row">
      <div className="absolute end-3 top-3 z-10 flex items-center gap-1.5 sm:end-5 sm:top-5">
        <LanguageSwitch variant="login" />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={themeLabel}
          title={themeLabel}
          className="cible-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <Icon path={dark ? UI_ICONS.sun : UI_ICONS.moon} size={18} />
        </button>
      </div>

      <header className="relative isolate flex shrink-0 flex-col overflow-hidden px-5 pb-6 pt-[4.5rem] sm:px-10 lg:sticky lg:top-0 lg:h-dvh lg:flex-1 lg:justify-between lg:p-12 xl:p-16">
        <div aria-hidden className="absolute inset-0 -z-10" style={TRAME} />
        <div aria-hidden className="absolute inset-0 -z-10" style={HALO} />

        {/* Garde la colonne centrée en hauteur : le pied occupe le bas. */}
        <span aria-hidden className="hidden lg:block" />

        <div className="w-full lg:max-w-xl">
          <div className="flex items-center gap-4 lg:block">
            <Image
              src="/iris-logo.png"
              alt=""
              width={144}
              height={144}
              priority
              className="h-14 w-14 shrink-0 object-contain lg:h-[132px] lg:w-[132px]"
            />
            <div className="min-w-0 lg:mt-9">
              <p className="text-2xl font-semibold leading-none tracking-[0.3em] text-fg lg:text-[44px]">{t.app}</p>
              <p className="mt-2 text-[13px] leading-snug text-fg-2 lg:mt-5 lg:max-w-md lg:text-base lg:leading-relaxed">{t.appSub}</p>
            </div>
          </div>

          {/* Ce que couvre la plateforme : ses quatre sections, à leur couleur. */}
          <ul aria-label={m.admin.stage_sections} className="mt-10 hidden grid-cols-2 gap-x-8 gap-y-6 border-t border-line pt-9 lg:grid">
            {SECTIONS.map((s) => (
              <li key={s.key} data-section={s.key} className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sec/10 text-sec">
                  <Icon path={s.icon} size={17} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-fg">{areaLabel(s.key, t)}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-fg-2">{m.shell.sections[s.key as SectionKey].tagline}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="surtitre hidden lg:block">{t.lg_footer}</p>
      </header>

      <main className="relative flex flex-1 flex-col rounded-t-2xl border-t border-line bg-surface px-5 pb-5 pt-7 sm:px-10 lg:w-[480px] lg:flex-none lg:rounded-none lg:border-s lg:border-t-0 lg:px-12 lg:pb-8 lg:pt-24 xl:w-[540px] xl:px-16">
        <div className="mx-auto w-full max-w-[400px] animate-fade-in-up motion-reduce:animate-none lg:my-auto">{children}</div>
        <footer className="mx-auto mt-10 flex w-full max-w-[400px] flex-col gap-1.5 text-xs leading-snug text-fg-3">
          <p className="flex items-start gap-2">
            <Icon path={UI_ICONS.shield} size={14} className="mt-px shrink-0" />
            <span>{t.lg_restricted}</span>
          </p>
          <p className="lg:hidden">{t.lg_footer}</p>
        </footer>
      </main>
    </div>
  );
}

/**
 * Champ de mot de passe : libellé lié, bouton afficher/masquer, et rappel si
 * le verrouillage des majuscules est actif — la première cause d'un mot de
 * passe « incorrect » qui ne l'est pas.
 */
export function PasswordField({
  id,
  label,
  inputRef,
  invalid,
  describedBy,
  className = "",
  ...input
}: {
  id: string;
  label: string;
  inputRef?: Ref<HTMLInputElement>;
  invalid?: boolean;
  /** Identifiant du message (erreur, règle) qui décrit ce champ. */
  describedBy?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type" | "onKeyUp" | "onBlur">) {
  const a = useModules().admin;
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const capsId = `${id}-maj`;
  const toggleLabel = visible ? a.pw_hide : a.pw_show;
  const described = [describedBy, caps ? capsId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label htmlFor={id} className={AUTH_LABEL}>
        {label}
      </label>
      <div className="relative">
        <input
          {...input}
          id={id}
          ref={inputRef}
          type={visible ? "text" : "password"}
          className={`${AUTH_INPUT} pe-12 ${className}`}
          aria-invalid={invalid || undefined}
          aria-describedby={described}
          onKeyUp={(e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState("CapsLock"))}
          onBlur={() => setCaps(false)}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={toggleLabel}
          aria-pressed={visible}
          title={toggleLabel}
          className="absolute inset-y-0 end-0 flex w-11 items-center justify-center rounded-e-lg text-fg-3 transition-colors hover:text-fg"
        >
          <Icon path={visible ? UI_ICONS.eyeOff : UI_ICONS.eye} size={17} />
        </button>
      </div>
      {caps && (
        <p id={capsId} className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
          <Icon path={UI_ICONS.alert} size={13} className="shrink-0" />
          {a.caps_on}
        </p>
      )}
    </div>
  );
}

/** Message d'erreur d'un formulaire d'accès : annoncé dès qu'il paraît. */
export function AuthAlert({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium leading-snug text-red-700 dark:text-danger-400"
    >
      <Icon path={UI_ICONS.alert} size={15} className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** Bouton d'envoi : pendant l'appel il le DIT (libellé + indicateur), il ne se contente pas de se griser. */
export function AuthSubmit({
  busy,
  busyLabel,
  disabled,
  children,
}: {
  busy: boolean;
  busyLabel: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="submit" className="btn-primaire h-11 w-full text-sm" disabled={busy || disabled} aria-busy={busy || undefined}>
      {busy && <Icon path={UI_ICONS.loading} size={16} strokeWidth={2.4} className="animate-spin motion-reduce:animate-none" />}
      {busy ? busyLabel : children}
    </button>
  );
}

/**
 * Le compte en cours d'ouverture, rappelé aux étapes qui suivent la connexion,
 * avec la sortie : sans elle, qui s'est trompé de compte restait enfermé sur
 * l'étape.
 */
export function AuthAccount() {
  const t = useDict();
  const sessionUser = useArgos((s) => s.sessionUser);
  const logout = useArgos((s) => s.logout);
  if (!sessionUser) return null;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 py-2 pe-2 ps-3">
      <Avatar nom={sessionUser.nom} photo={sessionUser.photo} size={34} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold text-fg">{sessionUser.nom}</div>
        <div className="truncate font-mono text-xs text-fg-3">{sessionUser.matricule}</div>
      </div>
      <button type="button" onClick={logout} className="btn-discret shrink-0 px-2.5 text-xs max-lg:min-h-[44px]">
        {t.logout}
      </button>
    </div>
  );
}

/**
 * Porte d'authentification plein écran. La connexion passe EXCLUSIVEMENT par
 * l'API ARGOS (`POST /auth/login`, registre serveur) : matricule + code
 * temporaire ou mot de passe → jeton + état du cycle de vie. En production :
 * Keycloak OIDC + MFA (MASTER_PLAN §4.3).
 */
export function LoginScreen() {
  const t = useDict();
  const a = useModules().admin;
  const beginSession = useArgos((s) => s.beginSession);
  const setFlags = useArgos((s) => s.setFlags);
  const setRoleFeatures = useArgos((s) => s.setRoleFeatures);
  const showToast = useArgos((s) => s.showToast);
  const [user, setUser] = useState("m.zraib");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // « Mot de passe oublié » : fermé, ouvert (explication + envoi), ou envoyé.
  const [forgot, setForgot] = useState<"closed" | "open" | "sent">("closed");
  const [busyForgot, setBusyForgot] = useState(false);
  const uid = useId();
  const userId = `${uid}-matricule`;
  const passId = `${uid}-secret`;
  const errorId = `${uid}-erreur`;

  // Les gestionnaires de mots de passe remplissent le DOM SANS déclencher
  // onChange : l'état React restait vide et le bouton restait verrouillé alors
  // que les champs semblaient remplis. Le bouton n'est donc plus conditionné au
  // contenu ; la validation lit les valeurs réelles du DOM à la soumission.
  const userRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);

  // Au pointeur, le curseur attend dans le premier champ à remplir. Au doigt on
  // s'en abstient : le clavier surgirait sur la moitié de l'écran avant même
  // qu'on ait lu où l'on est.
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    (userRef.current?.value ? passRef.current : userRef.current)?.focus();
  }, []);

  const submit = async () => {
    if (busy) return;
    const u = (userRef.current?.value ?? user).trim();
    const p = passRef.current?.value ?? pass;
    if (!u || !p) {
      setError(t.lg_fill);
      (u ? passRef.current : userRef.current)?.focus();
      return;
    }
    // Resynchronise l'état avec ce que l'opérateur voit réellement.
    setUser(u);
    setPass(p);
    setError(null);
    setBusy(true);
    try {
      const res = await api.login({ matricule: u, password: p });
      if (res.error || !res.data) {
        // 429 : la borne des échecs de l'API (dix par compte et par quart d'heure) — dire d'attendre, pas « incorrect ».
        setError(res.response?.status === 429 ? t.lg_too_many : t.lg_badpass);
        return;
      }
      const d = res.data;
      // Pose le jeton avant de charger le contexte (flags + fonctionnalités).
      beginSession({
        token: d.access_token,
        role: d.role,
        sessionUser: { matricule: d.matricule, nom: d.nom, roles: d.roles, photo: d.photo, assignments: d.assignments },
        mustChangePassword: d.mustChangePassword,
        mustChooseRole: d.mustChooseRole,
      });
      const ctx = await loadSessionContext();
      if (ctx.flags) setFlags(ctx.flags);
      if (ctx.roleFeatures) setRoleFeatures(ctx.roleFeatures as Record<Role, Record<string, boolean>>);
      showToast(t.lg_toast);
    } catch (e) {
      // Trace développeur : sans elle, toute exception (réseau, code, URL) se
      // déguise en « API injoignable » et devient indiagnosticable.
      console.error("[connexion]", e);
      setError(t.lg_api_down);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submit();
  };

  /**
   * Demande un code provisoire à l'administration, pour le nom d'utilisateur
   * saisi. La réponse de l'API est la même que le compte existe ou non : ce
   * que l'écran affiche ensuite ne révèle rien non plus.
   */
  const askReset = async () => {
    if (busyForgot) return;
    const u = (userRef.current?.value ?? user).trim();
    if (!u) {
      setError(t.lg_fill);
      userRef.current?.focus();
      return;
    }
    setError(null);
    setBusyForgot(true);
    try {
      const res = await api.requestPasswordReset(u);
      if (res.error) {
        setError(t.lg_api_down);
        return;
      }
      setForgot("sent");
    } catch (e) {
      console.error("[mot de passe oublié]", e);
      setError(t.lg_api_down);
    } finally {
      setBusyForgot(false);
    }
  };

  const lien = "min-h-[44px] rounded-md px-1 text-[13px] font-medium text-fg-2 underline-offset-4 transition-colors hover:text-accent hover:underline lg:min-h-[28px]";

  return (
    <AuthStage>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-fg sm:text-[22px]">{t.lg_welcome}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-2">{a.login_sub}</p>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <label htmlFor={userId} className={AUTH_LABEL}>
              {t.lg_user}
            </label>
            <input
              id={userId}
              ref={userRef}
              name="username"
              className={`${AUTH_INPUT} font-mono`}
              value={user}
              onChange={(e) => {
                setUser(e.target.value);
                setError(null);
              }}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
          <PasswordField
            id={passId}
            label={t.lg_pass}
            inputRef={passRef}
            name="password"
            value={pass}
            onChange={(e) => {
              setPass(e.target.value);
              setError(null);
            }}
            autoComplete="current-password"
            invalid={!!error}
            describedBy={error ? errorId : undefined}
          />
        </div>

        {error && <AuthAlert id={errorId}>{error}</AuthAlert>}

        <AuthSubmit busy={busy} busyLabel={a.login_busy}>
          {t.lg_btn}
        </AuthSubmit>

        {/* Mot de passe oublié : pas d'e-mail ni de lien secret sur un réseau
            isolé — la demande part à l'administration, qui remet un code
            provisoire par la voie hiérarchique. Le nom d'utilisateur est
            celui du champ ci-dessus. */}
        {forgot === "closed" ? (
          <button
            type="button"
            className={`${lien} -mt-2 self-center`}
            onClick={() => {
              setForgot("open");
              setError(null);
            }}
          >
            {t.lg_forgot}
          </button>
        ) : (
          <div
            className="flex animate-fade-in flex-col gap-3 rounded-xl border border-line bg-surface-2 p-4 motion-reduce:animate-none"
            role={forgot === "sent" ? "status" : undefined}
          >
            <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-fg-2">
              <Icon
                path={forgot === "sent" ? UI_ICONS.check : UI_ICONS.key}
                size={15}
                strokeWidth={forgot === "sent" ? 2.6 : 1.8}
                className={`mt-0.5 shrink-0 ${forgot === "sent" ? "text-emerald-700 dark:text-emerald-400" : "text-accent"}`}
              />
              <span>{forgot === "sent" ? t.lg_forgot_sent : t.lg_forgot_hint}</span>
            </p>
            {forgot === "open" && (
              <button type="button" className="btn-secondaire h-11 w-full text-sm" onClick={() => void askReset()} disabled={busyForgot} aria-busy={busyForgot || undefined}>
                {busyForgot && <Icon path={UI_ICONS.loading} size={15} strokeWidth={2.4} className="animate-spin motion-reduce:animate-none" />}
                {t.lg_forgot_send}
              </button>
            )}
            <button type="button" className={`${lien} self-center`} onClick={() => setForgot("closed")}>
              {t.lg_forgot_back}
            </button>
          </div>
        )}
      </form>
    </AuthStage>
  );
}
