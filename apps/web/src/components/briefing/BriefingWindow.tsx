"use client";

// ============================================================================
// IRIS — le briefing dans une fenêtre flottante (ADR 0091)
//
// On le lit en regardant la carte : la fenêtre se déplace par sa barre, se
// redimensionne par son coin, se replie, et laisse vivre l'écran autour d'elle.
// Au doigt, c'est une feuille au bas de l'écran. Sa place est gardée.
// ============================================================================

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { DeskWindows } from "@/components/briefing/DeskWindows";
import { PartsView } from "@/components/briefing/PartsView";
import { LIVE, useBriefingDesk } from "@/components/briefing/useBriefingDesk";
import { VersionHead } from "@/components/briefing/VersionHead";
import { mosaicOrder } from "@/components/incidents/incidentView";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { isActiveIncident } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { MAP_SURFACE } from "@/lib/map/overlay";
import { briefingHref, HREF } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";

const KEY = "iris_briefing_window";
const WIDTH = 440;
const BAR = 48;

interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** La barre de titre reste toujours à portée de souris, même sur un écran plus petit que la veille. */
function inView(p: Place): Place {
  const [vw, vh] = [window.innerWidth, window.innerHeight];
  const w = Math.min(Math.max(p.w, 320), vw - 16);
  const h = Math.min(Math.max(p.h, 220), vh - 16);
  return { w, h, x: Math.min(Math.max(p.x, 120 - w), vw - 120), y: Math.min(Math.max(p.y, 8), vh - BAR) };
}

function firstPlace(): Place {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null") as Place | null;
    if (p && [p.x, p.y, p.w, p.h].every(Number.isFinite)) return inView(p);
  } catch {
    // Place illisible : celle de départ.
  }
  const rtl = document.documentElement.dir === "rtl";
  // À côté des boutons de la carte, du côté que la recherche et les fiches laissent libre.
  return inView({ x: rtl ? 72 : window.innerWidth - WIDTH - 72, y: 124, w: WIDTH, h: Math.round(window.innerHeight * 0.62) });
}

const keep = (p: Place) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Place non gardée : sans conséquence.
  }
};

export function BriefingWindow() {
  const id = useArgos((s) => s.briefingFor);
  const open = useArgos((s) => s.openBriefing);
  const incident = useArgos((s) => (id ? s.incidents.find((i) => i.id === id) : undefined));
  const may = useCan("logbook:view");
  const here = usePathname();
  if (!incident || !may || here === HREF.briefing) return null;
  return <Floating key={incident.id} incident={incident} onClose={() => open(null)} />;
}

