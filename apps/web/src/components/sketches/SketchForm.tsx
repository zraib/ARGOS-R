"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DraftPoints } from "@/components/drawing/DraftPoints";
import { RadiusField } from "@/components/drawing/RadiusField";
import { PanelBody, PanelFooter } from "@/components/map/parts/Panel";
import { lbl } from "@/components/map/parts/simui";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { useSketchWords } from "@/components/sketches/useSketchWords";
import { useTracingWords } from "@/components/tracings/useTracingWords";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { isActiveIncident } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { SKETCH_COLOR } from "@/lib/map/palette";
import { metresAcrossView, type LngLat } from "@/lib/map/vue";
import { SKETCH_AUDIENCES, SKETCH_COLORS, SKETCH_LIMITS, addSketchPoint, isStroke, removeSketchPoint, shapeOfDraft, sketchBody, sketchMeasure, sketchProblem, withRadius, type SketchDraft } from "@/lib/sketches";
import { useArgos, useModules } from "@/lib/store";
import { useAccountSide } from "@/lib/useAccountSide";

/**
 * Le croquis en cours : on dessine sur la carte pendant qu'on le nomme. Rien
 * n'attend une seconde fenêtre : enregistré, on revient à la palette avec la
 * même couleur et les mêmes lecteurs, pour dessiner le suivant.
 */
