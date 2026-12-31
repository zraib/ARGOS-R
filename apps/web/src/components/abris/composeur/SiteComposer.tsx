"use client";

// ============================================================================
// IRIS — le configurateur d'un abri (ADR 0054)
//
// On compose le site sur son plan 2D : des composants qu'on glisse depuis la
// palette, qu'on déplace, tourne, allonge ; des bâtiments et des tentes sur un
// même terrain font un abri hybride. La vue 3D montre à tout moment ce qu'on
// vient de composer.
//
// Même dessin que les fenêtres d'ajout et de modification : au centre ce qu'on
// fait, à droite ce qu'on enregistre, la liste de ce qui manque, puis l'action.
// Ce qui ne peut pas exister sur le terrain (deux composants au même endroit)
// empêche d'enregistrer ; ce qui s'écarte d'un repère Sphère est un conseil.
//
// Ouvert depuis la fiche, il enregistre sur le serveur, qui en déduit le type
// et la capacité. Ouvert depuis « Ouvrir un abri », il rend le plan à la
// fenêtre, qui l'envoie avec le reste.
// ============================================================================

import { type KeyboardEvent, type ReactNode, useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useDict, useModules } from "@/lib/store";
import { failureOf, messageOf } from "@/lib/store/slices/roster";
import { registresFailure } from "@/components/registres/RegistresParts";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { ComposerPreview, FactList, Preflight, SIGNAL_TEXT, type PreflightItem } from "@/components/console";
import { ShelterStage, type StageLabel } from "@/components/abris/maquette/ShelterStage";
import { useMaquetteTexts } from "@/components/abris/maquette/texts";
import type { SceneView } from "@/components/abris/maquette/scene";
import type { PlanHandle } from "@/components/abris/plan/PlanSurface";
import {
  CROWDED_M2,
  LAYOUT_LIMITS,
  SITE_NORMS,
  TENT_GAP_M,
  addPart,
  boxOfParts,
  checkLayout,
  clearTrees,
  commit,
  duplicateParts,
  emptyLayout,
  fitSite,
  historyOf,
  isBlocking,
  layoutOf,
  layoutSizing,
  layoutTotals,
  moveParts,
  planShelter,
  redo,
  removeParts,
  resizeSite,
  rotateParts,
  setPartParam,
  undo,
  withLayout,
  type History,
  type LayoutDraft,
  type LayoutIssue,
  type PartType,
  type ShelterConfig,
  type ShelterLayout,
} from "@/lib/maquette";
import { useKindName } from "@/components/abris/TypologyFields";
import { ComposerPlan, type Draft } from "./ComposerPlan";
import { PartPalette } from "./PartPalette";
import { PartSettings, SiteSettings } from "./PartSettings";
import { usePartNames } from "./parts";

const TURN_LEFT = "M3 12a9 9 0 103.2-6.9 M3 3v6h6";
const UNDO = "M9 14L4 9l5-5 M4 9h10a6 6 0 010 12h-3";
const REDO = "M15 14l5-5-5-5 M20 9H10a6 6 0 000 12h3";
const MAGNET = "M5 4h4v8a3 3 0 006 0V4h4v8a7 7 0 01-14 0z M5 8h4 M15 8h4";
const LASSO = "M4 4h4 M12 4h4 M20 4v4 M20 12v4 M4 8v4 M4 16v4h4 M12 20h4 M20 20h.01";
const NONE: ReadonlySet<string> = new Set();
const VIEW: SceneView = { reading: "model", cut: null, hour: 10.5, people: true };
const ignore = () => {};

/** Le même plan, sans la signature : ce qui se compare et s'envoie. */
const bare = (l: ShelterLayout): LayoutDraft => ({ w: l.w, d: l.d, gateX: l.gateX, parts: l.parts });

