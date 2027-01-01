"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { FollowedPicker } from "@/components/operations/FollowedPicker";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { PROFILE_HREF, areaDef, areaEntryHref, areaForPath, areaLabel, detailOf, groupLabel, keyForPath, navItem, screenTitle } from "@/lib/nav";
import { feedDot } from "@/lib/feed";
import { useNavContext } from "@/lib/useNavContext";
import { EventTime } from "@/components/ui/EventTime";
import { useNavLabel } from "@/lib/responsibility";

/**
 * Bandeau de contexte, sous la barre du haut : où l'on est (section › groupe ›
 * écran) et, quand la place le permet, le dernier événement du fil.
 *
 * Le dernier maillon est le titre de la page (`h1`). L'accueil n'a pas de
 * bandeau : il porte son propre titre.
 */
export function ContextBar() {
  const t = useDict();
  const nameOf = useNavLabel();
  const sh = useModules().shell;
  const pathname = usePathname();
  const ticker = useArgos((s) => s.feed[0]);
  const ctx = useNavContext();
  const areaKey = areaForPath(pathname);
  const key = keyForPath(pathname);
  const onProfile = pathname === PROFILE_HREF || pathname.startsWith(PROFILE_HREF + "/");
  if (!areaKey && !onProfile) return null;

  const area = areaKey ? areaDef(areaKey) : null;
  const group = area && key ? area.groups.find((g) => g.items.some((it) => it.key === key)) : undefined;
  // Une fiche (un incident) vit SOUS son écran : l'écran devient un maillon
  // cliquable et le titre de la page est la référence de la fiche — sans cela,
  // la fiche d'un incident s'intitulait « Registre des incidents ».
  const fiche = detailOf(pathname);
  const parent = fiche?.parent ?? null;
  const title = fiche?.ref ?? (key ? nameOf(key) : screenTitle(pathname, t, nameOf));
  const separator = <Icon path={UI_ICONS.chevronRight} size={11} strokeWidth={2.4} className="shrink-0 text-fg-3 rtl:rotate-180" aria-hidden />;

  return (
    <div className="flex h-11 shrink-0 items-center gap-4 border-b border-line bg-app px-3 sm:px-4 lg:px-6">
      <nav aria-label={sh.top_breadcrumb} className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-2 text-[13px]">
          {area && (
            <li className="flex shrink-0 items-center gap-2">
              <Link href={areaEntryHref(area, ctx)} className="flex h-11 items-center font-medium text-sec hover:underline">
                {areaLabel(area.key, t)}
              </Link>
              {separator}
            </li>
          )}
          {group && (
            <li className="flex shrink-0 items-center gap-2 text-fg-3 max-md:hidden">
              <span>{groupLabel(group.key, t)}</span>
              {separator}
            </li>
          )}
          {parent && key && (
            <li className="flex min-w-0 shrink items-center gap-2 max-sm:hidden">
              <Link href={parent} className="truncate text-fg-2 hover:text-fg hover:underline">
                {nameOf(key)}
              </Link>
              {separator}
            </li>
          )}
          <li className="min-w-0" aria-current="page">
            <h1 className="truncate text-sm font-semibold text-fg">{title}</h1>
          </li>
        </ol>
      </nav>
      {key && !fiche && navItem(key)?.follows && (
        <Suspense fallback={null}>
          <FollowedPicker />
        </Suspense>
      )}
      {ticker && (
        <section aria-label={sh.hub_last_event} title={sh.hub_last_event} className="hidden min-w-0 max-w-[34%] items-center gap-2 xl:flex">
          <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${feedDot(ticker.c)}`} />
          <EventTime at={ticker.at} time={ticker.time} className="shrink-0 font-mono text-xs text-fg-3" />
          {/* Texte du journal ou titre saisi : sa langue n'est pas celle de
              l'interface, son sens d'écriture se lit sur son contenu. */}
          <span dir="auto" className="truncate text-xs text-fg-2">
            {ticker.txt}
          </span>
        </section>
      )}
    </div>
  );
}
