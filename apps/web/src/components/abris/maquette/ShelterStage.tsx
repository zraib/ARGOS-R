"use client";

// ============================================================================
// IRIS — le cadre où se pose la maquette d'un abri (ADR 0038)
//
// Ce composant ne contient PAS three.js. Il montre d'abord le plan à plat,
// vérifie que le poste sait rendre de la 3D, et alors seulement charge
// `./scene` ; la maquette vient en fondu sur le plan. Sans WebGL, ou si le
// contexte est perdu, le plan reste : mêmes chiffres, même désignation.
//
// Les étiquettes sont du HTML posé sur l'image (donc nettes, traduites et
// dans le sens de la langue) : la scène dit où est chaque point, `declutter`
// choisit celles qui ne se recouvrent pas.
// ============================================================================

import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { declutter, type SitePlan } from "@/lib/maquette";
import { PlanSvg } from "./PlanSvg";
import type { Projected, SceneHandle, SceneView } from "./scene";

export interface StageLabel {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Le bord sud de ce qui est nommé, pour le plan. */
  foot?: number;
  weight: number;
  text: string;
  /** Un chiffre, en chasse fixe, après le nom. */
  figure?: string;
  icon?: string;
  missing?: boolean;
}

/** `flat` : le plan à plat tient lieu de maquette. */
export type StageState = "loading" | "live" | "flat";

const TURN = Math.PI / 12;

