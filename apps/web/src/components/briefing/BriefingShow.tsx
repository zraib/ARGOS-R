"use client";

// ============================================================================
// IRIS — le briefing présenté, plein écran (ADR 0091)
//
// Une page de garde, puis les six parties, écrites assez gros pour le fond de
// la salle. La situation et le concept ont la carte à côté d'eux. Le texte est
// figé à l'ouverture : il ne change pas pendant qu'on parle.
// ============================================================================

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { PART_ICONS } from "@/components/briefing/PartsView";
import type { BriefingDesk } from "@/components/briefing/useBriefingDesk";
import { MapFragment } from "@/components/operations/MapFragment";
import { Icon } from "@/components/ui/Icon";
import { PARTS, slidesOf, type Part } from "@/lib/briefing";
import { typeIcon } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import type { LngLat } from "@/lib/map/vue";
import { HREF } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import { useOpens } from "@/lib/useNavContext";

const LAYERS = ["incidents", "tracings"] as const;
const SHOWS = ["inc", "trace"] as const;
/** Les parties qui se lisent devant la carte. */
const MAPPED: readonly Part[] = ["situation", "concept"];
const STEP: Record<string, number> = { PageDown: 1, " ": 1, ArrowDown: 1, PageUp: -1, ArrowUp: -1 };