function Floating({ incident: i, onClose }: { incident: Incident; onClose: () => void }) {
  const m = useModules();
  const b = m.briefing;
  const f = useFormat();
  const desk = useBriefingDesk(i);
  const incidents = useArgos((s) => s.incidents);
  const open = useArgos((s) => s.openBriefing);
  const list = useMemo(() => incidents.filter((x) => isActiveIncident(x) || x.id === i.id).sort(mosaicOrder), [incidents, i.id]);
  const [place, setPlace] = useState<Place>(firstPlace);
  const [folded, setFolded] = useState(false);
  const box = useRef<HTMLElement>(null);
  const grip = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    const fit = () => setPlace((p) => inView(p));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  /** La taille que le coin vient de donner : le navigateur la pose sur l'élément, on la reprend. */
  const sized = (p: Place): Place => (box.current && !folded && window.innerWidth >= 1024 ? { ...p, w: box.current.offsetWidth, h: box.current.offsetHeight } : p);
  const settle = (next: (p: Place) => Place) =>
    setPlace((p) => {
      const q = inView(next(sized(p)));
      keep(q);
      return q;
    });
  const down = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || window.innerWidth < 1024 || (e.target as HTMLElement).closest("button, select, a")) return;
    grip.current = { dx: e.clientX - place.x, dy: e.clientY - place.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const g = grip.current;
    if (g) setPlace((p) => inView({ ...sized(p), x: e.clientX - g.dx, y: e.clientY - g.dy }));
  };
  const up = () => {
    grip.current = null;
    settle((p) => p);
  };
  const nudge = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.shiftKey ? 40 : 10;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    settle((p) => ({ ...p, x: p.x + d[0], y: p.y + d[1] }));
  };

  const icon = "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg focus-visible:-outline-offset-2 lg:h-9 lg:w-9";
  const pick = "h-9 min-w-0 rounded-lg border border-line bg-surface px-2 text-[13px] text-fg max-lg:h-11 max-lg:text-base";
  // Les fenêtres qu'un geste ouvre sont à côté, non dedans : Échap y ferme la leur, pas celle-ci.
  return (
    <>
    <section
      ref={box}
      role="dialog"
      aria-label={tpl(b.window.title, { name: i.titre })}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        e.stopPropagation();
        onClose();
      }}
      onPointerUp={() => !grip.current && settle((p) => p)}
      style={{ left: place.x, top: place.y, width: place.w, ...(folded ? {} : { height: place.h }) }}
      className={`fixed z-[45] flex flex-col overflow-hidden rounded-2xl text-fg outline-none max-lg:!inset-x-0 max-lg:!bottom-0 max-lg:!top-auto max-lg:!w-full max-lg:rounded-b-none ${folded ? "max-lg:!h-auto" : "max-lg:!h-[56dvh] lg:resize"} ${MAP_SURFACE}`}
    >
      <header onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="flex min-h-[48px] shrink-0 touch-none select-none items-center gap-1.5 border-b border-line ps-1.5 pe-1.5 lg:cursor-move">
        <button type="button" onKeyDown={nudge} aria-label={b.window.move} title={b.window.move} className={`${icon} cursor-move max-lg:hidden`}>
          <Icon path={UI_ICONS.easel} size={17} className="text-sec" />
        </button>
        <label className="min-w-0 flex-1 max-lg:ps-2">
          <span className="sr-only">{b.view.operation}</span>
          <select value={i.id} onChange={(e) => open(e.target.value)} className="h-9 w-full min-w-0 cursor-pointer truncate rounded-lg bg-transparent px-1 text-sm font-semibold text-fg hover:bg-surface-3 max-lg:h-11 max-lg:text-base">
            {list.map((x) => <option key={x.id} value={x.id}>{x.titre}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => setFolded(!folded)} aria-expanded={!folded} aria-label={folded ? b.window.unfold : b.window.fold} title={folded ? b.window.unfold : b.window.fold} className={icon}>
          <Icon path={UI_ICONS.chevronDown} size={17} strokeWidth={2} className={folded ? "rotate-180" : ""} />
        </button>
        <button type="button" onClick={onClose} aria-label={b.window.close} title={b.window.close} className={icon}>
          <Icon path={UI_ICONS.close} size={16} strokeWidth={2} />
        </button>
      </header>
      {!folded && (
        <>
          <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
            <select aria-label={b.window.version} value={desk.shown?.id ?? LIVE} onChange={(e) => desk.pick(e.target.value)} className={`${pick} flex-1`}>
              <option value={LIVE}>{b.view.live}</option>
              {desk.signed.map((x) => <option key={x.id} value={x.id}>{`${desk.nameOf(x)} · ${f.when(x.at)}${x.withdrawn ? ` · ${b.view.withdrawn}` : ""}`}</option>)}
            </select>
            <button type="button" disabled={!desk.ready} className="btn-secondaire cible-tactile shrink-0 text-[13px]" onClick={() => desk.setOpen({ kind: "show" })}>
              <Icon path={UI_ICONS.easel} size={14} />
              {b.view.show}
            </button>
          </div>
          <div aria-busy={!desk.ready} tabIndex={0} className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:-outline-offset-2">
            {desk.ready ? (
              <>
                <VersionHead desk={desk} dense />
                <PartsView parts={desk.parts} dense />
              </>
            ) : (
              <p role="status" className="py-10 text-center text-[13px] text-fg-3">{b.view.loading}</p>
            )}
          </div>
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2">
            <ScreenLink href={briefingHref(i.id, desk.shown?.id)} className="btn-discret cible-tactile text-[13px]">
              <Icon path={UI_ICONS.expand} size={14} />
              {b.view.open_screen}
            </ScreenLink>
            {desk.writes && (
              <button type="button" disabled={!desk.live.ready} className="btn-primaire cible-tactile text-[13px]" onClick={() => desk.setOpen({ kind: "sign" })}>
                <Icon path={UI_ICONS.edit} size={14} />
                {b.view.sign}
              </button>
            )}
          </footer>
        </>
      )}
    </section>
    <DeskWindows desk={desk} />
    </>
  );
}