export function ShelterStage({
  plan,
  view,
  ll,
  day,
  labels,
  selected,
  onPick,
  onHandle,
  onState,
  description,
  loadingText,
  wheelAlways = false,
  className = "",
  children,
}: {
  plan: SitePlan;
  view: SceneView;
  ll: readonly [number, number] | null;
  day: Date;
  labels: readonly StageLabel[];
  selected: string | null;
  onPick: (code: string | null) => void;
  /** La poignée de la scène, `null` tant qu'elle n'existe pas. */
  onHandle?: (handle: SceneHandle | null) => void;
  onState?: (state: StageState) => void;
  /** Ce que montre la maquette, en toutes lettres. */
  description: string;
  loadingText: string;
  /** Plein écran : la molette et le doigt n'ont plus de page à faire défiler. */
  wheelAlways?: boolean;
  className?: string;
  /** Ce qui se pose par-dessus : boutons, fiche d'une tente. */
  children?: ReactNode;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<SceneHandle | null>(null);
  const tagRefs = useRef(new Map<string, HTMLDivElement>());
  const sizes = useRef(new Map<string, { w: number; h: number }>());
  const [state, setState] = useState<StageState>("loading");

  // La scène se monte plus tard (chargement à la demande) : elle prend alors l'état du moment.
  const latest = useRef({ plan, view, ll, day, labels, selected, onPick, onHandle });
  useLayoutEffect(() => {
    latest.current = { plan, view, ll, day, labels, selected, onPick, onHandle };
  });

  useEffect(() => onState?.(state), [state, onState]);

  useEffect(() => {
    const root = frameRef.current;
    const host = hostRef.current;
    if (!root || !host) return;
    let released = false;
    let watcher: IntersectionObserver | null = null;
    let release = () => {};

    const place = (points: Projected[]) => {
      const weights = new Map(latest.current.labels.map((l) => [l.id, l.weight]));
      const kept = declutter(points.map((p) => ({ ...p, ...(sizes.current.get(p.id) ?? { w: 90, h: 22 }), weight: weights.get(p.id) ?? 0 })));
      for (const p of points) {
        const el = tagRefs.current.get(p.id);
        if (!el) continue;
        el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
        el.style.opacity = kept.has(p.id) ? "1" : "0";
      }
    };

    const boot = () => {
      // Le canevas est créé ici, pas par React : un contexte WebGL rendu au
      // démontage ne se rouvre pas sur le même élément.
      const canvas = document.createElement("canvas");
      canvas.className = "block h-full w-full";
      const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true });
      if (!gl) {
        setState("flat");
        return;
      }
      host.appendChild(canvas);
      let handle: SceneHandle | null = null;
      release = () => {
        latest.current.onHandle?.(null);
        handleRef.current = null;
        if (handle) handle.dispose();
        else gl.getExtension("WEBGL_lose_context")?.loseContext();
        canvas.remove();
      };
      import("./scene")
        .then(({ mountShelterScene }) => {
          if (released) return;
          const now = latest.current;
          handle = mountShelterScene({
            canvas,
            gl,
            root,
            plan: now.plan,
            view: now.view,
            ll: now.ll,
            day: now.day,
            calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
            onShow: () => setState("live"),
            onLost: () => setState("flat"),
            onPick: (code) => latest.current.onPick(code),
            onHover: () => {},
            onFrame: (points, heading) => {
              place(points);
              root.style.setProperty("--cap", `${heading}rad`);
            },
          });
          handleRef.current = handle;
          handle.setAnchors(now.labels.map(({ id, x, y, z }) => ({ id, x, y, z })));
          handle.select(now.selected, false);
          now.onHandle?.(handle);
        })
        // Module introuvable ou scène impossible à monter : le plan suffit.
        .catch(() => {
          release();
          release = () => {};
          if (!released) setState("flat");
        });
    };

    // On n'ouvre un contexte graphique que pour une maquette qui va être vue.
    watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        watcher?.disconnect();
        watcher = null;
        boot();
      },
      { rootMargin: "240px" },
    );
    watcher.observe(root);
    return () => {
      released = true;
      watcher?.disconnect();
      release();
    };
  }, []);

  useEffect(() => handleRef.current?.setPlan(plan), [plan]);
  useEffect(() => handleRef.current?.setView(view), [view]);
  useEffect(() => handleRef.current?.select(selected, false), [selected]);
  useEffect(() => {
    handleRef.current?.wheel(wheelAlways);
    handleRef.current?.touch(wheelAlways);
  }, [wheelAlways, state]);
  // Après le rendu des étiquettes : leur taille d'abord, leur place ensuite.
  useLayoutEffect(() => {
    sizes.current = new Map([...tagRefs.current].map(([id, el]) => [id, { w: el.offsetWidth, h: el.offsetHeight }]));
    handleRef.current?.setAnchors(labels.map(({ id, x, y, z }) => ({ id, x, y, z })));
  }, [labels]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const scene = handleRef.current;
    if (!scene || e.target !== e.currentTarget || e.altKey || e.metaKey || e.ctrlKey) return;
    const act: Record<string, () => void> = {
      ArrowLeft: () => scene.orbit(-TURN, 0),
      ArrowRight: () => scene.orbit(TURN, 0),
      ArrowUp: () => scene.orbit(0, TURN / 2),
      ArrowDown: () => scene.orbit(0, -TURN / 2),
      "+": () => scene.zoom(0.8),
      "=": () => scene.zoom(0.8),
      "-": () => scene.zoom(1.25),
      "0": () => scene.shot("overview"),
    };
    const go = act[e.key];
    if (!go) return;
    e.preventDefault();
    go();
  };

  const level = view.cut ?? 0;
  return (
    <div
      ref={frameRef}
      data-scene
      className={`relative isolate overflow-hidden bg-surface-2 ${className}`}
    >
      {/* Le plan d'abord : il tient la place, puis s'efface sous la maquette. */}
      <div className={`absolute inset-0 p-4 transition-opacity duration-300 ${state === "live" ? "pointer-events-none opacity-0" : "opacity-100"}`} aria-hidden={state === "live"}>
        <PlanSvg plan={plan} reading={view.reading} level={level} selected={selected} labels={state === "flat" ? labels : undefined} onPick={state === "flat" ? onPick : undefined} />
      </div>
      <div
        ref={hostRef}
        tabIndex={state === "live" ? 0 : -1}
        role="application"
        aria-label={description}
        onKeyDown={onKeyDown}
        onFocus={() => handleRef.current?.wheel(true)}
        onBlur={() => handleRef.current?.wheel(wheelAlways)}
        className={`absolute inset-0 transition-opacity duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--focus))] ${state === "live" ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      {/* Les étiquettes répètent ce que disent la description et l'inventaire : muettes pour un lecteur d'écran. */}
      <div aria-hidden dir="ltr" className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${state === "live" ? "opacity-100" : "opacity-0"}`}>
        {labels.map((l) => (
          <div
            key={l.id}
            ref={(el) => {
              if (el) tagRefs.current.set(l.id, el);
              else tagRefs.current.delete(l.id);
            }}
            className="absolute left-0 top-0 flex flex-col items-center opacity-0 transition-opacity duration-150"
          >
            <span
              dir="auto"
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md border bg-surface/95 px-1.5 py-0.5 text-[11px] font-medium leading-4 text-fg shadow-card ${l.missing ? "border-amber-500" : "border-line"}`}
            >
              {l.icon && <Icon path={l.icon} size={11} className={l.missing ? "text-amber-700 dark:text-amber-400" : "text-sec"} />}
              {l.text}
              {l.figure && <span dir="ltr" className="font-mono tabular-nums text-fg-2">{l.figure}</span>}
            </span>
            <span className={`h-2 w-px ${l.missing ? "bg-amber-500" : "bg-fg-3"}`} />
          </div>
        ))}
      </div>
      {state === "loading" && (
        <p role="status" className="absolute bottom-3 start-3 rounded-md border border-line bg-surface/95 px-2 py-1 text-xs text-fg-2">
          {loadingText}
        </p>
      )}
      {children}
    </div>
  );
}
