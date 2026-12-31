"use client";

import type { ReactNode } from "react";
import { useDict, useModules } from "@/lib/store";
import { ScreenCard } from "@/components/ui/ScreenCard";
import { SectionEmblem } from "@/components/emblems/SectionEmblem";
import { areaDef, areaLabel, groupLabel, visibleGroups, type AreaKey } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { useNavLabel } from "@/lib/responsibility";

interface SectionLandingProps {
  area: AreaKey;
  /**
   * `false` quand la section présente elle-même ses écrans (la Simulation
   * décrit chaque simulateur) : la liste générique ferait doublon.
   */
  screens?: boolean;
  /**
   * En-tête emblème et nom de la section. Absent par défaut : la barre du haut
   * et le menu de la section nomment déjà la section. À réserver à une page
   * qui en aurait vraiment besoin.
   */
  header?: boolean;
  children?: ReactNode;
}

/**
 * Page d'accueil d'une section : le contenu propre à la section (`children` :
 * chiffres, vue d'ensemble), puis ses écrans, rangés par groupes comme dans le
 * menu.
 *
 * Sur grand écran, le menu de la section est toujours affiché : la liste des
 * écrans le répéterait, elle ne s'affiche donc que sous `lg`, là où le menu
 * est un tiroir. Le contenu propre (`children`) porte seul la page sur grand
 * écran ; le titre de la page reste celui du bandeau de contexte (h1).
 *
 * Ne montre que ce que la session voit.
 */
export function SectionLanding({ area: areaKey, screens = true, header = false, children }: SectionLandingProps) {
  const t = useDict();
  const nameOf = useNavLabel();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const area = areaDef(areaKey);
  const groups = visibleGroups(area, ctx);
  // Sans en-tête de section, les groupes sont les premiers titres sous le h1.
  const GroupTitle = header ? "h3" : "h2";

  return (
    <div data-section={areaKey} className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
      {header && (
        <header className="flex items-center gap-4 sm:gap-5">
          {areaKey !== "admin" && <SectionEmblem section={areaKey} size={72} className="max-sm:!h-12 max-sm:!w-12" />}
          <h2 className="min-w-0 text-2xl font-semibold tracking-tight text-fg">{areaLabel(areaKey, t)}</h2>
        </header>
      )}

      {children}

      {screens && (
        <nav aria-label={sh.landing_screens} className="grid gap-y-6 lg:hidden">
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`groupe-${g.key}`}>
              <GroupTitle id={`groupe-${g.key}`} className="surtitre mb-2.5">
                {groupLabel(g.key, t)}
              </GroupTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                {g.items.map((it) => (
                  <ScreenCard key={it.key} href={it.href} icon={it.icon} label={nameOf(it.key)} />
                ))}
              </div>
            </section>
          ))}
        </nav>
      )}
    </div>
  );
}
