"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { nomAvecGrade } from "@/lib/data/users";
import { api, passwordRefusal } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { Avatar } from "@/components/ui/Avatar";
import { UI_ICONS } from "@/lib/icons";
import { ROLE_ICONS } from "@/lib/roles";
import { attributionsOf } from "@/lib/organisation";
import { playMessageTone, playNotificationTone } from "@/lib/sound";
import type { SoundPrefs } from "@/lib/store/shared";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";
import { AuthAlert, PasswordField } from "@/components/shell/LoginScreen";
import { DATA_LINE, DATA_STACK, FIELD, LABEL, SettingRow, Toggle } from "@/app/administration/_parts/AdminUI";
import { reglerPleinEcranAuto } from "@/lib/kiosque";
import { useKiosque } from "@/lib/useKiosque";
import { issueDe, messageEchec } from "@/app/administration/_parts/appels";

/** Redimensionne un fichier image en data URL carrée (max 256 px) via canvas. */
function fileToDataUrl(file: File, max = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("img"));
      img.onload = () => {
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        const canvas = document.createElement("canvas");
        canvas.width = max;
        canvas.height = max;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("ctx"));
        ctx.drawImage(img, sx, sy, side, side, 0, 0, max, max);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Une signature sonore : son interrupteur, son état ÉCRIT, un bouton pour
 * l'entendre avant de décider.
 */
function SoundRow({
  id, label, hint, on, onToggle, onTest,
}: {
  id: keyof SoundPrefs;
  label: string;
  hint: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  onTest: () => void;
}) {
  const t = useDict();
  return (
    <SettingRow label={label} description={hint}>
      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <button type="button" className="btn-discret min-h-[32px] px-2.5 py-1 text-xs max-lg:min-h-[44px]" onClick={onTest} aria-label={`${t.pr_sound_test} — ${label}`}>
          <Icon path={UI_ICONS.play} size={12} />
          {t.pr_sound_test}
        </button>
        <Toggle id={`son-${id}`} checked={on} onChange={onToggle} label={label} onLabel={t.pr_sound_on} offLabel={t.pr_sound_off} />
      </div>
    </SettingRow>
  );
}

/**
 * Profil : l'identité (nom affiché, photo), les rôles du compte, les
 * préférences du poste (langue, thème, sons) et le mot de passe. Identité et
 * mot de passe passent par l'API (audités) ; les préférences sont un réglage
 * du POSTE (localStorage).
 */