function Tool({ label, icon, onClick, disabled, pressed, children }: { label: string; icon: string; onClick: () => void; disabled?: boolean; pressed?: boolean; children?: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={children ? undefined : label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors disabled:opacity-35 max-lg:h-11 max-lg:min-w-11 ${pressed ? "bg-sec/15 text-sec" : "text-fg-2 enabled:hover:bg-surface-3 enabled:hover:text-fg"}`}
    >
      <Icon path={icon} size={16} />
      {children}
    </button>
  );
}

export function SiteComposer({
  name,
  config,
  saved = null,
  shelterId,
  ll,
  onClose,
  onUse,
}: {
  /** Le nom de l'abri ; vide pour un abri qui s'ouvre. */
  name: string;
  /** La fiche, ou la saisie en cours : de quoi tirer l'implantation type, et qui héberger. */
  config: ShelterConfig;
  /** Le plan déjà enregistré, ou déjà composé dans la fenêtre d'ajout. */
  saved?: ShelterLayout | null;
  /** L'abri à enregistrer ; absent, le plan est rendu par `onUse`. */
  shelterId?: string;
  ll: readonly [number, number] | null;
  onClose: () => void;
  onUse?: (layout: LayoutDraft) => void;
}) {
  const t = useDict();
  const mo = useModules();
  const q = mo.composeur;
  const mq = mo.maquette;
  const { n } = useFormat();
  const kindName = useKindName();
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);

  // --- le plan et son histoire ---
  // La fiche se relit en arrière-plan : on compose à partir de ce qu'elle disait à l'ouverture.
  const [origin] = useState(() => ({ saved, typical: layoutOf(planShelter({ ...config, layout: null })) }));
  const [history, setHistory] = useState<History<LayoutDraft>>(() => historyOf(saved ? bare(saved) : (origin.typical ?? emptyLayout())));
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selection, setSelection] = useState<ReadonlySet<string>>(NONE);
  const layout = draft?.layout ?? history.now;
  const live = useRef({ history, selection });
  live.current = { history, selection };

  const [view, setView] = useState<"2d" | "3d">("2d");
  const [snap, setSnap] = useState(true);
  const [multi, setMulti] = useState(false);
  const [said, setSaid] = useState("");
  const [ask, setAsk] = useState<"quit" | "drop" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plan = useRef<PlanHandle | null>(null);

  const names = usePartNames(layout.parts);
  const calledNow = useRef(names);
  calledNow.current = names;
  const chosen = layout.parts.filter((p) => selection.has(p.id));
  const label = chosen.length === 1 ? (names.get(chosen[0].id) ?? "") : tpl(q.many, { n: n(chosen.length) });

  const apply = useCallback((next: LayoutDraft) => {
    setDraft(null);
    setError(null);
    setHistory((h) => commit(h, next));
  }, []);
  const step = (move: (h: History<LayoutDraft>) => History<LayoutDraft>) => {
    setDraft(null);
    setHistory((h) => move(h));
  };
  const choose = useCallback(
    (ids: ReadonlySet<string>) => {
      setSelection(ids);
      if (ids.size === 1) setSaid(tpl(q.a_selected, { name: calledNow.current.get([...ids][0]) ?? "" }));
    },
    [q],
  );
  const committed = useCallback(
    (moved: LayoutDraft) => {
      const next = clearTrees(moved, live.current.selection);
      const { history: before, selection: ids } = live.current;
      apply(next);
      const one = ids.size === 1 ? next.parts.find((p) => ids.has(p.id)) : undefined;
      if (!one) return;
      const name = calledNow.current.get(one.id) ?? "";
      if (before.now.parts.find((p) => p.id === one.id)?.rot !== one.rot) return setSaid(tpl(q.a_turned, { name, n: n(one.rot) }));
      const far = (v: number, plus: string, minus: string) => tpl(v < 0 ? minus : plus, { n: n(Math.abs(Math.round(v))) });
      setSaid(tpl(q.a_moved, { name, x: far(one.x, q.a_east, q.a_west), z: far(one.z, q.a_south, q.a_north) }));
    },
    [apply, q, n],
  );

  // --- gestes ---
  const refuse = (type: PartType) => setSaid(type === "pitch" ? q.one_pitch : tpl(q.full, { n: n(LAYOUT_LIMITS.parts) }));
  const add = (type: PartType) => {
    const made = addPart(history.now, type, plan.current?.middle() ?? { x: 0, z: 0 }, true);
    if (!made) return refuse(type);
    settle(made.layout, made.id);
    if (made.layout.w !== history.now.w) plan.current?.fit();
  };
  const settle = (next: LayoutDraft, id: string) => {
    apply(clearTrees(next, new Set([id])));
    setSelection(new Set([id]));
    setSaid(tpl(q.a_added, { name: q[`p_${next.parts.find((p) => p.id === id)?.type ?? "tents"}`] }));
  };
  const place = (type: PartType, clientX: number, clientY: number) => {
    const at = view === "2d" ? plan.current?.locate(clientX, clientY) : undefined;
    if (!at?.inside) return null;
    const grid = snap ? 1 : 0.1;
    return addPart(history.now, type, { x: Math.round(at.x / grid) * grid, z: Math.round(at.z / grid) * grid }, false);
  };
  const drag = {
    over: (type: PartType, x: number, y: number) => {
      const made = place(type, x, y);
      setDraft(made && { layout: made.layout, guides: [] });
      if (made) setSelection(new Set([made.id]));
      return made !== null;
    },
    drop: (type: PartType, x: number, y: number) => {
      // Lâché sur la vue 3D, le composant se pose tout seul : elle ne dit pas où l'on est au mètre près.
      if (view === "3d") return document.elementFromPoint(x, y)?.closest("[data-scene]") ? add(type) : undefined;
      const made = place(type, x, y);
      if (made) settle(made.layout, made.id);
      else setDraft(null);
    },
    cancel: () => setDraft(null),
  };
  const turn = (by: number) => {
    const next = rotateParts(history.now, selection, by);
    if (next === history.now) return;
    apply(next);
    const one = selection.size === 1 ? next.parts.find((p) => selection.has(p.id)) : undefined;
    if (one) setSaid(tpl(q.a_turned, { name: label, n: n(one.rot) }));
  };
  const remove = () => {
    if (chosen.length === 0) return;
    setSaid(tpl(q.a_removed, { name: label }));
    apply(removeParts(history.now, selection));
    setSelection(NONE);
  };
  const duplicate = () => {
    if (chosen.length === 0) return;
    const made = duplicateParts(history.now, selection);
    if (!made) return refuse(chosen[0].type);
    apply(made.layout);
    setSelection(new Set(made.ids));
    setSaid(tpl(q.a_added, { name: label }));
  };
  const nudge = (dx: number, dz: number) => committed(moveParts(history.now, selection, dx, dz));
  const restart = (next: LayoutDraft) => {
    apply(next);
    setSelection(NONE);
    plan.current?.fit();
  };

  /** Les touches de la feuille : elles règlent la sélection. */
  const onPlanKey = (e: KeyboardEvent<HTMLDivElement>): boolean => {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const far = e.shiftKey ? 5 : 1;
    const act: Record<string, () => void> = {
      ArrowLeft: () => nudge(-far, 0),
      ArrowRight: () => nudge(far, 0),
      ArrowUp: () => nudge(0, -far),
      ArrowDown: () => nudge(0, far),
      Delete: remove,
      Backspace: remove,
      r: () => turn(-15),
      R: () => turn(15),
      Escape: () => setSelection(NONE),
    };
    const go = act[e.key];
    if (!go || selection.size === 0) return false;
    go();
    return true;
  };
  /** Les raccourcis de toute la fenêtre, sauf pendant une saisie. */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.target as HTMLElement).closest("input, select, textarea")) return;
    const key = e.key.toLowerCase();
    const act: Record<string, () => void> = {
      z: () => step(e.shiftKey ? redo : undo),
      y: () => step(redo),
      d: duplicate,
      a: () => setSelection(new Set(layout.parts.map((p) => p.id))),
    };
    const go = act[key];
    if (!go) return;
    e.preventDefault();
    go();
  };

  // --- ce que le plan offre, et ce qui ne va pas ---
  const judged = useDeferredValue(layout);
  const totals = useMemo(() => layoutTotals(judged.parts), [judged.parts]);
  const need = useMemo(() => layoutSizing(totals), [totals]);
  const issues = useMemo(() => checkLayout(judged), [judged]);
  const { blocked, advised } = useMemo(
    () => ({ blocked: new Set(issues.filter(isBlocking).flatMap((i) => i.ids)), advised: new Set(issues.filter((i) => !isBlocking(i)).flatMap((i) => i.ids)) }),
    [issues],
  );
  const none = (kind: LayoutIssue["kind"]) => !issues.some((i) => i.kind === kind);
  const some = totals.beds > 0;
  const checks: PreflightItem[] = [
    { key: "places", label: q.c_places, ok: some },
    ...(config.occupants > 0 ? [{ key: "people", label: tpl(q.c_people, { n: n(config.occupants) }), ok: totals.beds >= config.occupants }] : []),
    { key: "overlap", label: q.c_overlap, ok: none("overlap") },
    { key: "inside", label: q.c_inside, ok: none("outside") },
    { key: "toilets", label: q.c_toilets, ok: some && totals.toilets >= need.toilets.full, optional: true },
    { key: "far", label: tpl(q.c_toilets_far, { n: n(SITE_NORMS.toiletMaxM) }), ok: some && none("far_toilet"), optional: true },
    { key: "water", label: q.c_water, ok: some && totals.taps >= need.taps.full && totals.waterM3 >= need.waterM3.full, optional: true },
    ...(totals.tents > 0 ? [{ key: "gap", label: tpl(q.c_gap, { n: n(TENT_GAP_M) }), ok: none("tent_gap"), optional: true }] : []),
    ...(totals.hardBeds > 0 ? [{ key: "area", label: tpl(q.c_area, { n: n(CROWDED_M2) }), ok: none("crowded"), optional: true }] : []),
  ];
  const tellIssue = (i: LayoutIssue): string => {
    const [a, b] = i.ids.map((id) => names.get(id) ?? id);
    switch (i.kind) {
      case "overlap":
        return tpl(q.i_overlap, { a, b });
      case "outside":
        return tpl(q.i_outside, { a });
      case "far_toilet":
        return i.m === null ? tpl(q.i_no_toilet, { a }) : tpl(q.i_far_toilet, { a, m: n(i.m) });
      case "tent_gap":
        return tpl(q.i_tent_gap, { a, b, m: n(i.m) });
      case "crowded":
        return tpl(q.i_crowded, { a, m: n(i.m2) });
    }
  };
  /** La première raison qui empêche d'enregistrer, écrite sous le bouton : la liste complète peut être plus bas. */
  const wrong = issues.find(isBlocking);
  const unmet = checks.find((c) => !c.ok && !c.optional);
  const stop: { text: string; ids?: readonly string[] } | null = wrong ? { text: tellIssue(wrong), ids: wrong.ids } : unmet ? { text: tpl(mo.console.compose.missing, { list: unmet.label.toLocaleLowerCase() }) } : null;
  const see = (ids: readonly string[]) => {
    setView("2d");
    const parts = layout.parts.filter((p) => ids.includes(p.id));
    const b = boxOfParts(parts);
    if (!b) return;
    choose(new Set(ids));
    plan.current?.centre((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, Math.max(b.x1 - b.x0, b.z1 - b.z0));
  };

  // --- enregistrer ---
  const changed = history.past.length > 0 && JSON.stringify(history.now) !== JSON.stringify(origin.saved ? bare(origin.saved) : origin.typical);
  const same = origin.saved !== null && !changed;
  const ready = checks.every((c) => c.ok || c.optional) && !same && draft === null;
  const leave = () => {
    if (busy) return;
    if (changed) return setAsk("quit");
    onClose();
  };
  const send = async (call: () => Promise<{ error?: unknown; response: Response }>, toast: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await call();
      if (res.error || !res.response.ok) {
        setError(registresFailure(failureOf(res.response.status), mo.registres, messageOf(res.error)));
        return;
      }
    } catch {
      setError(mo.registres.err_network);
      return;
    } finally {
      setBusy(false);
    }
    showToast(tpl(toast, { nom: name }));
    await loadDomain();
    onClose();
  };
  const save = () => {
    if (!ready || busy) return;
    if (!shelterId) {
      onUse?.(history.now);
      return onClose();
    }
    void send(() => api.saveShelterLayout(shelterId, { ...history.now, ...(origin.saved?.at ? { basedOn: origin.saved.at } : {}) }), q.saved);
  };
  const drop = () => {
    setAsk(null);
    if (shelterId) void send(() => api.removeShelterLayout(shelterId), q.dropped);
  };

  const kind = totals.kind ? kindName(totals.kind) : q.k_none;
  const row = (title: string, has: number, wants: number, show: (v: number) => string = n) => ({
    label: title,
    value: (
      <span className="flex flex-wrap items-baseline justify-end gap-x-2">
        <span>{show(has)}</span>
        <span className="text-[11px] font-normal text-fg-3">{tpl(q.t_need, { n: show(wants) })}</span>
      </span>
    ),
    signal: !some ? ("idle" as const) : has >= wants ? undefined : ("warn" as const),
  });
  const title = name ? tpl(q.title, { name }) : q.title_new;
  const full = layout.parts.length >= LAYOUT_LIMITS.parts;
  const disabled = useMemo(() => new Set<PartType>(layout.parts.some((p) => p.type === "pitch") ? ["pitch"] : []), [layout.parts]);

  return (
    <Modal open title={title} onClose={leave} size="full">
      <div onKeyDown={onKeyDown} className="flex min-h-full flex-col gap-3 lg:h-full lg:min-h-0">
        <p className="surtitre flex shrink-0 items-center gap-2">
          <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-sec" />
          {q.eyebrow}
        </p>
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[212px_minmax(0,1fr)_320px] lg:gap-4 xl:grid-cols-[224px_minmax(0,1fr)_344px]">
          <PartPalette onAdd={add} drag={drag} disabled={disabled} />

          {/* --- la feuille --- */}
          <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-line">
            <div role="toolbar" aria-label={q.tools} className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-line bg-surface px-2 py-1.5">
              <Segmented
                options={[
                  { value: "2d", label: mq.view_2d },
                  { value: "3d", label: mq.view_3d },
                ]}
                value={view}
                onChange={setView}
                label={mq.view}
              />
              <span aria-hidden className="mx-1 h-6 w-px bg-line max-sm:hidden" />
              <Tool label={q.undo} icon={UNDO} onClick={() => step(undo)} disabled={history.past.length === 0} />
              <Tool label={q.redo} icon={REDO} onClick={() => step(redo)} disabled={history.future.length === 0} />
              <span aria-hidden className="mx-1 h-6 w-px bg-line max-sm:hidden" />
              <Tool label={q.turn_left} icon={TURN_LEFT} onClick={() => turn(15)} disabled={chosen.length === 0} />
              <Tool label={q.turn_right} icon={UI_ICONS.refresh} onClick={() => turn(-15)} disabled={chosen.length === 0} />
              <Tool label={q.duplicate} icon={UI_ICONS.copy} onClick={duplicate} disabled={chosen.length === 0 || full} />
              <Tool label={q.remove} icon={UI_ICONS.trash} onClick={remove} disabled={chosen.length === 0} />
              <span aria-hidden className="mx-1 h-6 w-px bg-line max-sm:hidden" />
              <Tool label={q.snap_hint} icon={MAGNET} disabled={view === "3d"} pressed={snap} onClick={() => setSnap(!snap)}>
                <span className="max-sm:sr-only">{q.snap}</span>
              </Tool>
              <Tool label={q.multi} icon={LASSO} disabled={view === "3d"} pressed={multi} onClick={() => setMulti(!multi)} />
              <div className="ms-auto min-w-0 max-sm:flex-1 max-sm:basis-24">
                <select
                  aria-label={q.start}
                  className="input-champ min-w-0 py-1.5 text-base max-lg:min-h-[44px] max-sm:px-2 md:text-xs"
                  value=""
                  onChange={(e) => {
                    if (e.target.value === "typical" && origin.typical) restart(origin.typical);
                    if (e.target.value === "empty") restart(emptyLayout());
                  }}
                >
                  <option value="" disabled>
                    {q.start}…
                  </option>
                  <option value="typical" disabled={!origin.typical}>
                    {q.start_typical}
                  </option>
                  <option value="empty">{q.start_empty}</option>
                </select>
              </div>
            </div>
            <div className="relative min-h-0 flex-1 max-lg:h-[52dvh] max-lg:flex-none">
              <ComposerPlan
                layout={layout}
                guides={draft?.guides ?? []}
                selection={selection}
                blocked={blocked}
                advised={advised}
                snap={snap}
                multi={multi}
                names={names}
                onSelect={choose}
                onDraft={setDraft}
                onCommit={committed}
                onKey={onPlanKey}
                handleRef={plan}
                className="h-full w-full"
              />
              {view === "3d" && <BuiltSite config={config} layout={history.now} ll={ll} name={name} />}
            </div>
            <p className="border-t border-line bg-surface px-3 py-2 text-[11px] leading-snug text-fg-3 max-sm:hidden">{view === "2d" ? q.shortcuts : mq.keys}</p>
            {!origin.typical && !origin.saved && <p className="border-t border-line px-3 py-2 text-xs text-fg-2">{q.no_typical}</p>}
          </div>

          {/* --- ce qu'on règle, ce qu'on enregistre --- */}
          <aside className="flex min-h-0 min-w-0 flex-col gap-3">
            <div className="flex min-h-0 flex-col gap-3 lg:flex-1 lg:overflow-y-auto lg:pe-1.5 [&>*]:shrink-0">
              <section className="flex flex-col gap-3 rounded-xl border border-line p-3">
                <label className="flex flex-col gap-1.5">
                  <span className="surtitre">{q.pick}</span>
                  <select
                    className="input-champ text-base font-medium md:text-[13px]"
                    value={chosen.length === 1 ? chosen[0].id : chosen.length > 1 ? "many" : ""}
                    onChange={(e) => (e.target.value ? see([e.target.value]) : setSelection(NONE))}
                  >
                    <option value="">{q.site}</option>
                    {chosen.length > 1 && (
                      <option value="many" disabled>
                        {label}
                      </option>
                    )}
                    {layout.parts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {names.get(p.id)}
                      </option>
                    ))}
                  </select>
                </label>
                {chosen.length === 0 && <SiteSettings layout={layout} onChange={(patch) => apply(resizeSite(history.now, patch))} onFit={() => restart(fitSite(history.now))} />}
                {chosen.length === 1 && <PartSettings key={chosen[0].id} part={chosen[0]} onParam={(key, v) => apply(setPartParam(history.now, chosen[0].id, key, v))} />}
                {chosen.length > 1 && <p className="text-xs text-fg-2">{q.many_hint}</p>}
              </section>

              <ComposerPreview title={q.totals} hint={q.totals_hint}>
                <div className="rounded-xl border border-line bg-surface p-3 shadow-card">
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <p dir="auto" className="text-[13px] font-semibold text-fg">
                      {kind}
                    </p>
                    <p className="font-mono text-2xl font-semibold leading-none tabular-nums text-sec">
                      {n(totals.beds)}
                      <span className="ms-1.5 font-sans text-[11px] font-normal text-fg-3">{q.t_places}</span>
                    </p>
                  </div>
                  {totals.kind === "hybride" && (
                    <div className="mb-2.5">
                      {/* La part de chacun : le plein pour le dur, les rayures pour la toile. */}
                      <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-[3px]">
                        <span className="bg-fg-2" style={{ width: `${(100 * totals.hardBeds) / totals.beds}%` }} />
                        <span className="flex-1 bg-or-400 [background-image:repeating-linear-gradient(135deg,transparent_0_4px,rgb(0_0_0/.22)_4px_5.5px)]" />
                      </div>
                      <p className="mt-1 flex justify-between gap-3 text-[11px] tabular-nums text-fg-2">
                        <span>{`${n(totals.hardBeds)} ${q.t_hard}`}</span>
                        <span>{`${n(totals.beds - totals.hardBeds)} ${q.t_canvas}`}</span>
                      </p>
                    </div>
                  )}
                  <FactList facts={[row(q.t_toilets, totals.toilets, need.toilets.full), row(q.t_taps, totals.taps, need.taps.full), row(q.t_water, totals.waterM3, need.waterM3.full, (v) => tpl(mq.m3, { n: n(v) }))]} />
                </div>
              </ComposerPreview>

              <Preflight title={mo.console.compose.checks_save} items={checks} />

              {issues.length > 0 && (
                <section aria-labelledby="composeur-revoir" className="rounded-xl border border-line p-3">
                  <h3 id="composeur-revoir" className="surtitre">
                    {q.issues}
                  </h3>
                  <ul className="mt-1.5 flex flex-col">
                    {issues.slice(0, 8).map((i) => (
                      <li key={`${i.kind}${i.ids.join()}`}>
                        <button type="button" onClick={() => see(i.ids)} className="-mx-1.5 flex w-[calc(100%+0.75rem)] items-start gap-2 rounded-md px-1.5 py-1.5 text-start text-xs leading-snug text-fg hover:bg-surface-2 max-lg:min-h-[44px]">
                          <Icon path={isBlocking(i) ? UI_ICONS.alert : UI_ICONS.info} size={14} className={`mt-px shrink-0 ${SIGNAL_TEXT[isBlocking(i) ? "crit" : "warn"]}`} />
                          <span>{tellIssue(i)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {issues.length > 8 && <p className="text-[11px] text-fg-3">{tpl(q.i_more, { n: n(issues.length - 8) })}</p>}
                </section>
              )}
              {origin.saved && shelterId && (
                <button type="button" className="btn-discret justify-center px-2 py-1.5 text-xs max-lg:min-h-[44px]" onClick={() => setAsk("drop")} disabled={busy}>
                  <Icon path={UI_ICONS.refresh} size={13} />
                  {q.drop}
                </button>
              )}
            </div>

            <div className="flex shrink-0 flex-col gap-2 border-t border-line pt-3 lg:border-t-0 lg:pt-0">
              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium leading-snug text-red-700 dark:text-danger-400">
                  <Icon path={UI_ICONS.alert} size={15} className="mt-0.5 shrink-0" />
                  {error}
                </p>
              )}
              {ask ? (
                <div role="alertdialog" aria-label={ask === "quit" ? q.quit_ask : q.drop_ask} className="flex flex-col gap-2 rounded-xl border border-amber-500/60 p-3">
                  <p className="text-[13px] font-medium leading-snug text-fg">{ask === "quit" ? q.quit_ask : q.drop_ask}</p>
                  <button type="button" autoFocus className="btn-secondaire cible-tactile justify-center text-sm" onClick={() => setAsk(null)}>
                    {q.quit_no}
                  </button>
                  <button type="button" className="btn-danger cible-tactile justify-center text-sm" onClick={ask === "quit" ? onClose : drop}>
                    {ask === "quit" ? q.quit_yes : q.drop_yes}
                  </button>
                </div>
              ) : (
                <>
                  <button type="button" className="btn-primaire cible-tactile w-full justify-center text-sm" disabled={!ready || busy} aria-busy={busy} onClick={save}>
                    <Icon path={UI_ICONS.check} size={15} />
                    {shelterId ? q.save : q.use}
                  </button>
                  {same && <p className="text-center text-[11px] text-fg-3">{q.unchanged}</p>}
                  {!same && stop && (
                    <button type="button" className="flex items-start gap-2 rounded-md px-1 py-1 text-start text-xs leading-snug text-fg hover:bg-surface-2 disabled:hover:bg-transparent max-lg:min-h-[44px]" disabled={!stop.ids} onClick={() => stop.ids && see(stop.ids)}>
                      <Icon path={UI_ICONS.alert} size={14} className={`mt-px shrink-0 ${SIGNAL_TEXT.crit}`} />
                      {stop.text}
                    </button>
                  )}
                  <button type="button" className="btn-discret cible-tactile w-full justify-center text-sm" onClick={leave} disabled={busy}>
                    {t.cancel}
                  </button>
                </>
              )}
            </div>
          </aside>
        </div>
        <p role="status" aria-live="polite" className="sr-only">
          {said}
        </p>
      </div>
    </Modal>
  );
}

const NO_LABELS: StageLabel[] = [];
/** Le même site en trois dimensions, par-dessus la feuille. */
function BuiltSite({ config, layout, ll, name }: { config: ShelterConfig; layout: LayoutDraft; ll: readonly [number, number] | null; name: string }) {
  const q = useModules().maquette;
  const text = useMaquetteTexts();
  const [day] = useState(() => new Date());
  const site = useMemo(() => planShelter(withLayout(config, layout)), [config, layout]);
  const labels = useMemo(() => (site.capacity > 0 ? text.labels(site, VIEW) : NO_LABELS), [site, text]);
  return (
    <ShelterStage
      plan={site}
      view={VIEW}
      ll={ll}
      day={day}
      labels={labels}
      selected={null}
      onPick={ignore}
      description={tpl(q.aria, { name, summary: text.summary(site) })}
      loadingText={q.loading}
      wheelAlways
      className="!absolute inset-0"
    />
  );
}
