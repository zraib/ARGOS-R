"use client";

import type { MouseEvent, ReactNode } from "react";
import { useModules } from "@/lib/store";

/** Ancres des trois étapes : la barre d'étapes y mène, les panneaux les portent. */
export const STEP_IDS = { base: "whatif-base", scenario: "whatif-scenario", result: "whatif-effet" } as const;

/**
 * Classes d'un panneau d'étape : la marge de défilement vaut la hauteur de la
 * barre collée, et le panneau reçoit le focus sans contour quand on y saute.
 */
export const STEP_SCROLL = "scroll-mt-28 focus:outline-none";

/**
 * Mène à une étape en ne faisant défiler que la zone de contenu. Un saut d'ancre
 * natif aligne aussi les conteneurs parents, et peut décaler le cadre entier.
 */
function goToStep(e: MouseEvent<HTMLAnchorElement>, id: string) {
  const main = document.getElementById("contenu");
  const target = document.getElementById(id);
  const bar = e.currentTarget.closest("nav")?.parentElement;
  if (!main || !target || !bar) return;
  e.preventDefault();
  const top = main.scrollTop + target.getBoundingClientRect().top - main.getBoundingClientRect().top - bar.offsetHeight - 12;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  main.scrollTo({ top: Math.max(0, top), behavior: calm ? "auto" : "smooth" });
  // Le focus suit : la tabulation reprend dans l'étape atteinte.
  target.focus({ preventScroll: true });
}

/** Numéro d'étape, à la couleur de la section. */
export function StepBadge({ n }: { n: number }) {
  return (
    <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sec/15 text-[11px] font-bold tabular-nums text-sec">
      {n}
    </span>
  );
}

/** Titre d'un panneau d'étape : son numéro puis son nom. */
export function StepTitle({ n, children }: { n: number; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <StepBadge n={n} />
      <span className="truncate">{children}</span>
    </span>
  );
}

/**
 * Les trois étapes du scénario, toujours sous les yeux : d'où l'on part, ce que
 * l'on fait varier, ce que cela donne. Chaque étape porte son état du moment —
 * l'écart en cours reste lisible même quand le résultat est hors de l'écran,
 * ce qui est le cas sur un téléphone dès qu'on règle un levier.
 */
export function StepNav({ base, scenario, result }: { base: ReactNode; scenario: ReactNode; result: ReactNode }) {
  const m = useModules().simu.whatif;
  const steps = [
    { id: STEP_IDS.base, label: m.step_base, short: m.step_base_short, status: base },
    { id: STEP_IDS.scenario, label: m.step_scenario, short: m.step_scenario, status: scenario },
    { id: STEP_IDS.result, label: m.step_result, short: m.step_result_short, status: result },
  ];
  return (
    // La zone de contenu garde sa marge intérieure au-dessus d'un élément collé :
    // le bandeau remonte d'autant et la recouvre, sinon le contenu y défilerait.
    <div className="sticky -top-3 z-20 -mt-3 bg-app pt-3 sm:-top-4 sm:-mt-4 sm:pt-4 lg:-top-6 lg:-mt-6 lg:pt-6">
      <nav aria-label={m.steps_label} className="carte overflow-hidden shadow-raised">
        <ol className="grid grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.id} className="min-w-0 border-s border-line first:border-s-0">
              <a
                href={`#${s.id}`}
                onClick={(e) => goToStep(e, s.id)}
                className="flex h-full min-h-[52px] items-center gap-2.5 px-2.5 py-2 text-fg transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2 sm:px-3.5"
              >
                <span className="max-sm:hidden">
                  <StepBadge n={i + 1} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-fg">
                    <span className="sm:hidden">{s.short}</span>
                    <span className="max-sm:hidden">{s.label}</span>
                  </span>
                  <span className="mt-0.5 flex min-h-[18px] items-center truncate text-xs text-fg-2">{s.status}</span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
