"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { isActiveIncident } from "@/lib/derive";
import { NotificationBell } from "@/components/shell/NotificationBell";
import { LanguageMenu } from "@/components/shell/LanguageMenu";
import { UserMenu } from "@/components/shell/UserMenu";
import { FullscreenButton } from "@/components/shell/FullscreenButton";
import { ScreenSearch } from "@/components/shell/ScreenSearch";
import { HOME_HREF, SECTIONS, areaEntryHref, areaForPath, areaLabel, areaVisible, gateForPath, moduleEnabled } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import type { Dict } from "@/lib/i18n/translations";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Horloge HH:MM:SS, isolée pour que son tick d'1 s ne re-rende pas la barre. */
function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <time className="hidden whitespace-nowrap font-mono text-[13px] tabular-nums text-fg-2 xl:block">
      {now ? `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}` : "--:--:--"}
    </time>
  );
}

/** Le niveau d'alerte est un ÉTAT : il garde ses couleurs propres, hors section. */
const ALERT_STYLES: Record<number, string> = {
  1: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  2: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
  3: "bg-orange-500/15 text-orange-800 dark:text-orange-400",
  4: "bg-danger-500/15 text-red-700 dark:text-danger-400",
};
const ALERT_DOTS: Record<number, string> = {
  1: "bg-emerald-500",
  2: "bg-amber-500",
  3: "bg-orange-500",
  4: "bg-danger-500 animate-pulse",
};

/**
 * Libellé du niveau d'alerte. Le niveau vient du SERVEUR (lot P3-a) : un
 * changement de posture atteint tous les postes sans redéploiement, et c'est
 * lui qui cadence les comptes rendus.
 */
function alertLabel(t: Dict, level: 1 | 2 | 3 | 4) {
  return { 1: t.lvl1, 2: t.lvl2, 3: t.lvl3, 4: t.lvl4 }[level];
}

/**
 * Barre du haut : l'insigne (retour à l'accueil), les quatre sections, puis ce
 * qui vaut partout — niveau d'alerte, heure, recherche d'écran, notifications,
 * langue, thème et compte.
 */
