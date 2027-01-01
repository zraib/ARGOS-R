"use client";

import { useEffect, useState } from "react";
import { DraftPoints } from "@/components/drawing/DraftPoints";
import { RadiusField } from "@/components/drawing/RadiusField";
import { PanelBody, PanelFooter } from "@/components/map/parts/Panel";
import { TracingComposer } from "@/components/tracings/TracingComposer";
import { useTracingWords } from "@/components/tracings/useTracingWords";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { MAP_WELL } from "@/lib/map/overlay";
import { routeThrough } from "@/lib/map/routing";
import { useArgos, useModules } from "@/lib/store";
import { TRACING_LIMITS, addPoint, draftMeasure, draftProblem, removePoint, reshape, shapeBody, type TracingDraft } from "@/lib/tracings";

/** Le dessin en cours : ce qu'on attend de l'opérateur, les points posés, la mesure, puis la suite. */
export function TracingDraw({ draft, onDone }: { draft: TracingDraft; onDone?: () => void }) {
  const m = useModules();
  const c = m.traces;
  const d = c.draw;
  const w = useTracingWords();
  const failure = useCommandFailure();
  const setDraft = useArgos((s) => s.setTracingDraft);
  const act = useArgos((s) => s.tracingAct);
  const select = useArgos((s) => s.select);
  const eraseSketch = useArgos((s) => s.eraseSketch);
  const showToast = useArgos((s) => s.showToast);
  const old = useArgos((s) => s.tracingsBoard?.tracings.find((t) => t.id === draft.editing));
  const [naming, setNaming] = useState(false);
  const [direct, setDirect] = useState(false);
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

        {circle && <RadiusField value={draft.radiusM} min={TRACING_LIMITS.radiusMin} max={TRACING_LIMITS.radiusMax} onChange={(v) => setDraft((now) => now && { ...now, radiusM: v })} />}

        <DraftPoints pts={pts} many={many} onAdd={(ll) => setDraft((now) => now && addPoint(now, ll))} onRemove={(i) => setDraft((now) => now && removePoint(now, i))} />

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
            // Le croquis dont on est parti laisse la place au tracé, si ce compte peut l'effacer.
            const from = useArgos.getState().sketchesBoard?.sketches.find((x) => x.id === draft.sketch);
            if (from?.may.includes("erase")) void eraseSketch(from.id);
            stop();
            select("trace", t.id);
          }}
        />
      )}
    </>
  );
}