export function SketchForm({ draft, onDone }: { draft: SketchDraft; onDone?: () => void }) {
  const m = useModules();
  const c = m.croquis;
  const d = m.traces.draw;
  const w = useSketchWords();
  const { measure: say } = useTracingWords();
  const failure = useCommandFailure();
  const uid = useId();
  const setDraft = useArgos((s) => s.setSketchDraft);
  const act = useArgos((s) => s.sketchAct);
  const select = useArgos((s) => s.select);
  const showToast = useArgos((s) => s.showToast);
  const incidents = useArgos((s) => s.incidents);
  const old = useArgos((s) => s.sketchesBoard?.sketches.find((x) => x.id === draft.editing));
  const own = useAccountSide();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);

  const { kind, pts } = draft;
  const change = (part: Partial<SketchDraft>) => setDraft((now) => now && { ...now, ...part });
  const problem = sketchProblem(draft);
  const measure = say(sketchMeasure(shapeOfDraft(draft)));
  const stroke = isStroke(draft);
  const text = kind === "text";
  const side = old?.side ?? own;
  // Posé sur la carte, le texte s'écrit tout de suite.
  const placed = text && pts.length > 0;
  useEffect(() => {
    if (placed) nameRef.current?.focus({ preventScroll: true });
  }, [placed]);

  const stop = () => {
    setDraft(null);
    onDone?.();
  };
  const save = async () => {
    if (problem || busy) return;
    setBusy(true);
    setError(null);
    const body = sketchBody(draft);
    const id = draft.editing;
    const res = await act(() => (id ? api.editSketch(id, body) : api.drawSketch({ kind, ...body })));
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    showToast(tpl(id ? c.done.saved : c.done.drawn, { name: w.name(res.data) }));
    stop();
    if (id) select("sketch", id);
  };

  // Une opération close depuis reste proposée : on ne change pas le croquis sans le dire.
  const open = incidents.filter((i) => isActiveIncident(i) || i.id === draft.incidentId);
  return (
    <>
      <PanelBody>
        <div>
          <h3 dir="auto" className="text-[14px] font-semibold text-fg [text-align:match-parent]">{old ? tpl(c.edit, { name: w.name(old) }) : c.new[draft.free ? "free" : kind]}</h3>
          <p className="mt-0.5 leading-snug text-fg-2">{stroke && pts.length > 0 ? c.drawn : c.how[draft.free ? "free" : kind]} {!stroke && pts.length > 0 && d.adjust}</p>
          {stroke && pts.length > 0 && (
            <button type="button" className="btn-secondaire mt-2 min-h-11 text-[13px] lg:min-h-9" onClick={() => change({ pts: [], free: true })}>{c.redo}</button>
          )}
        </div>

        <label className="block">
          <span className={`mb-1 block ${lbl}`}>{text ? c.text : c.name}</span>
          <input
            ref={nameRef}
            dir="auto"
            className={`${MAP_FIELD} w-full`}
            value={draft.label}
            maxLength={SKETCH_LIMITS.label}
            placeholder={text ? c.text_ph : c.name_ph}
            autoComplete="off"
            onChange={(e) => change({ label: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save();
            }}
          />
        </label>

        <fieldset>
          <legend className={`mb-1 ${lbl}`}>{c.color}</legend>
          <div className="flex gap-1">
            {SKETCH_COLORS.map((k) => {
              const on = draft.color === k;
              return (
                <button key={k} type="button" aria-pressed={on} aria-label={c.colors[k]} title={c.colors[k]} onClick={() => change({ color: k })} className="flex h-11 w-11 items-center justify-center rounded-full lg:h-9 lg:w-9">
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-surface ${on ? "ring-2 ring-fg" : "ring-1 ring-line-strong"}`} style={{ background: SKETCH_COLOR[k] }}>
                    {on && <Icon path={UI_ICONS.check} size={14} strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {kind === "circle" && <RadiusField value={draft.radiusM} min={SKETCH_LIMITS.radiusMin} max={SKETCH_LIMITS.radiusMax} onChange={(v) => setDraft((now) => now && withRadius(now, v))} />}

        <div className="grid gap-3">
          <label className="block">
            <span className={`mb-1 block ${lbl}`}>{c.incident}</span>
            <select className={`${MAP_FIELD} w-full`} value={draft.incidentId} onChange={(e) => change({ incidentId: e.target.value })}>
              <option value="">{c.no_incident}</option>
              {open.map((i) => (
                <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
              ))}
            </select>
          </label>
          <div>
            <span id={`${uid}-who`} className={`mb-1 block ${lbl}`}>{c.readers}</span>
            <div role="group" aria-labelledby={`${uid}-who`} className="grid grid-cols-3 overflow-hidden rounded-lg border border-line-strong">
              {SKETCH_AUDIENCES.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={draft.audience === a}
                  onClick={() => change({ audience: a })}
                  className={`min-h-11 px-1 text-[12.5px] font-semibold leading-tight transition-colors focus-visible:-outline-offset-2 lg:min-h-9 ${draft.audience === a ? "bg-accent-fill/20 text-accent shadow-[inset_0_-2px_0_rgb(var(--accent))]" : "text-fg-2 hover:bg-surface-3 hover:text-fg"}`}
                >
                  {w.audience(a, side)}
                </button>
              ))}
            </div>
            {draft.incidentId !== "" && draft.audience !== "me" && <p className="mt-1 text-[12px] leading-snug text-fg-3">{c.readers_incident}</p>}
          </div>
          <label className="block">
            <span className={`mb-1 block ${lbl}`}>{c.note}</span>
            <textarea dir="auto" rows={2} className="input-champ w-full px-3 py-2 text-base lg:text-[13px]" value={draft.note} maxLength={SKETCH_LIMITS.note} onChange={(e) => change({ note: e.target.value })} />
          </label>
        </div>

        {!stroke && (
          <DraftPoints
            pts={pts}
            many={kind === "line" || kind === "arrow" || kind === "zone"}
            onAdd={(ll: LngLat) => setDraft((now) => now && addSketchPoint(now, ll, metresAcrossView()))}
            onRemove={(i) => setDraft((now) => now && removeSketchPoint(now, i))}
          />
        )}
        {measure && (
          <dl className={`flex items-baseline justify-between gap-3 px-2.5 py-1.5 ${MAP_WELL}`}>
            <dt className="text-fg-2">{kind === "zone" || kind === "circle" ? d.surface : d.length}</dt>
            <dd className="font-semibold tabular-nums text-fg">{measure}</dd>
          </dl>
        )}
        {problem && pts.length > 0 && <p className="text-[12.5px] text-fg-3">{problem === "text" ? c.missing_text : c.missing[kind]}</p>}
        {error && <p role="alert" className="text-[12.5px] font-medium text-red-700 dark:text-danger-400">{error}</p>}
      </PanelBody>
      <PanelFooter>
        <button type="button" className="btn-discret min-h-11 text-[13px] lg:min-h-9" onClick={stop} disabled={busy}>{d.cancel}</button>
        <button type="button" className="btn-primaire min-h-11 flex-1 justify-center text-[13px] lg:min-h-9" onClick={() => void save()} disabled={problem !== null || busy} aria-busy={busy}>{c.save}</button>
      </PanelFooter>
    </>
  );
}
