"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { isActiveIncident } from "@/lib/derive";
import {
  HOME_HREF,
  SECTIONS,
  areaDef,
  areaForPath,
  areaLabel,
  areaEntryHref,
  areaVisible,
  gateForPath,
  groupLabel,
  itemVisible,
  keyForPath,
  visibleGroups,
  type NavItem,
} from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { useNavLabel } from "@/lib/responsibility";

/**
 * Menu de la section courante.
 *
 * Sur grand écran c'est une colonne repliable, à gauche du contenu : l'accueil
 * de la section en tête, puis ses écrans, rangés par groupes. Sous lg la même
 * colonne devient un tiroir posé par-dessus le contenu, qui porte en plus le
 * choix de la section — la barre du haut n'a pas la place de l'afficher.
 * Hors section (accueil, profil), il ne reste que ce tiroir.
 */
export function SectionRail() {
  const t = useDict();
  const nameOf = useNavLabel();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const pathname = usePathname();
  const sbOpen = useArgos((s) => s.sbOpen);
  const navOpen = useArgos((s) => s.navOpen);
  const closeNav = useArgos((s) => s.closeNav);
  const toggleSidebar = useArgos((s) => s.toggleSidebar);
  const activeIncidents = useArgos((s) => s.incidents.filter(isActiveIncident).length);

  // Le tiroir se referme dès qu'on navigue : sur mobile il masque le contenu,
  // le laisser ouvert obligerait à le fermer à la main après chaque choix.
  useEffect(() => {
    closeNav();
  }, [pathname, closeNav]);

  // Échap referme le tiroir mobile.
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") closeNav();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen, closeNav]);

  // Le focus suit le tiroir : il y entre à l'ouverture (sinon le clavier reste
  // sur la page masquée par le voile) et revient au bouton du menu à la
  // fermeture, s'il était encore dans le tiroir.
  const tiroirRef = useRef<HTMLElement>(null);
  const fermerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (navOpen) {
      fermerRef.current?.focus();
      return;
    }
    if (tiroirRef.current?.contains(document.activeElement)) {
      document.querySelector<HTMLElement>('[aria-controls="iris-nav"]')?.focus();
    }
  }, [navOpen]);

  // La carte prend la place : le menu y est un tiroir à toute largeur, fermé à l'ouverture.
  const floating = gateForPath(pathname)?.hidesMenu === true;
  const areaKey = areaForPath(pathname);
  const area = areaKey ? areaDef(areaKey) : null;
  const currentKey = keyForPath(pathname);
  // Libellés visibles : le repli ne vaut que sur grand écran ; un tiroir
  // mobile ouvert les montre toujours.
  const expanded = sbOpen || navOpen || floating;
  const groups = area ? visibleGroups(area, ctx) : [];

  const renderItem = (it: NavItem) => {
    const active = currentKey === it.key;
    const label = nameOf(it.key);
    const count = it.key === "mosaic" ? activeIncidents : 0;
    return (
      <li key={it.key}>
        <Link
          href={it.href}
          title={expanded ? undefined : label}
          aria-label={expanded ? undefined : label}
          aria-current={active ? "page" : undefined}
          className={`group relative flex min-h-[36px] items-center gap-3 rounded-lg text-[13px] font-medium transition-colors max-lg:min-h-[44px] ${
            expanded ? "px-2.5" : "justify-center"
          } ${active ? "bg-sec/10 text-fg" : "text-fg-2 hover:bg-surface-3 hover:text-fg"}`}
        >
          {active && <span aria-hidden className="absolute inset-y-1.5 start-0 w-[3px] rounded-full bg-sec" />}
          <span className="relative shrink-0">
            <Icon path={it.icon} size={17} className={active ? "text-sec" : "text-fg-3 transition-colors group-hover:text-fg-2"} />
            {!expanded && count > 0 && <span aria-hidden className="absolute -end-1 -top-1 h-2 w-2 rounded-full bg-danger-500" />}
          </span>
          {/* Un nom d'écran ne se tronque pas : trop long, il passe sur deux lignes. */}
          {expanded && <span className="min-w-0 flex-1 py-1 text-start leading-tight">{label}</span>}
          {expanded && count > 0 && (
            <span className="rounded-full bg-danger-600 px-1.5 text-[11px] font-bold leading-[18px] text-white">{count}</span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <aside
      ref={tiroirRef}
      id="iris-nav"
      data-section={areaKey ?? undefined}
      aria-label={area ? `${sh.rail_label} — ${areaLabel(area.key, t)}` : sh.top_sections}
      className={`nav-drawer flex shrink-0 flex-col overflow-hidden border-e border-line bg-surface dark:bg-surface-2 ${navOpen ? "est-ouvert" : ""} ${floating ? "flottant" : ""} ${area ? "" : "lg:hidden"}`}
      style={{ ["--sb-w" as string]: sbOpen ? "248px" : "60px" }}
    >
      {/* Tiroir mobile : l'insigne, la fermeture, puis le choix de la section. */}
      <div className={`flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-3 ${floating ? "" : "lg:hidden"}`}>
        <Image src="/iris-logo.png" alt="" width={34} height={34} className="h-[34px] w-[34px]" style={{ objectFit: "contain" }} />
        <span className="flex-1 text-[15px] font-bold tracking-[0.2em] text-fg">{t.app}</span>
        <button
          ref={fermerRef}
          onClick={closeNav}
          aria-label={sh.top_close_menu}
          className="cible-tactile flex items-center justify-center rounded-lg text-fg-2 hover:bg-surface-3 hover:text-fg"
        >
          <Icon path={UI_ICONS.close} size={20} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        <nav aria-label={sh.top_sections} className="border-b border-line p-2 lg:hidden">
          <ul className="grid grid-cols-2 gap-1.5">
            <li className="col-span-2">
              <Link
                href={HOME_HREF}
                aria-current={pathname === HOME_HREF ? "page" : undefined}
                className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium ${
                  pathname === HOME_HREF ? "bg-surface-3 text-fg" : "text-fg-2 hover:bg-surface-3 hover:text-fg"
                }`}
              >
                <Icon path={UI_ICONS.shield} size={17} className="text-fg-3" />
                {t.nav_home}
              </Link>
            </li>
            {SECTIONS.filter((s) => areaVisible(s, ctx)).map((s) => {
              const active = areaKey === s.key;
              return (
                <li key={s.key} data-section={s.key}>
                  <Link
                    href={areaEntryHref(s, ctx)}
                    aria-current={active ? "true" : undefined}
                    className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-2.5 text-[13px] font-medium ${
                      active ? "border-sec/40 bg-sec/10 text-fg" : "border-line text-fg-2 hover:bg-surface-3 hover:text-fg"
                    }`}
                  >
                    <Icon path={s.icon} size={16} className="shrink-0 text-sec" />
                    <span className="truncate">{areaLabel(s.key, t)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {area && (
          <>
            {/* En-tête de section (grand écran) : le nom et le repli du menu. */}
            <div className={`hidden shrink-0 items-center gap-2 px-3 pb-1 pt-3 ${floating ? "" : "lg:flex"} ${expanded ? "" : "flex-col px-0"}`}>
              {expanded && (
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sec/10 text-sec">
                    <Icon path={area.icon} size={15} />
                  </span>
                  <span className="truncate text-[13px] font-semibold text-fg">{areaLabel(area.key, t)}</span>
                </span>
              )}
              <button
                onClick={toggleSidebar}
                aria-label={sbOpen ? sh.rail_collapse : sh.rail_expand}
                aria-expanded={sbOpen}
                title={sbOpen ? sh.rail_collapse : sh.rail_expand}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
              >
                <Icon path={UI_ICONS.sidebar} size={17} />
              </button>
            </div>

            <nav aria-label={sh.rail_label} className={`flex flex-col gap-3 pb-4 pt-2 ${expanded ? "px-2.5" : "px-2"}`}>
              {itemVisible(area.home, ctx) && <ul className="flex flex-col gap-0.5">{renderItem(area.home)}</ul>}
              {groups.map((g) => (
                <div key={g.key} role="group" aria-label={groupLabel(g.key, t)}>
                  {expanded ? (
                    <div className="surtitre px-2.5 pb-1.5">{groupLabel(g.key, t)}</div>
                  ) : (
                    <div aria-hidden className="mx-2 mb-2 border-t border-line" />
                  )}
                  <ul className="flex flex-col gap-0.5">{g.items.map(renderItem)}</ul>
                </div>
              ))}
            </nav>
          </>
        )}
      </div>
    </aside>
  );
}