export function TopBar() {
  const t = useDict();
  const sh = useModules().shell;
  const alerte = useModules().dispositif.alert;
  const ctx = useNavContext();
  const pathname = usePathname();
  const area = areaForPath(pathname);
  const menuHidden = gateForPath(pathname)?.hidesMenu === true;
  const alertLevel = useArgos((s) => s.alertLevel);
  const openCommand = useArgos((s) => s.openCommand);
  const levelOpen = tpl(alerte.open, { level: alerte.levels[alertLevel] });
  const dark = useArgos((s) => s.dark);
  const toggleTheme = useArgos((s) => s.toggleTheme);
  const toggleNav = useArgos((s) => s.toggleNav);
  const navOpen = useArgos((s) => s.navOpen);
  const openLauncher = useArgos((s) => s.openLauncher);
  const activeIncidents = useArgos((s) => s.incidents.filter(isActiveIncident).length);
  const themeLabel = dark ? sh.top_theme_light : sh.top_theme_dark;
  const iconButton =
    "cible-tactile flex shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg lg:h-9 lg:w-9";

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-2 sm:gap-2 sm:px-4 dark:bg-surface-2">
      {/* Sous lg, les sections et les écrans vivent dans le tiroir ; sur la carte, à toute largeur. */}
      <button onClick={toggleNav} aria-label={t.nav_open} title={t.nav_open} aria-expanded={navOpen} aria-controls="iris-nav" className={`${iconButton} ${menuHidden ? "" : "lg:hidden"}`}>
        <Icon path={UI_ICONS.menu} size={22} />
      </button>

      <Link
        href={HOME_HREF}
        // Le logo ramène au globe ET rouvre la fenêtre des sections.
        onClick={openLauncher}
        // Le nom lu commence par le texte affiché : on le dit à voix haute pour l'activer.
        aria-label={`${t.app} — ${sh.top_home}`}
        aria-current={pathname === HOME_HREF ? "page" : undefined}
        className="flex shrink-0 items-center gap-2.5 rounded-lg py-1 pe-2 ps-1 transition-colors hover:bg-surface-3"
      >
        <Image src="/iris-logo.png" alt="" width={34} height={34} className="h-[34px] w-[34px]" style={{ objectFit: "contain" }} priority />
        <span className="hidden text-[15px] font-bold tracking-[0.2em] text-fg sm:block">{t.app}</span>
      </Link>

      <nav aria-label={sh.top_sections} className="ms-2 hidden h-full items-stretch lg:flex xl:ms-5">
        {SECTIONS.filter((s) => areaVisible(s, ctx)).map((s) => {
          const active = area === s.key;
          return (
            <Link
              key={s.key}
              href={areaEntryHref(s, ctx)}
              data-section={s.key}
              aria-current={active ? "page" : undefined}
              className={`group relative flex items-center gap-2 px-3 text-[13px] font-medium transition-colors min-[1400px]:px-4 ${active ? "text-fg" : "text-fg-2 hover:text-fg"}`}
            >
              <Icon path={s.icon} size={16} className={`transition-colors ${active ? "text-sec" : "text-fg-3 group-hover:text-sec"}`} />
              <span>{areaLabel(s.key, t)}</span>
              {s.key === "operations" && activeIncidents > 0 && moduleEnabled("incidents", ctx) && (
                <span
                  className="rounded-full bg-danger-600 px-1.5 text-[11px] font-bold leading-[18px] text-white"
                  aria-label={sh.top_active_incidents.replace("{n}", String(activeIncidents))}
                >
                  {activeIncidents}
                </span>
              )}
              <span
                aria-hidden
                className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-sec transition-opacity ${active ? "opacity-100" : "opacity-0 group-hover:opacity-40"}`}
              />
            </Link>
          );
        })}
      </nav>

      {/* Entre sm et lg, les onglets sont dans le tiroir : on rappelle ici la
          section courante. Sur téléphone la place manque (le nom se réduisait à
          une lettre) : c'est le fil d'Ariane, juste dessous, qui la donne. */}
      {area && (
        <span data-section={area} className="min-w-0 truncate text-sm font-semibold text-sec max-sm:hidden lg:hidden">
          {areaLabel(area, t)}
        </span>
      )}

      <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        {/* Le niveau d'alerte est la seule information de la barre qui engage une
            conduite : il reste visible jusqu'au téléphone, abrégé s'il le faut,
            et s'ouvre sur qui l'a fixé, pourquoi, et comment le changer. */}
        <button
          type="button"
          title={levelOpen}
          aria-label={levelOpen}
          aria-haspopup="dialog"
          onClick={() => openCommand({ kind: "alert" })}
          className={`cible-tactile flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-bold transition-[filter] hover:brightness-110 ${ALERT_STYLES[alertLevel]}`}
        >
          <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${ALERT_DOTS[alertLevel]}`} />
          <span className="min-[1400px]:hidden" aria-hidden>
            {sh.top_level_short.replace("{n}", String(alertLevel))}
          </span>
          <span className="max-[1399px]:hidden">{alertLabel(t, alertLevel)}</span>
        </button>
        <Clock />
        <ScreenSearch />
        {/* La cloche d'abord : c'est la seule commande qui change d'état sans
            qu'on la touche, l'œil doit la trouver au même endroit. */}
        <NotificationBell />
        <LanguageMenu />
        <button onClick={toggleTheme} aria-label={themeLabel} title={themeLabel} className={`${iconButton} max-sm:hidden`}>
          <Icon path={dark ? UI_ICONS.sun : UI_ICONS.moon} size={18} />
        </button>
        <FullscreenButton className={`${iconButton} max-sm:hidden`} />
        <UserMenu />
      </div>
    </header>
  );
}
