"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { SIDE_ICONS } from "@/components/console/SideMark";
import { useAccountSide } from "@/lib/useAccountSide";
import { Avatar } from "@/components/ui/Avatar";
import { PersonName } from "@/components/ui/PersonName";
import { UI_ICONS } from "@/lib/icons";
import { ROLE_ICONS, type Role } from "@/lib/roles";
import { AREA_ICONS, HREF, PROFILE_HREF, areaDef, areaLabel, areaVisible } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { useMyEntities } from "@/lib/responsibility";
import type { MyEntity } from "@/lib/types";
import { ShareMark, ShareMenuItem } from "@/components/shell/ShareMenuItem";
import { usePopover } from "@/components/shell/usePopover";
import { returnToReal } from "@/lib/api";
import { useEnterExercise } from "@/components/exercises/useEnterExercise";

const ITEM =
  "flex w-full items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg max-lg:min-h-[44px]";

/**
 * Bloc compte de la barre du haut : avatar, nom et rôle, puis un menu —
 * changement de poste (plusieurs rôles, ou deux entités), administration, profil, thème (sur
 * téléphone), déconnexion.
 * Fermé au clic extérieur et à Échap.
 */
export function UserMenu() {
  const t = useDict();
  const m = useModules();
  const civil = useAccountSide() === "civil";
  const sh = m.shell;
  const ctx = useNavContext();
  const sessionUser = useArgos((s) => s.sessionUser);
  const role = useArgos((s) => s.role);
  const logout = useArgos((s) => s.logout);
  const switchRole = useArgos((s) => s.switchRole);
  const showToast = useArgos((s) => s.showToast);
  const dark = useArgos((s) => s.dark);
  const toggleTheme = useArgos((s) => s.toggleTheme);
  const router = useRouter();
  const [switching, setSwitching] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  usePopover({ open, close: () => setOpen(false), root: ref, trigger: buttonRef, menu: true });

  const nom = sessionUser?.nom ?? "—";
  const { held, active, pass } = useMyEntities();
  // Un poste, c'est un rôle, et l'entité tenue quand le rôle en a une (deux lignes si le compte en a deux).
  const postes: { role: Role; entity?: MyEntity }[] = (sessionUser?.roles ?? []).flatMap((r) => {
    const mine = held.filter((h) => h.role === r);
    return mine.length > 0 ? mine.map((entity) => ({ role: r, entity })) : [{ role: r }];
  });
  const admin = areaDef("admin");
  const adminVisible = areaVisible(admin, ctx);
  const exercise = useArgos((s) => s.exercise);
  const running = useArgos((s) => s.exercisesBoard?.open ?? null);
  const { enter, entering } = useEnterExercise();

  // Changement de poste À CHAUD : nouveau jeton via l'API, contexte rechargé —
  // sans déconnexion. Une entité s'ouvre sur sa fiche.
  const doSwitch = async (to: { role: Role; entity?: MyEntity }) => {
    if (switching) return;
    setSwitching(true);
    try {
      const ok = to.entity ? await pass(to.entity) : await switchRole(to.role);
      if (!ok) return;
      if (to.entity) router.push(HREF.myresp);
      else showToast(m.users.role_switched + m.roles[to.role]);
      setOpen(false);
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        ref={buttonRef}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2.5 rounded-lg py-1 pe-1.5 ps-1 transition-colors hover:bg-surface-3"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="relative shrink-0">
          <span aria-hidden><Avatar nom={nom} photo={sessionUser?.photo} size={32} /></span>
          <ShareMark />
        </span>
        {/* Sous `xl`, le nom n'est plus à l'écran mais reste lu : c'est lui qui nomme le bouton. */}
        <span className="sr-only text-start xl:not-sr-only xl:min-w-0">
          <PersonName nom={nom} grade={sessionUser?.grade} className="max-w-[170px] text-xs font-semibold leading-tight text-fg 2xl:max-w-[260px]" />
          <span className="block max-w-[170px] truncate text-[11px] leading-tight text-fg-3">{m.roles[role]}</span>
          <span className="sr-only"> — {sh.top_account}</span>
        </span>
        <Icon
          path={UI_ICONS.chevronDown}
          size={13}
          strokeWidth={2.2}
          className={`hidden shrink-0 text-fg-3 transition-transform duration-150 sm:block ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={sh.top_account}
          className="absolute end-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-line bg-surface py-1.5 shadow-overlay"
        >
          <div className="border-b border-line px-4 pb-2.5 pt-1.5">
            <PersonName nom={nom} grade={sessionUser?.grade} className="text-[13px] font-semibold text-fg" />
            <div className="flex items-center gap-2 text-[11px] text-fg-3">
              <span className="shrink-0 font-mono">{sessionUser?.matricule}</span>
              <span aria-hidden>·</span>
              <span className="truncate">{m.roles[role]}</span>
            </div>
            {civil && (
              <p title={m.moyens.account_civil_hint} className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-dashed border-line-strong px-1.5 py-0.5 text-[11px] font-medium text-fg-2">
                <Icon path={SIDE_ICONS.civil} size={12} strokeWidth={2} className="text-sec" />
                {m.moyens.account_civil}
              </p>
            )}
          </div>
          {/* Les postes du compte : ses rôles, et ses entités s'il en tient deux. */}
          {postes.length > 1 && (
            <div className="border-b border-line py-1">
              <div className="surtitre px-4 pb-1 pt-1.5">{m.users.switch_role}</div>
              {postes.map((poste) => {
                const on = poste.role === role && (!poste.entity || poste.entity === active);
                return (
                  <button
                    key={`${poste.role}:${poste.entity?.id ?? ""}`}
                    role="menuitemradio"
                    aria-checked={on}
                    disabled={switching || on}
                    onClick={() => void doSwitch(poste)}
                    className={`flex w-full items-center gap-2.5 px-4 py-1.5 text-[13px] font-medium transition-colors max-lg:min-h-[44px] ${
                      on ? "cursor-default text-accent" : "text-fg-2 hover:bg-surface-3 hover:text-fg disabled:opacity-50"
                    }`}
                  >
                    <Icon path={ROLE_ICONS[poste.role]} size={15} className={on ? "text-accent" : "text-fg-3"} />
                    <span className="min-w-0 flex-1 text-start">
                      <span className="block truncate">{m.roles[poste.role]}</span>
                      {poste.entity && <span dir="auto" className="block truncate text-[11px] font-normal text-fg-3 [text-align:match-parent]">{poste.entity.name}</span>}
                    </span>
                    {on && <Icon path={UI_ICONS.check} size={13} strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          )}
          <ShareMenuItem className={ITEM} />
          {adminVisible && (
            <Link role="menuitem" href={admin.href} className={ITEM} onClick={() => setOpen(false)}>
              <Icon path={AREA_ICONS.admin} size={15} className="text-fg-3" />
              {areaLabel("admin", t)}
            </Link>
          )}
          {/* Entrer dans l'exercice ouvert, ou en revenir ; le profil et les comptes se changent dans le réel. */}
          {running && (
            <button role="menuitem" className={ITEM} disabled={entering} onClick={() => void enter(running.id)}>
              <Icon path={UI_ICONS.flag} size={15} className="shrink-0 text-amber-800 dark:text-amber-400" />
              <span className="min-w-0 flex-1 text-start">
                <span className="block">{entering ? m.exercice.entering : m.exercice.enter}</span>
                <span dir="auto" className="block truncate text-[11px] font-normal text-fg-3 [text-align:match-parent]">{running.name}</span>
              </span>
            </button>
          )}
          {exercise ? (
            <button role="menuitem" className={ITEM} onClick={() => returnToReal("left")}>
              <Icon path={UI_ICONS.flag} size={15} className="text-fg-3" />
              {m.exercice.band.back}
            </button>
          ) : (
            <Link role="menuitem" href={PROFILE_HREF} className={ITEM} onClick={() => setOpen(false)}>
              <Icon path={UI_ICONS.users} size={15} className="text-fg-3" />
              {t.pr_settings}
            </Link>
          )}
          {/* Sur téléphone la barre n'a plus la place du bouton de thème : il vit ici. */}
          <button role="menuitem" className={`${ITEM} sm:hidden`} onClick={toggleTheme}>
            <Icon path={dark ? UI_ICONS.sun : UI_ICONS.moon} size={15} className="text-fg-3" />
            {dark ? sh.top_theme_light : sh.top_theme_dark}
          </button>
          <button
            role="menuitem"
            className={`${ITEM} hover:!bg-danger-500/10 hover:!text-red-700 dark:hover:!text-danger-400`}
            onClick={() => {
              setOpen(false);
              logout();
            }}
          >
            <Icon path={UI_ICONS.logout} size={15} />
            {t.logout}
          </button>
        </div>
      )}
    </div>
  );
}
