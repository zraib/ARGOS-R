"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { cn, type Props } from "@/components/dashboard/situational/shared";
import { ShellInner } from "@/components/dashboard/situational/ShellInner";

/** Durée d'affichage du mot « analyse inchangée » après un rafraîchissement sans effet. */
const NOTE_MS = 5_000;

/**
 * Conscience situationnelle : le niveau de risque global et ce qui le fonde.
 *
 * Deux hôtes : l'écran Prédiction (pleine page) et l'onglet d'analyse du
 * tableau de situation, qui l'enchâsse avec `bare` dans sa propre carte. Dans
 * les deux cas le composant ne pose PAS de carte autour de lui : ses blocs sont
 * des panneaux du design system, posés sur la surface de l'hôte. `bare` ne
 * retire que l'animation d'entrée, celle de l'hôte suffisant.
 */
export default function SituationalAwarenessPanel({ className, bare }: Props) {
  const m = useModules();
  const a = m.anticipation;
  const sa = useArgos((s) => s.situationalAwareness);
  const loading = useArgos((s) => s.situationalLoadingAI);
  const model = useArgos((s) => s.situationalModel);
  const recompute = useArgos((s) => s.recomputeSituationalAwarenessAI);

  const incidents = useArgos((s) => s.incidents);
  const hospitals = useArgos((s) => s.hospitals);
  const units = useArgos((s) => s.units);
  const dashStats = useArgos((s) => s.dashStats);
  const evoHash = (dashStats?.evolution ?? [])
    .slice(-6)
    .map((e) => `${e.d}_${e.opened ?? 0}_${e.closed ?? 0}`)
    .join("|");

  // Au montage : un premier calcul s'il n'y en a pas encore en mémoire.
  // `recompute` est une action du magasin, de référence stable.
  useEffect(() => {
    if (useArgos.getState().situationalAwareness) return;
    void recompute();
  }, [recompute]);

  // À chaque évolution des entrées (incidents, hôpitaux, unités, tendance) :
  // un recalcul, différé de 750 ms pour regrouper les changements rapprochés.
  useEffect(() => {
    const t = setTimeout(() => void recompute(), 750);
    return () => clearTimeout(t);
  }, [recompute, incidents.length, hospitals.length, units.length, evoHash]);

  // « Actualiser » force le calcul, même à entrées inchangées. Il ne reste
  // sans effet que si un calcul est déjà en cours : sans un mot, le bouton
  // semblerait alors ne rien faire. On le dit donc, quelques secondes.
  const [unchanged, setUnchanged] = useState(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(noteTimer.current), []);
  const refresh = () => {
    const avant = useArgos.getState().situationalAwareness?.generatedAt;
    clearTimeout(noteTimer.current);
    setUnchanged(false);
    void recompute({ force: true }).then((res) => {
      if (!res || res.generatedAt !== avant) return;
      setUnchanged(true);
      noteTimer.current = setTimeout(() => setUnchanged(false), NOTE_MS);
    });
  };

  const shell = (children: ReactNode) => (
    <div className={cn("flex w-full min-w-0 flex-col gap-4", !bare && "animate-fade-in", className)}>{children}</div>
  );

  if (!sa) {
    return shell(
      // Premier calcul (lancé au montage) : la silhouette de l'écran, sans
      // chiffre factice. Il aboutit toujours — au pire sur le moteur de règles.
      <div role="status" aria-busy="true" className="flex flex-col gap-4">
        <div className="carte flex flex-col items-center gap-5 p-5 sm:flex-row sm:p-6">
          <div className="h-[136px] w-[136px] shrink-0 animate-pulse rounded-full border-[10px] border-surface-3 motion-reduce:animate-none" />
          <div className="min-w-0 flex-1 text-center sm:text-start">
            <p className="surtitre">{m.situational.level_global}</p>
            <h2 className="mt-1 text-lg font-semibold text-fg">{a.pred.init_title}</h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-fg-2">{a.pred.init_text}</p>
          </div>
        </div>
        <div aria-hidden className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((k) => (
            <div key={k} className="carte h-40 animate-pulse motion-reduce:animate-none" />
          ))}
        </div>
      </div>,
    );
  }

  return <ShellInner sa={sa} loading={loading} model={model} unchanged={unchanged} onRefresh={refresh} shell={shell} />;
}