export default function ProfilPage() {
  const t = useDict();
  const m = useModules();
  const a = m.admin;
  const sessionUser = useArgos((s) => s.sessionUser);
  const role = useArgos((s) => s.role);
  const setProfile = useArgos((s) => s.setProfile);
  const showToast = useArgos((s) => s.showToast);
  const sounds = useArgos((s) => s.sounds);
  const setSound = useArgos((s) => s.setSound);
  const dark = useArgos((s) => s.dark);
  const kiosque = useKiosque();
  const toggleTheme = useArgos((s) => s.toggleTheme);

  const [nom, setNom] = useState(sessionUser?.nom ?? "");
  const [photo, setPhoto] = useState<string | undefined>(sessionUser?.photo);
  const [savingProfile, setSavingProfile] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [actuel, setActuel] = useState("");
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  /** Erreur du formulaire de mot de passe, et le champ qu'elle désigne (aucun pour un échec d'envoi). */
  const [pwError, setPwError] = useState<{ champ: "actuel" | "nouveau" | null; texte: string } | null>(null);
  const [busyPw, setBusyPw] = useState(false);
  const actuelRef = useRef<HTMLInputElement>(null);
  const uid = useId();

  // Rafraîchit l'identité depuis l'API au montage (photo non portée par le jeton).
  useEffect(() => {
    api.getProfile().then((r) => {
      const d = r.data;
      if (d) {
        if (d.nom) setNom(d.nom);
        setPhoto(d.photo);
        setProfile({ nom: d.nom, photo: d.photo ?? null });
      }
    }).catch(() => {});
  }, [setProfile]);

  const nom0 = sessionUser?.nom ?? "";
  const photo0 = sessionUser?.photo;
  const dirty = nom.trim() !== nom0 || photo !== photo0;

  const pickPhoto = async (file: File) => {
    try {
      const url = await fileToDataUrl(file);
      setPhoto(url);
    } catch {
      showToast(a.pf_photo_err);
    }
  };

  const saveProfile = async () => {
    if (!dirty || savingProfile) return;
    setSavingProfile(true);
    try {
      const patch: { nom?: string; photo?: string | null } = {};
      if (nom.trim() !== nom0) patch.nom = nom.trim();
      if (photo !== photo0) patch.photo = photo ?? null;
      const issue = await issueDe(() => api.updateProfile(patch));
      if (!issue.ok) { showToast(messageEchec(a, issue.code)); return; }
      const d = issue.data;
      setProfile({ nom: d?.nom, photo: d?.photo ?? null });
      showToast(t.pr_profile_saved);
    } finally {
      setSavingProfile(false);
    }
  };

  /**
   * Changement de mot de passe. Le serveur exige le mot de passe actuel ; un
   * refus dit sur quel champ il porte (actuel faux, nouveau identique à
   * l'actuel) ou pourquoi il faut attendre (trop d'essais).
   */
  const changePassword = async () => {
    if (!actuel) {
      setPwError({ champ: "actuel", texte: a.pf_pw_current_need });
      actuelRef.current?.focus();
      return;
    }
    if (pass.length < 8) { setPwError({ champ: "nouveau", texte: m.users.cp_weak }); return; }
    if (pass !== confirm) { setPwError({ champ: "nouveau", texte: m.users.cp_mismatch }); return; }
    setBusyPw(true);
    try {
      let res: Awaited<ReturnType<typeof api.changePassword>>;
      try {
        res = await api.changePassword(pass, actuel);
      } catch {
        setPwError({ champ: null, texte: messageEchec(a, 0) });
        return;
      }
      if (!res.response.ok) {
        const motif = passwordRefusal(res.error);
        if (motif === "current_password_invalid") {
          setPwError({ champ: "actuel", texte: a.pf_pw_current_wrong });
          actuelRef.current?.focus();
        } else if (motif === "password_unchanged") {
          setPwError({ champ: "nouveau", texte: a.pf_pw_same });
        } else if (res.response.status === 429) {
          setPwError({ champ: null, texte: a.pf_pw_too_many });
        } else {
          setPwError({ champ: null, texte: messageEchec(a, res.response.status) });
        }
        return;
      }
      setActuel(""); setPass(""); setConfirm("");
      showToast(t.pr_saved);
    } finally {
      setBusyPw(false);
    }
  };

  const onSaveProfile = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void saveProfile();
  };
  const onChangePassword = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void changePassword();
  };

  const roles = sessionUser?.roles ?? [role];
  const pwErrorId = `${uid}-mdp-erreur`;
  const pwHintId = `${uid}-mdp-aide`;
  const actuelFautif = pwError?.champ === "actuel";
  const nouveauFautif = pwError?.champ === "nouveau";
  // La règle de longueur décrit les deux saisies du nouveau mot de passe tant
  // qu'aucune erreur n'a pris sa place à l'écran.
  const nouveauDecrit = nouveauFautif ? pwErrorId : pwError ? undefined : pwHintId;
  const spinner = <Icon path={UI_ICONS.loading} size={15} className="animate-spin motion-reduce:animate-none" />;

  return (
    // Marge basse : le dernier bouton doit pouvoir défiler au-dessus des
    // boutons flottants.
    <section className="mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        {/* Identité éditable : photo + nom affiché */}
        <Panel title={m.users.identity}>
          <form onSubmit={onSaveProfile} className="flex flex-col gap-4">
            <div className="flex items-center gap-3 sm:gap-4">
              {/* L'avatar entier déclenche le sélecteur de fichier : la pastille
                  d'appareil photo seule ferait une cible de 28 px, intenable au
                  doigt. Un <span> à l'intérieur, jamais un bouton imbriqué. */}
              <button type="button" onClick={() => fileRef.current?.click()} title={t.pr_photo} className="group relative shrink-0 rounded-full">
                <span className="sr-only">{t.pr_photo}</span>
                <span aria-hidden><Avatar nom={nom || nom0} photo={photo} size={72} /></span>
                <span className="absolute -bottom-1 -end-1 flex h-7 w-7 items-center justify-center rounded-full border border-line-strong bg-surface text-fg-2 shadow-card transition-colors group-hover:text-fg">
                  <Icon path={UI_ICONS.camera} size={13} />
                </span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void pickPhoto(f); e.target.value = ""; }}
              />
              <div className={`${DATA_STACK} flex-1`}>
                <span dir="auto" className="line-clamp-3 text-sm font-semibold leading-snug text-fg">
                  {nom0 ? nomAvecGrade({ nom: nom0, grade: sessionUser?.grade }) : "—"}
                </span>
                <span dir="ltr" className={`${DATA_LINE} font-mono text-xs text-fg-3`}>
                  {sessionUser?.matricule}
                </span>
                {photo && (
                  <button type="button" className="mt-1 rounded text-xs font-medium text-fg-2 underline-offset-2 hover:text-red-700 hover:underline dark:hover:text-danger-400 max-lg:min-h-[44px]" onClick={() => setPhoto(undefined)}>
                    {t.pr_photo_remove}
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className={LABEL} htmlFor={`${uid}-nom`}>
                {t.pr_name}
              </label>
              <input id={`${uid}-nom`} className={FIELD} value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="name" />
            </div>
            <button type="submit" className="btn-primaire self-end text-sm max-lg:min-h-[44px] max-sm:w-full" disabled={!dirty || savingProfile} aria-busy={savingProfile}>
              {savingProfile && spinner}
              {savingProfile ? a.saving : t.pr_submit}
            </button>
          </form>
        </Panel>

        {/* Rôles du compte */}
        <Panel title={t.pr_roles} flush>
          <ul className="divide-y divide-line/60">
            {roles.map((r) => (
              <li key={r} className="flex items-center gap-3 px-4 py-2.5">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${r === role ? "bg-accent-fill text-accent-on" : "bg-surface-3 text-fg-2"}`}>
                  <Icon path={ROLE_ICONS[r]} size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-fg">{m.roles[r]}</span>
                  {attributionsOf(m, r) && <span className="block text-xs leading-snug text-fg-2">{attributionsOf(m, r)}</span>}
                </span>
                {r === role && (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent">
                    <Icon path={UI_ICONS.check} size={12} strokeWidth={3} />
                    {t.pr_active_role}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {/* Préférences d'affichage : propres à ce poste */}
        <Panel title={a.pf_prefs} subtitle={a.pf_prefs_scope} flush>
          <div className="divide-y divide-line/60">
            <SettingRow label={a.lang_label}>
              <div className="w-full sm:w-80">
                <LanguageSwitch variant="sidebar" />
              </div>
            </SettingRow>
            <SettingRow label={a.pf_theme}>
              <Segmented
                label={a.pf_theme}
                value={dark ? "dark" : "light"}
                onChange={(v) => {
                  if ((v === "dark") !== dark) toggleTheme();
                }}
                options={[
                  {
                    value: "light",
                    label: (
                      <>
                        <Icon path={UI_ICONS.sun} size={14} />
                        {a.pf_theme_light}
                      </>
                    ),
                  },
                  {
                    value: "dark",
                    label: (
                      <>
                        <Icon path={UI_ICONS.moon} size={14} />
                        {a.pf_theme_dark}
                      </>
                    ),
                  },
                ]}
              />
            </SettingRow>
            {kiosque.possible && (
              <SettingRow label={a.pf_kiosk} description={a.pf_kiosk_hint}>
                <div className="flex justify-end">
                  <Toggle id="plein-ecran" checked={kiosque.auto} onChange={reglerPleinEcranAuto} label={a.pf_kiosk} onLabel={a.pf_kiosk_on} offLabel={a.pf_kiosk_off} />
                </div>
              </SettingRow>
            )}
          </div>
        </Panel>

        {/* Notifications sonores : deux signatures, deux interrupteurs, réglage du poste */}
        <Panel title={t.pr_sounds} flush>
          <p className="px-4 pt-3.5 text-[13px] leading-snug text-fg-2">{t.pr_sounds_hint}</p>
          <div className="divide-y divide-line/60">
            <SoundRow
              id="messages"
              label={t.pr_sound_messages}
              hint={t.pr_sound_messages_hint}
              on={sounds.messages}
              onToggle={(v) => setSound("messages", v)}
              onTest={() => playMessageTone(Date.now(), true)}
            />
            <SoundRow
              id="alerts"
              label={t.pr_sound_alerts}
              hint={t.pr_sound_alerts_hint}
              on={sounds.alerts}
              onToggle={(v) => setSound("alerts", v)}
              onTest={playNotificationTone}
            />
          </div>
        </Panel>

        {/* Changement de mot de passe : action de second rang, l'écran n'a
            qu'un bouton principal (l'enregistrement du profil). */}
        <Panel title={m.users.cp_title}>
          <form onSubmit={onChangePassword} noValidate className="flex flex-col gap-4">
            {/* Le mot de passe actuel d'abord, seul sur sa ligne et de la
                largeur d'une colonne ; les deux saisies du nouveau côte à côte
                dès `sm`. Un champ ne se dit fautif que si l'erreur le désigne. */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
                <PasswordField
                  id={`${uid}-mdp-actuel`}
                  label={a.pf_pw_current}
                  inputRef={actuelRef}
                  value={actuel}
                  onChange={(e) => { setActuel(e.target.value); setPwError(null); }}
                  autoComplete="current-password"
                  required
                  invalid={actuelFautif}
                  describedBy={actuelFautif ? pwErrorId : undefined}
                />
              </div>
              <PasswordField
                id={`${uid}-mdp`}
                label={m.users.cp_new}
                value={pass}
                onChange={(e) => { setPass(e.target.value); setPwError(null); }}
                autoComplete="new-password"
                invalid={nouveauFautif}
                describedBy={nouveauDecrit}
              />
              <PasswordField
                id={`${uid}-mdp-confirmation`}
                label={m.users.cp_confirm}
                value={confirm}
                onChange={(e) => { setConfirm(e.target.value); setPwError(null); }}
                autoComplete="new-password"
                invalid={nouveauFautif}
                describedBy={nouveauDecrit}
              />
            </div>
            {pwError ? (
              <AuthAlert id={pwErrorId}>{pwError.texte}</AuthAlert>
            ) : (
              <p id={pwHintId} className="text-xs leading-snug text-fg-3">
                {a.pw_rule_len}
              </p>
            )}
            <button type="submit" className="btn-secondaire self-end text-sm max-lg:min-h-[44px] max-sm:w-full" disabled={busyPw || !pass || !confirm} aria-busy={busyPw}>
              {busyPw && spinner}
              {busyPw ? a.saving : t.pr_pw_submit}
            </button>
          </form>
        </Panel>
      </div>
    </section>
  );
}
