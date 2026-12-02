"use client";

import type { ReactNode } from "react";
import { useDict, useModules } from "@/lib/store";
import { ScreenCard } from "@/components/ui/ScreenCard";
import { SectionEmblem } from "@/components/emblems/SectionEmblem";
import { areaDef, areaLabel, groupLabel, navLabel, visibleGroups, type AreaKey } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";

interface SectionLandingProps {
  area: AreaKey;
  /**
   * `false` quand la section présente elle-même ses écrans (la Simulation
   * décrit chaque simulateur) : la liste générique ferait doublon.
   */
  screens?: boolean;
  /**
   * `false` quand l'accueil de la section est un écran de travail (la mosaïque
   * des Opérations) : la place va aux incidents, le bandeau de contexte dit
   * déjà où l'on est.
   */
  header?: boolean;
  children?: ReactNode;
}

// Sur grand écran, chaque groupe d'écrans est une colonne : un groupe d'un
// seul écran ne laisse pas une carte isolée sur sa ligne. Un groupe unique
// garde toute la largeur.
const COLONNES: Record<number, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-2 xl:grid-cols-3",
  4: "lg:grid-cols-2 xl:grid-cols-4",
};

/**
 * Page d'accueil d'une section : son en-tête (emblème, ce qu'on y fait), le
 * contenu propre à la section (`children` : chiffres, vue d'ensemble), puis
 * tous ses écrans, rangés par groupes comme dans le menu.
 *
 * Ne montre que ce que la session voit.
 */
export function SectionLanding({ area: areaKey, screens = true, header = true, children }: SectionLandingProps) {
  const t = useDict();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const area = areaDef(areaKey);
  const groups = visibleGroups(area, ctx);
  const copy = sh.sections[areaKey];

  return (
    <div data-section={areaKey} className="mx-auto flex w-full max-w-[1400px] animate-fade-in flex-col gap-6">
      {header && (
        <header className="flex items-center gap-4 sm:gap-5">
          {areaKey !== "admin" && <SectionEmblem section={areaKey} size={72} className="max-sm:!h-12 max-sm:!w-12" />}
          <div className="min-w-0">
            <p className="surtitre text-sec">{copy.tagline}</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-fg">{areaLabel(areaKey, t)}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-fg-2">{copy.desc}</p>
          </div>
        </header>
      )}

      {children}

      {screens && (
        <nav aria-label={sh.landing_screens} className={`grid gap-x-5 gap-y-6 ${COLONNES[Math.min(groups.length, 4)] ?? ""}`}>
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`groupe-${g.key}`}>
              <h3 id={`groupe-${g.key}`} className="surtitre mb-2.5">
                {groupLabel(g.key, t)}
              </h3>
              <div className={`grid gap-3 sm:grid-cols-2 ${groups.length > 1 ? "lg:grid-cols-1" : "xl:grid-cols-3"}`}>
                {g.items.map((it) => (
                  <ScreenCard key={it.key} href={it.href} icon={it.icon} label={navLabel(it.key, t)} desc={sh.desc[it.key]} />
                ))}
              </div>
            </section>
          ))}
        </nav>
      )}
    </div>
  );
}
