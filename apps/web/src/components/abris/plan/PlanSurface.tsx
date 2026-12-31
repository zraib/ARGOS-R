"use client";

// ============================================================================
// IRIS — la table à dessin d'un plan d'abri (ADR 0054)
//
// Une surface en mètres qu'on déplace et qu'on agrandit : terrain, clôture et
// portail, quadrillage, cotes, nord, échelle graphique. La fiche d'un abri y
// lit son plan, le configurateur y compose le sien.
//
// Un doigt ou la souris déplace, deux doigts ou la molette agrandissent. Qui
// l'emploie peut prendre la main sur un glissement (`gesture`) : saisir un
// composant plutôt que la feuille. Dans une page qui défile, la molette seule
// défile ; elle agrandit avec Ctrl, ou une fois le plan actif.
// ============================================================================

import { type KeyboardEvent, type PointerEvent, type ReactNode, type Ref, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { clamp, gridStep, scaleBar } from "@/lib/maquette";
import { tierOf, type Tier } from "./PlanInk";

export interface PlanPoint {
  x: number;
  z: number;
}
/** Un glissement pris en main : déplacer un composant, tirer une poignée. */
export interface PlanGesture {
  move: (p: PlanPoint, e: PointerEvent) => void;
  end: (p: PlanPoint) => void;
  cancel: () => void;
}
/** Ce que le dessin doit savoir de la vue. */
export interface PlanView {
  /** Pixels par mètre. */
  k: number;
  tier: Tier;
  /** Ce qu'on voit, en mètres. */
  box: { x0: number; x1: number; z0: number; z1: number };
}
export interface PlanHandle {
  fit: () => void;
  zoom: (factor: number) => void;
  centre: (x: number, z: number, span: number) => void;
  /** Un point de l'écran, en mètres, et s'il tombe sur la feuille. */
  locate: (clientX: number, clientY: number) => PlanPoint & { inside: boolean };
  middle: () => PlanPoint;
  svg: () => SVGSVGElement | null;
}

const ZOOM_IN = "M12 5v14 M5 12h14";
const ZOOM_OUT = "M5 12h14";
/** Marge autour du terrain, pour les cotes et le portail, en pixels. */
const MARGIN = 46;

function SheetButton({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid h-9 w-9 place-items-center text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg max-lg:h-11 max-lg:w-11">
      <Icon path={icon} size={16} />
    </button>
  );
}

export function PlanSurface({
  site,
  gateX,
  description,
  gesture,
  onTap,
  onHover,
  onKey,
  own = false,
  handleRef,
  className = "",
  children,
  over,
}: {
  site: { w: number; d: number };
  gateX: number;
  /** Ce que montre le plan, en toutes lettres. */
  description: string;
  /** Appui sur la feuille : rend de quoi suivre le glissement, ou rien pour déplacer la feuille. */
  gesture?: (p: PlanPoint, e: PointerEvent, k: number) => PlanGesture | null;
  onTap?: (p: PlanPoint, e: PointerEvent, k: number) => void;
  /** Rend le curseur à montrer. */
  onHover?: (p: PlanPoint, k: number) => string | null;
  /** Rend `true` quand la touche est prise. */
  onKey?: (e: KeyboardEvent<HTMLDivElement>) => boolean;
  /** Rien d'autre ne défile autour : la molette et le doigt sont au plan. */
  own?: boolean;
  handleRef?: Ref<PlanHandle>;
  className?: string;
  children: (view: PlanView) => ReactNode;
  /** Ce qui se pose par-dessus la feuille. */
  over?: ReactNode;
}) {
  const q = useModules().maquette;
  const { n } = useFormat();
  const sheet = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  /** `null` : le terrain entier, cadré à chaque changement de taille. */
  const [held, setHeld] = useState<{ cx: number; cz: number; k: number } | null>(null);
  const [active, setActive] = useState(false);

  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const fitted = useMemo(() => {
    const k = Math.max(0.2, Math.min((size.w - 2 * MARGIN) / site.w, (size.h - 2 * MARGIN) / site.d));
    return { cx: 0, cz: 0, k };
  }, [size, site.w, site.d]);
  const view = held ?? fitted;
  const now = useRef({ view, fitted, size, site });
  now.current = { view, fitted, size, site };

  const put = useCallback((v: { cx: number; cz: number; k: number }) => {
    const { site: s, fitted: f } = now.current;
    const k = clamp(v.k, f.k * 0.5, 80);
    // Le terrain ne se perd jamais de vue.
    const next = { k, cx: clamp(v.cx, -s.w / 2, s.w / 2), cz: clamp(v.cz, -s.d / 2, s.d / 2) };
    now.current.view = next;
    setHeld(next);
  }, []);
  const locate = useCallback((clientX: number, clientY: number) => {
    const b = sheet.current?.getBoundingClientRect();
    const { view: v } = now.current;
    if (!b) return { x: 0, z: 0, inside: false };
    return {
      x: v.cx + (clientX - b.left - b.width / 2) / v.k,
      z: v.cz + (clientY - b.top - b.height / 2) / v.k,
      inside: clientX >= b.left && clientX <= b.right && clientY >= b.top && clientY <= b.bottom,
    };
  }, []);
  /** Agrandit sans que le point visé bouge sous le doigt ou le curseur. */
  const zoomAt = useCallback(
    (factor: number, clientX: number, clientY: number) => {
      const p = locate(clientX, clientY);
      const { view: v, fitted: f } = now.current;
      const k = clamp(v.k * factor, f.k * 0.5, 80);
      const r = v.k / k;
      put({ k, cx: p.x + (v.cx - p.x) * r, cz: p.z + (v.cz - p.z) * r });
    },
    [locate, put],
  );
  const zoomMiddle = useCallback((factor: number) => put({ ...now.current.view, k: now.current.view.k * factor }), [put]);
  const fit = useCallback(() => setHeld(null), []);

  useImperativeHandle(
    handleRef,
    () => ({
      fit,
      zoom: zoomMiddle,
      centre: (x, z, span) => put({ cx: x, cz: z, k: Math.max(now.current.view.k, Math.min(now.current.size.w, now.current.size.h) / Math.max(12, span * 2.2)) }),
      locate,
      middle: () => ({ x: now.current.view.cx, z: now.current.view.cz }),
      svg: () => svg.current,
    }),
    [fit, zoomMiddle, put, locate],
  );

  // La molette : écoutée à la main, React ne permet pas d'arrêter le défilement de la page.
  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!own && !active && !e.ctrlKey) return;
      e.preventDefault();
      const lines = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 240 : 1;
      zoomAt(Math.exp(-clamp(e.deltaY * lines, -240, 240) * (e.ctrlKey ? 0.008 : 0.0022)), e.clientX, e.clientY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [own, active, zoomAt]);

  // --- pointeurs ---
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef<{ gesture: PlanGesture | null; x: number; y: number; moved: boolean; pinched: boolean } | null>(null);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button > 1) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pointers.current.size > 1) {
      // Un deuxième doigt : on agrandit, et ce que le premier avait saisi revient à sa place.
      press.current?.gesture?.cancel();
      press.current = { gesture: null, x: e.clientX, y: e.clientY, moved: true, pinched: true };
      return;
    }
    // Le bouton du milieu déplace toujours la feuille.
    const taken = e.button === 1 ? null : (gesture?.(locate(e.clientX, e.clientY), e, now.current.view.k) ?? null);
    press.current = { gesture: taken, x: e.clientX, y: e.clientY, moved: false, pinched: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const last = pointers.current.get(e.pointerId);
    if (!last) {
      if (e.pointerType !== "touch") e.currentTarget.style.cursor = onHover?.(locate(e.clientX, e.clientY), now.current.view.k) ?? "grab";
      return;
    }
    const at = { x: e.clientX, y: e.clientY };
    if (pointers.current.size > 1) {
      const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
      if (!other) return;
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(at.x - other.x, at.y - other.y);
      pointers.current.set(e.pointerId, at);
      const { view: v } = now.current;
      put({ ...v, cx: v.cx - (at.x - last.x) / 2 / v.k, cz: v.cz - (at.y - last.y) / 2 / v.k });
      if (before > 0) zoomAt(after / before, (at.x + other.x) / 2, (at.y + other.y) / 2);
      return;
    }
    const p = press.current;
    if (!p || p.pinched) return;
    if (!p.moved && Math.hypot(at.x - p.x, at.y - p.y) < (e.pointerType === "mouse" ? 3 : 8)) return;
    p.moved = true;
    pointers.current.set(e.pointerId, at);
    if (p.gesture) return p.gesture.move(locate(at.x, at.y), e);
    e.currentTarget.style.cursor = "grabbing";
    const { view: v } = now.current;
    put({ ...v, cx: v.cx - (at.x - last.x) / v.k, cz: v.cz - (at.y - last.y) / v.k });
  };
  const release = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const p = press.current;
    if (!p) return;
    if (pointers.current.size > 0) return;
    press.current = null;
    if (p.pinched) return;
    const point = locate(e.clientX, e.clientY);
    if (cancelled) p.gesture?.cancel();
    else if (p.moved) p.gesture?.end(point);
    else {
      p.gesture?.cancel();
      onTap?.(point, e, now.current.view.k);
    }
    e.currentTarget.style.cursor = (e.pointerType !== "touch" && onHover?.(point, now.current.view.k)) || "grab";
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (onKey?.(e)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const v = now.current.view;
    const step = 60 / v.k;
    const act: Record<string, () => void> = {
      ArrowLeft: () => put({ ...v, cx: v.cx - step }),
      ArrowRight: () => put({ ...v, cx: v.cx + step }),
      ArrowUp: () => put({ ...v, cz: v.cz - step }),
      ArrowDown: () => put({ ...v, cz: v.cz + step }),
      "+": () => zoomMiddle(1.3),
      "=": () => zoomMiddle(1.3),
      "-": () => zoomMiddle(1 / 1.3),
      "0": fit,
    };
    const go = act[e.key];
    if (!go) return;
    e.preventDefault();
    go();
  };

  const { k, cx, cz } = view;
  const [W, H] = [size.w / k, size.h / k];
  const px = 1 / k;
  const [hw, hd] = [site.w / 2, site.d / 2];
  const step = gridStep(k);
  const grid = useMemo(() => {
    const lines = (every: number) => {
      let d = "";
      for (let x = Math.ceil(-hw / every) * every; x <= hw; x += every) d += `M${x} ${-hd}V${hd}`;
      for (let z = Math.ceil(-hd / every) * every; z <= hd; z += every) d += `M${-hw} ${z}H${hw}`;
      return d;
    };
    return { fine: lines(step), bold: lines(step * 5) };
  }, [hw, hd, step]);
  const bar = scaleBar(k);
  const ready = size.w > 0 && size.h > 0;
  const tier = tierOf(k);
  const dims = 11 * px;
  const text = "fill-fg-2 stroke-surface-2 font-mono font-medium [paint-order:stroke] [stroke-linejoin:round]";

  return (
    <div className={`relative isolate overflow-hidden bg-surface-2 ${className}`}>
      <div
        ref={sheet}
        dir="ltr"
        tabIndex={0}
        role="application"
        aria-label={description}
        data-plan
        onKeyDown={onKeyDown}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => release(e, false)}
        onPointerCancel={(e) => release(e, true)}
        // Dans une page, un doigt vertical la fait défiler tant qu'on voit tout le terrain.
        style={{ touchAction: own || (held && held.k > fitted.k * 1.05) ? "none" : "pan-y", cursor: "grab" }}
        className="absolute inset-0 select-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--focus))]"
      >
        {ready && (
          <svg ref={svg} aria-hidden width={size.w} height={size.h} viewBox={`${cx - W / 2} ${cz - H / 2} ${W} ${H}`} className="block">
            {/* L'accès, du portail vers le sud. */}
            <rect x={gateX - 2.5} y={hd} width={5} height={30 * px} className="fill-line-strong/70" />
            <rect x={-hw} y={-hd} width={site.w} height={site.d} className="fill-surface" />
            <path d={grid.fine} vectorEffect="non-scaling-stroke" className="fill-none stroke-line/60 [stroke-width:0.6]" />
            <path d={grid.bold} vectorEffect="non-scaling-stroke" className="fill-none stroke-line [stroke-width:1]" />
            {children({ k, tier, box: { x0: cx - W / 2, x1: cx + W / 2, z0: cz - H / 2, z1: cz + H / 2 } })}
            {/* La clôture, ouverte au portail. */}
            <path d={`M${gateX + 3} ${hd}H${hw}V${-hd}H${-hw}V${hd}H${gateX - 3}`} vectorEffect="non-scaling-stroke" className="fill-none stroke-fg-2 [stroke-dasharray:7_3] [stroke-width:1.4]" />
            {[-3, 3].map((s) => (
              <circle key={s} cx={gateX + s} cy={hd} r={3 * px} className="fill-fg-2" />
            ))}
            <text x={gateX} y={hd + 42 * px} fontSize={dims} strokeWidth={3 * px} textAnchor="middle" className={`${text} font-sans [unicode-bidi:plaintext]`}>
              {q.gate}
            </text>
            {/* Les cotes du terrain. */}
            <path
              d={`M${-hw} ${-hd - 16 * px}H${hw}M${-hw} ${-hd - 21 * px}v${10 * px}M${hw} ${-hd - 21 * px}v${10 * px}M${-hw - 16 * px} ${-hd}V${hd}M${-hw - 21 * px} ${-hd}h${10 * px}M${-hw - 21 * px} ${hd}h${10 * px}`}
              vectorEffect="non-scaling-stroke"
              className="fill-none stroke-fg-3 [stroke-width:1]"
            />
            <text x={0} y={-hd - 22 * px} fontSize={dims} strokeWidth={4 * px} textAnchor="middle" className={text}>
              {tpl(q.m, { n: n(site.w) })}
            </text>
            <text transform={`translate(${-hw - 22 * px} 0) rotate(-90)`} fontSize={dims} strokeWidth={4 * px} textAnchor="middle" className={text}>
              {tpl(q.m, { n: n(site.d) })}
            </text>
          </svg>
        )}
      </div>
      <div className="absolute end-3 top-3 flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface/95 shadow-card">
        <SheetButton label={q.zoom_in} icon={ZOOM_IN} onClick={() => zoomMiddle(1.4)} />
        <SheetButton label={q.zoom_out} icon={ZOOM_OUT} onClick={() => zoomMiddle(1 / 1.4)} />
        <SheetButton label={q.fit} icon={UI_ICONS.expand} onClick={fit} />
      </div>
      <div dir="ltr" className="pointer-events-none absolute bottom-2.5 start-3 flex items-end gap-3 rounded-md bg-surface-2/85 px-1.5 py-1 text-[11px] text-fg-2">
        <span role="img" aria-label={q.north} className="flex flex-col items-center leading-none">
          <svg viewBox="0 0 12 18" width={12} height={18} aria-hidden>
            <path d="M6 1l4 15-4-3-4 3z" className="fill-fg-2" />
          </svg>
          <span aria-hidden className="mt-0.5 font-semibold">N</span>
        </span>
        <span className="flex flex-col gap-1">
          <span dir="auto" className="font-mono tabular-nums leading-none">{tpl(q.m, { n: n(bar.metres) })}</span>
          <span aria-hidden className="h-1.5 border border-t-0 border-fg-2" style={{ width: bar.px }} />
        </span>
      </div>
      {over}
    </div>
  );
}
