"use client";

import { useEffect, useId, useState } from "react";
import { PanelBody, PanelFooter, PanelSection } from "@/components/map/parts/Panel";
import { lbl } from "@/components/map/parts/simui";
import { TracingComposer } from "@/components/tracings/TracingComposer";
import { useTracingWords } from "@/components/tracings/useTracingWords";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { routeThrough } from "@/lib/map/routing";
import { coordText, currentMapCenter } from "@/lib/map/vue";
import { useArgos, useModules } from "@/lib/store";
import { TRACING_LIMITS, addPoint, draftMeasure, draftProblem, readPoint, removePoint, reshape, shapeBody, type TracingDraft } from "@/lib/tracings";

/** Le dessin en cours : ce qu'on attend de l'opérateur, les points posés, la mesure, puis la suite. */
export function TracingDraw({ draft, onDone }: { draft: TracingDraft; onDone?: () => void }) {
  const m = useModules();
  const c = m.traces;
  const d = c.draw;
  const w = useTracingWords();
  const failure = useCommandFailure();
  const uid = useId();
  const setDraft = useArgos((s) => s.setTracingDraft);
  const act = useArgos((s) => s.tracingAct);
  const select = useArgos((s) => s.select);
  const showToast = useArgos((s) => s.showToast);
  const old = useArgos((s) => s.tracingsBoard?.tracings.find((t) => t.id === draft.editing));
  const [naming, setNaming] = useState(false);
  const [direct, setDirect] = useState(false);
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { kind, pts, line } = draft;
  // L'itinéraire suit la route dès que deux points sont posés ; sans réponse du moteur, il reste à vol d'oiseau.
  useEffect(() => {
    if (kind !== "route" || pts.length < 2 || line) return;
    let stale = false;
    void routeThrough(pts).then((r) => {
      if (stale) return;
      setDirect(!r.road);
      if (r.road) setDraft((now) => (now && now.pts === pts ? { ...now, line: r.coords } : now));
    });
    return () => {
      stale = true;
    };
  }, [kind, pts, line, setDraft]);

  const problem = draftProblem(draft);
  const measure = draftMeasure(draft);
  const circle = kind === "perimeter" && draft.shape === "circle";
  const many = kind === "route" || (kind === "perimeter" && !circle);
  const how = kind === "perimeter" ? d.how[draft.shape] : d.how[kind];

  const add = (raw: string) => {
    const at = readPoint(raw);
    setBad(!at);
    if (!at) return;
    setDraft((now) => now && addPoint(now, at));
    setTyped("");
  };
  const stop = () => {
    setDraft(null);
    onDone?.();
  };
  const save = async () => {
    if (!draft.editing) return setNaming(true);
    setBusy(true);
    setError(null);
    const id = draft.editing;
    const res = await act(() => api.editTracing(id, shapeBody(draft)));
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    showToast(tpl(c.done.saved, { name: res.data.name }));
    stop();
    select("trace", id);
  };

  const small = "flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-semibold text-fg transition-colors hover:bg-surface-3 disabled:opacity-40 lg:min-h-8";
  return (
    <>
      <PanelBody>
        <div>
          <h3 dir="auto" className="text-[14px] font-semibold text-fg [text-align:match-parent]">{old ? tpl(d.edit, { name: old.name }) : d.new[kind]}</h3>
          <p className="mt-0.5 leading-snug text-fg-2">
            {how} {pts.length > 0 && d.adjust}
          </p>
        </div>

        {kind === "perimeter" && (
          <div role="group" aria-label={d.shape} className="grid grid-cols-2 overflow-hidden rounded-lg border border-line-strong">
            {(["circle", "outline"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={draft.shape === s}
                onClick={() => setDraft((now) => now && reshape(now, s))}
                className={`min-h-11 text-[13px] font-semibold transition-colors focus-visible:-outline-offset-2 lg:min-h-8 ${draft.shape === s ? "bg-accent-fill/20 text-accent shadow-[inset_0_-2px_0_rgb(var(--accent))]" : "text-fg-2 hover:bg-surface-3 hover:text-fg"}`}
              >
                {d[s]}
              </button>
            ))}
          </div>
        )}

        {circle && <Radius value={draft.radiusM} onChange={(v) => setDraft((now) => now && { ...now, radiusM: v })} />}

        <PanelSection
          title={many ? d.points : undefined}
          action={
            many && pts.length > 0 ? (
              <button type="button" className="text-[12px] font-medium text-accent hover:underline max-lg:min-h-11" onClick={() => setDraft((now) => now && removePoint(now, now.pts.length - 1))}>
                {d.undo}
              </button>
            ) : undefined
          }
        >
          {pts.length > 0 && (
            <ol className={`max-h-[30vh] divide-y divide-line overflow-y-auto overscroll-contain ${MAP_WELL}`}>
              {pts.map((p, i) => (
                <li key={`${i}-${p[0]}-${p[1]}`} className="flex items-center gap-2 ps-2.5">
                  {many && <span className="w-5 shrink-0 font-semibold tabular-nums text-accent">{i + 1}</span>}
                  <span dir="ltr" className="min-w-0 flex-1 truncate py-1.5 font-mono text-[12px] tabular-nums text-fg rtl:text-right">{coordText(p[1])}, {coordText(p[0])}</span>
                  <button
                    type="button"
                    onClick={() => setDraft((now) => now && removePoint(now, i))}
                    aria-label={tpl(d.remove, { n: i + 1 })}
                    title={tpl(d.remove, { n: i + 1 })}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-danger-500/10 hover:text-red-700 dark:hover:text-danger-400 lg:h-8 lg:w-8"
                  >
                    <Icon path={UI_ICONS.close} size={12} strokeWidth={2.4} />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {/* Un point donné par radio s'écrit ; au clavier, le centre de la vue en pose un aussi. */}
          <div>
            <label htmlFor={`${uid}-ll`} className={`mb-1 block ${lbl}`}>{d.coords}</label>
            <div className="flex gap-1.5">
              <input
                id={`${uid}-ll`}
                dir="ltr"
                className={`${MAP_FIELD} min-w-0 flex-1 font-mono`}
                value={typed}
                placeholder={d.coords_ph}
                autoComplete="off"
                aria-invalid={bad || undefined}
                aria-describedby={bad ? `${uid}-bad` : undefined}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setBad(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") add(typed);
                }}
              />
              <button type="button" className={small} disabled={typed.trim() === ""} onClick={() => add(typed)}>{d.coords_add}</button>
              <button type="button" className={`${small} px-3`} aria-label={d.center} title={d.center} onClick={() => setDraft((now) => now && addPoint(now, currentMapCenter()))}>
                <Icon path={UI_ICONS.target} size={15} />
              </button>
            </div>
            {bad && <p id={`${uid}-bad`} role="alert" className="mt-1 text-[12px] text-red-700 dark:text-danger-400">{d.coords_bad}</p>}
          </div>
        </PanelSection>

        {(measure.km !== undefined || measure.areaKm2 !== undefined) && (
          <dl className={`divide-y divide-line ${MAP_WELL}`}>
            <div className="flex items-baseline justify-between gap-3 px-2.5 py-1.5">
              <dt className="text-fg-2">{measure.km !== undefined ? d.length : d.surface}</dt>
              <dd className="font-semibold tabular-nums text-fg">{w.measure(measure)}</dd>
            </div>
            {kind === "route" && (line || direct) && <div className="px-2.5 py-1.5 text-[12px] leading-snug text-fg-2">{line ? d.by_road : d.straight}</div>}
          </dl>
        )}
        {problem && (pts.length > 0 || problem === "crossing") && (
          <p role={problem === "crossing" ? "alert" : undefined} className={`text-[12.5px] ${problem === "crossing" ? "text-red-700 dark:text-danger-400" : "text-fg-3"}`}>{d.problem[problem]}</p>
        )}
        {error && <p role="alert" className="text-[12.5px] font-medium text-red-700 dark:text-danger-400">{error}</p>}
      </PanelBody>
      <PanelFooter>
        <button type="button" className="btn-discret min-h-11 text-[13px] lg:min-h-9" onClick={stop} disabled={busy}>{d.cancel}</button>
        <button type="button" className="btn-primaire min-h-11 flex-1 justify-center text-[13px] lg:min-h-9" onClick={() => void save()} disabled={problem !== null || busy} aria-busy={busy}>
          {draft.editing ? d.save : d.next}
        </button>
      </PanelFooter>
      {naming && (
        <TracingComposer
          draft={draft}
          onClose={() => setNaming(false)}
          onSaved={(t) => {
            stop();
            select("trace", t.id);
          }}
        />
      )}
    </>
  );
}

const RADII = [100, 250, 500, 1000, 2000, 5000] as const;

/** Le rayon d'un cercle : on l'écrit, on prend une valeur courante, ou l'on tire son bord sur la carte. */
function Radius({ value, onChange }: { value: number; onChange: (m: number) => void }) {
  const d = useModules().traces.draw;
  const w = useTracingWords();
  const m = useModules().carte;
  const [typed, setTyped] = useState<string | null>(null);
  const commit = () => {
    const v = Math.round(Number(typed));
    if (typed !== null && Number.isFinite(v) && v > 0) onChange(Math.min(TRACING_LIMITS.radiusMax, Math.max(TRACING_LIMITS.radiusMin, v)));
    setTyped(null);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex items-center justify-between gap-2">
        <span className={lbl}>{d.radius}</span>
        <span className="flex items-center gap-1.5">
          <input
            type="number"
            inputMode="numeric"
            min={TRACING_LIMITS.radiusMin}
            max={TRACING_LIMITS.radiusMax}
            value={typed ?? value}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
            }}
            className="input-champ h-11 w-28 px-2 py-0 text-end font-mono text-base tabular-nums lg:h-8 lg:w-24 lg:text-[13px]"
          />
          <span className="w-5 text-[12px] text-fg-3">{d.unit_m}</span>
        </span>
      </label>
      <div className="flex flex-wrap gap-1">
        {RADII.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={value === r}
            onClick={() => onChange(r)}
            className={`min-h-11 flex-1 whitespace-nowrap rounded-md border px-1.5 text-[12px] tabular-nums transition-colors lg:min-h-7 ${value === r ? "border-accent/60 bg-accent-fill/20 text-accent" : "border-line-strong text-fg-2 hover:bg-surface-3 hover:text-fg"}`}
          >
            {r < 1000 ? tpl(m.val_m, { v: r }) : w.km(r / 1000)}
          </button>
        ))}
      </div>
    </div>
  );
}