export function BriefingShow({ desk, onClose }: { desk: BriefingDesk; onClose: () => void }) {
  const b = useModules().briefing;
  const s = b.show;
  const f = useFormat();
  const incidentTypes = useArgos((x) => x.incidentTypes);
  const mapOpen = useOpens()(HREF.map);
  const { incident: i } = desk;
  const [held] = useState(() => ({ slides: slidesOf(desk.parts), title: desk.title, signature: desk.signature, banner: desk.banner, at: Date.now(), signed: !!desk.shown }));
  const [at, setAt] = useState(0);
  const total = held.slides.length + 1;
  const go = (n: number) => setAt(Math.min(total - 1, Math.max(0, n)));
  const slide = at > 0 ? held.slides[at - 1] : null;
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [lng, lat] = i.ll ?? [];
  const frame = useMemo<LngLat[]>(() => (lng === undefined || lat === undefined ? [] : [[lng, lat]]), [lng, lat]);

  // Le clavier est à la présentation ; en la quittant, il revient d'où l'on venait.
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => from?.focus?.();
  }, []);
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [at]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      return onClose();
    }
    if (e.key === "Tab") {
      const stops = [...(box.current?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], canvas[tabindex='0']") ?? [])].filter((x) => x.offsetParent !== null);
      const last = stops[stops.length - 1];
      const edge = e.shiftKey ? stops[0] : last;
      if (document.activeElement === edge || document.activeElement === box.current) {
        e.preventDefault();
        (e.shiftKey ? last : stops[0])?.focus();
      }
      return;
    }
    // Sur la carte, les flèches déplacent la carte ; sur un bouton, l'espace l'actionne.
    const on = e.target as HTMLElement;
    if (on.tagName === "CANVAS" || (e.key === " " && on.tagName === "BUTTON")) return;
    const rtl = document.documentElement.dir === "rtl";
    const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : STEP[e.key];
    if (step) go(at + step);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(total - 1);
    else return;
    e.preventDefault();
  };

  const mapped = !!slide && mapOpen && frame.length > 0 && MAPPED.includes(slide.part);
  const List = slide?.part === "next" ? "ol" : "ul";
  const nav = "flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-fg transition-colors hover:bg-surface-3 disabled:opacity-35";

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label={s.label}
      tabIndex={-1}
      onKeyDown={onKey}
      className="fixed inset-x-0 bottom-0 top-[var(--bandeau)] z-[48] flex flex-col bg-app text-fg outline-none"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-2.5 sm:px-8">
        {held.banner && <span className="rounded-md bg-amber-500/20 px-2 py-1 text-xs font-bold text-amber-900 dark:text-amber-300">{held.banner}</span>}
        <p className="min-w-0 flex-1 truncate text-sm text-fg-2">
          <span className="font-semibold text-fg">{held.title}</span> · <span className="font-mono text-xs">{i.id}</span> · <bdi>{i.titre}</bdi>
        </p>
        <span className="text-xs text-fg-3 max-lg:hidden">{s.help}</span>
        <button type="button" onClick={onClose} aria-label={s.close} title={s.close} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg">
          <Icon path={UI_ICONS.close} size={18} strokeWidth={2} />
        </button>
      </header>

      <div ref={body} className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
        {slide === null ? (
          <div className="mx-auto flex min-h-full max-w-[1100px] flex-col justify-center gap-6 px-6 py-10 sm:px-12">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sec/10 text-sec">
              <Icon path={typeIcon(i.type, incidentTypes)} size={34} />
            </span>
            <div>
              <p className="text-[clamp(16px,1.4vw,22px)] font-medium text-fg-2">{held.title}</p>
              <h2 dir="auto" className="mt-2 text-balance break-words text-[clamp(28px,4.2vw,60px)] font-semibold leading-[1.08] tracking-tight [text-align:match-parent]">{i.titre}</h2>
              <p className="mt-3 text-[clamp(16px,1.4vw,22px)] text-fg-2">{i.region}</p>
            </div>
            <p className="text-[clamp(14px,1.1vw,18px)] text-fg-2">{held.signed ? held.signature : `${held.signature} · ${f.dateTime(held.at)}`}</p>
          </div>
        ) : (
          <div className={`mx-auto grid min-h-full gap-8 px-6 py-8 sm:px-12 sm:py-10 ${mapped ? "max-w-[1720px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : "max-w-[1240px]"}`}>
            <div className="flex min-w-0 flex-col justify-center">
              <h2 className="flex items-center gap-4 text-[clamp(24px,2.8vw,44px)] font-semibold leading-tight tracking-tight">
                <Icon path={PART_ICONS[slide.part]} size={34} className="shrink-0 text-sec max-sm:h-6 max-sm:w-6" />
                {slide.from > 0 ? tpl(s.cont, { title: b.parts[slide.part] }) : b.parts[slide.part]}
              </h2>
              <List
                start={slide.part === "next" ? slide.from + 1 : undefined}
                className={`mt-6 flex flex-col gap-[0.65em] leading-snug sm:mt-8 ${mapped ? "text-[clamp(17px,1.5vw,28px)]" : "text-[clamp(18px,1.9vw,34px)]"} ${slide.part === "next" ? "list-decimal ps-[1.6em] marker:font-semibold marker:text-sec" : "list-disc ps-[1.1em] marker:text-sec"}`}
              >
                {slide.lines.map((x, k) => (
                  <li key={k} className="ps-1"><span dir="auto" className="block break-words [text-align:match-parent]">{x}</span></li>
                ))}
              </List>
            </div>
            {mapped && <MapFragment label={s.map} frame={frame} layers={LAYERS} shows={SHOWS} onOpen={onClose} className="min-h-[300px] lg:min-h-[420px]" />}
          </div>
        )}
      </div>

      <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5 sm:px-8">
        <nav aria-label={s.parts} className="flex min-w-0 flex-1 gap-1.5 max-md:hidden">
          {PARTS.map((k) => {
            const first = held.slides.findIndex((x) => x.part === k);
            const here = slide?.part === k;
            return (
              <button
                key={k}
                type="button"
                disabled={first < 0}
                aria-current={here ? "step" : undefined}
                onClick={() => go(first + 1)}
                className={`min-w-0 flex-1 truncate border-t-[3px] px-1 pb-1 pt-1.5 text-start text-xs transition-colors disabled:opacity-40 ${here ? "border-sec font-semibold text-fg" : "border-line text-fg-3 hover:border-line-strong hover:text-fg"}`}
              >
                {b.parts[k]}
              </button>
            );
          })}
        </nav>
        <span className="text-sm tabular-nums text-fg-2 max-md:flex-1">{tpl(s.page, { n: f.n(at + 1), total: f.n(total) })}</span>
        <div className="flex gap-2">
          <button type="button" className={nav} disabled={at === 0} onClick={() => go(at - 1)} aria-label={s.prev}>
            <Icon path={UI_ICONS.chevronRight} size={18} strokeWidth={2} className="rotate-180 rtl:rotate-0" />
          </button>
          <button type="button" className={nav} disabled={at === total - 1} onClick={() => go(at + 1)}>
            {s.next}
            <Icon path={UI_ICONS.chevronRight} size={18} strokeWidth={2} className="rtl:rotate-180" />
          </button>
        </div>
      </footer>
    </div>,
    document.body,
  );
}
