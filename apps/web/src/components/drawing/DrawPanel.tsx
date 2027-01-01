"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PinIcon } from "@/components/map/PinIcon";
import { PanelBody, PanelSection } from "@/components/map/parts/Panel";
import { SketchForm } from "@/components/sketches/SketchForm";
import { SketchRow } from "@/components/sketches/SketchRow";
import { TracingDraw } from "@/components/tracings/TracingDraw";
import { TracingRow } from "@/components/tracings/TracingRow";
import { TracingSymbol } from "@/components/tracings/TracingSymbol";
import { Icon } from "@/components/ui/Icon";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { SKETCH_COLOR } from "@/lib/map/palette";
import { MAP_WELL } from "@/lib/map/overlay";
import { SKETCH_GLYPH } from "@/lib/map/pins";
import { SKETCH_TOOLS, newSketch, type SketchView } from "@/lib/sketches";
import { useArgos, useModules } from "@/lib/store";
import { RULES_OF, TRACING_KINDS, newDraft, sortTracings, type TracingView } from "@/lib/tracings";

/**
 * L'outil « Dessiner » de la carte. En haut, ce qui commande : un périmètre,
 * un barrage, un itinéraire, pour qui en a le droit ; toute l'opération en est
 * prévenue. Dessous, le croquis libre, que chacun garde ou montre. Puis tout ce
 * qui est dessiné, rangé par opération.
 *
 * Tant que le panneau est ouvert, un clic sur la carte sert le dessin.
 */
export function DrawPanel({ incidentId, onDone }: { /** L'opération d'où l'on vient. */ incidentId?: string; onDone?: () => void }) {
  const m = useModules();
  const c = m.croquis;
  const f = useFormat();
  const tracings = useArgos((s) => s.tracingsBoard);
  const sketches = useArgos((s) => s.sketchesBoard);
  const failed = useArgos((s) => s.tracingsFailed);
  const tracing = useArgos((s) => s.tracingDraft);
  const sketch = useArgos((s) => s.sketchDraft);
  const setTracing = useArgos((s) => s.setTracingDraft);
  const setSketch = useArgos((s) => s.setSketchDraft);
  const habits = useArgos((s) => s.sketchHabits);
  const setArmed = useArgos((s) => s.setTracingArmed);
  const incidents = useArgos((s) => s.incidents);
  const select = useArgos((s) => s.select);
  const clearSelection = useArgos((s) => s.clearSelection);
  const [showLifted, setShowLifted] = useState(false);

  useEffect(() => {
    setArmed(true);
    return () => setArmed(false);
  }, [setArmed]);

  if (sketch) return <SketchForm key={sketch.editing ?? "new"} draft={sketch} onDone={onDone} />;
  if (tracing) return <TracingDraw draft={tracing} onDone={onDone} />;

  const all = tracings?.tracings ?? [];
  const lifted = sortTracings(all.filter((t) => t.state === "lifted"));
  const groups = grouped(all.filter((t) => t.state !== "lifted"), sketches?.sketches ?? [], incidentId);
  const commands = (tracings?.drawsFor.length ?? 0) > 0;
  const draws = sketches?.draws ?? false;
  const tile = "flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-1 py-2 text-center text-[12.5px] font-semibold leading-tight text-fg transition-colors hover:border-accent hover:bg-surface-3";
  const row = (t: TracingView) => (
    <li key={t.id}>
      <TracingRow tracing={t} all={all} onOpen={() => select("trace", t.id)} className="min-h-11 px-2.5 py-2" />
    </li>
  );

  return (
    <PanelBody>
      {commands && (
        <Palette title={c.official} hint={c.official_hint}>
          <div className="grid grid-cols-3 gap-2">
            {TRACING_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  clearSelection();
                  setTracing(newDraft(k, incidentId));
                }}
                className={tile}
              >
                <TracingSymbol kind={k} rule={RULES_OF[k][0]} />
                {m.traces.kinds[k]}
              </button>
            ))}
          </div>
        </Palette>
      )}
      {draws && (
        <Palette title={c.sketch} hint={c.sketch_hint}>
          <div className="grid grid-cols-4 gap-2">
            {SKETCH_TOOLS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  clearSelection();
                  setSketch(newSketch(k, { ...habits, ...(incidentId ? { incidentId } : {}) }));
                }}
                className={tile}
              >
                <PinIcon spec={{ shape: "round", color: SKETCH_COLOR[habits.color], glyph: SKETCH_GLYPH[k], size: 24 }} size={22} />
                {c.tools[k]}
              </button>
            ))}
          </div>
        </Palette>
      )}

      {groups.length === 0 ? (
        <p className="text-fg-2">{failed && !tracings ? m.traces.panel.failed : commands || draws ? c.none : c.none_read}</p>
      ) : (
        groups.map((g) => {
          const title = incidents.find((i) => i.id === g.incidentId)?.titre;
          return (
            <PanelSection
              key={g.incidentId}
              title={
                g.incidentId === "" ? (
                  c.loose
                ) : (
                  <>
                    <bdi className="font-mono">{g.incidentId}</bdi>
                    {title && (
                      <>
                        {" · "}
                        <bdi>{title}</bdi>
                      </>
                    )}
                  </>
                )
              }
            >
              <ul className={`divide-y divide-line overflow-hidden ${MAP_WELL}`}>
                {g.tracings.map(row)}
                {g.sketches.map((s) => (
                  <li key={s.id}>
                    <SketchRow sketch={s} onOpen={() => select("sketch", s.id)} />
                  </li>
                ))}
              </ul>
            </PanelSection>
          );
        })
      )}

      {lifted.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowLifted((v) => !v)} aria-expanded={showLifted} className="flex min-h-11 w-full items-center gap-1.5 rounded-md text-start text-[12.5px] font-medium text-fg-2 hover:text-fg lg:min-h-8">
            <Icon path={UI_ICONS.caretDown} size={11} strokeWidth={2.4} className={`transition-transform motion-reduce:transition-none ${showLifted ? "" : "-rotate-90 rtl:rotate-90"}`} />
            {tpl(m.traces.panel.lifted, { n: f.n(lifted.length) })}
          </button>
          {showLifted && <ul className={`mt-1 divide-y divide-line overflow-hidden ${MAP_WELL}`}>{lifted.map(row)}</ul>}
        </section>
      )}
    </PanelBody>
  );
}

function Palette({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <PanelSection title={title}>
      <p className="-mt-1 text-[12.5px] leading-snug text-fg-2">{hint}</p>
      {children}
    </PanelSection>
  );
}

/** Ce qui est dessiné, par opération : celle d'où l'on vient d'abord, puis les plus fournies en consignes, et à la fin ce qui n'en concerne aucune. */
function grouped(tracings: readonly TracingView[], sketches: readonly SketchView[], first?: string) {
  const ids = [...new Set([...sortTracings(tracings).map((t) => t.incidentId), ...sketches.map((s) => s.incidentId ?? "")])];
  const rank = (id: string) => (id === "" ? 2 : id === first ? 0 : 1);
  return ids
    .sort((a, b) => rank(a) - rank(b))
    .map((incidentId) => ({ incidentId, tracings: sortTracings(tracings.filter((t) => t.incidentId === incidentId)), sketches: sketches.filter((s) => (s.incidentId ?? "") === incidentId) }));
}
