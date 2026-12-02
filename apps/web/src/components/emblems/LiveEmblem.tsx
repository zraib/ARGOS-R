"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import type { SectionKey } from "@/lib/nav";

/**
 * Version animée d'un emblème : la scène 3D vient se poser sur le dessin fixe
 * (`children`) et le remplace en fondu une fois sa première image rendue.
 *
 * Ce composant ne contient PAS three.js : il vérifie d'abord que la scène a
 * une raison d'exister (emblème proche de l'écran, WebGL disponible, pas de
 * « mouvement réduit »), et alors seulement charge le module `./scene`. Tant
 * que l'une de ces conditions manque, il ne reste que le dessin.
 */
export function LiveEmblem({ section, children }: { section: SectionKey; children: ReactNode }) {
  const stageRef = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    const root = stage?.parentElement;
    if (!stage || !root) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let teardown: (() => void) | null = null;

    const boot = () => {
      let released = false;
      let unmount: (() => void) | null = null;
      // Le canevas est créé ici, pas par React : un contexte WebGL rendu au
      // démontage ne se rouvre pas sur le même élément.
      const canvas = document.createElement("canvas");
      canvas.className = "block h-full w-full";
      const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: "low-power" });
      // Pas de WebGL : on s'en tient au dessin, sans charger la scène ni rien signaler.
      if (!gl) return () => {};
      stage.appendChild(canvas);
      const release = () => {
        if (released) return;
        released = true;
        setShown(false);
        if (unmount) unmount();
        else gl.getExtension("WEBGL_lose_context")?.loseContext();
        canvas.remove();
      };
      import("./scene")
        .then(({ mountEmblem }) => {
          if (released) return;
          unmount = mountEmblem({ canvas, gl, root, section, onShow: () => setShown(true), onHide: () => setShown(false) });
        })
        // Module introuvable ou scène impossible à monter : le dessin fixe suffit.
        .catch(release);
      return release;
    };

    // On n'ouvre un contexte graphique que pour un emblème qui va être vu.
    let watcher: IntersectionObserver | null = null;
    const arm = () => {
      if (calm.matches || teardown || watcher) return;
      watcher = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          watcher?.disconnect();
          watcher = null;
          teardown = boot();
        },
        { rootMargin: "200px" },
      );
      watcher.observe(stage);
    };
    const disarm = () => {
      watcher?.disconnect();
      watcher = null;
      teardown?.();
      teardown = null;
    };
    const onPreference = () => (calm.matches ? disarm() : arm());

    arm();
    calm.addEventListener("change", onPreference);
    return () => {
      calm.removeEventListener("change", onPreference);
      disarm();
    };
  }, [section]);

  return (
    <>
      <span className={`absolute inset-0 transition-opacity duration-300 ease-out ${shown ? "opacity-0" : "opacity-100"}`}>{children}</span>
      <span ref={stageRef} className={`absolute inset-0 transition-opacity duration-300 ease-out ${shown ? "opacity-100" : "opacity-0"}`} />
    </>
  );
}
