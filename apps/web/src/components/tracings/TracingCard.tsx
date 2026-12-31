"use client";

import { useState } from "react";
import { TracingActModal, type TracingGesture } from "@/components/tracings/TracingActModal";
import { TracingComposer } from "@/components/tracings/TracingComposer";
import { useTracingWords } from "@/components/tracings/useTracingWords";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { MAP_WELL } from "@/lib/map/overlay";
import { useArgos, useModules } from "@/lib/store";
import { convoysOn } from "@/lib/transport";
import { draftOf, obstaclesOf, routesCutBy, within, type TracingAct, type TracingView } from "@/lib/tracings";

const useTracing = (id: string) => useArgos((s) => s.tracingsBoard?.tracings.find((t) => t.id === id));

/** Sous la fiche d'un tracé : ce qui le coupe, ce qu'il renferme, et par qui il est passé. */
export function TracingCard({ id }: { id: string }) {
  const c = useModules().traces;
  const w = useTracingWords();
  const { when } = useFormat();
  const t = useTracing(id);
  const all = useArgos((s) => s.tracingsBoard?.tracings);
  const movements = useArgos((s) => s.movements);
  if (!t || !all) return null;
  const convoys = convoysOn(t.id, movements).map((v) => v.label);
  const cut = t.state === "lifted" ? [] : obstaclesOf(t, all);
  const routes = routesCutBy(t, all);
  return (
    <>
      {t.unit?.gone && <Warning>{tpl(c.card.holder_gone, { name: t.unit.name ?? c.card.holder_hidden })}</Warning>}
      {cut.length > 0 && <Warning>{tpl(c.card.blocked, { names: w.names(cut) })}</Warning>}
      {routes.length > 0 && <Warning>{tpl(c.card.blocks, { names: w.names(routes) })}</Warning>}
      {convoys.length > 0 && (t.kind === "route" ? <p className="text-fg-2">{tpl(c.card.convoys, { names: convoys.join(", ") })}</p> : <Warning>{tpl(c.card.convoys_stopped, { names: convoys.join(", ") })}</Warning>)}
      {t.note && <p dir="auto" className="leading-relaxed text-fg-2 [text-align:match-parent]">{t.note}</p>}
      {t.kind === "perimeter" && t.state !== "lifted" && <Inside tracing={t} />}
      <div>
        <h3 className="surtitre mb-1.5">{c.card.history}</h3>
        <ol className={`divide-y divide-line ${MAP_WELL}`}>
          {[...t.steps].reverse().map((s, i) => (
            <li key={`${s.at}-${i}`} className="px-2.5 py-1.5">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-semibold text-fg">{c.card.steps[s.step]}</span>
                <span className="shrink-0 text-[12px] tabular-nums text-fg-3">{when(s.at)}</span>
              </span>
              <span className="block text-[12px] text-fg-2"><bdi>{s.byName}</bdi></span>
              {s.note && <span dir="auto" className="block text-[12px] leading-snug text-fg-2 [text-align:match-parent]">{s.note}</span>}
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[12.5px] font-medium leading-snug text-amber-800 dark:text-amber-400">{children}</p>;
}

/** Ce que le périmètre renferme, parmi ce que ce compte voit : ce qu'il faut garder, prévenir ou évacuer. */
function Inside({ tracing: t }: { tracing: TracingView }) {
  const c = useModules().traces.card;
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const fields = useArgos((s) => s.fieldHosps);
  const shelters = useArgos((s) => s.shelters);
  const morgues = useArgos((s) => s.morgues);
  const names = (list: readonly { nom: string; ll?: readonly number[] | null }[]) => list.filter((x) => Array.isArray(x.ll) && within(t, [x.ll[0], x.ll[1]])).map((x) => x.nom);
  const groups = [
    { label: c.inside_units, names: names(units) },
    { label: c.inside_hospitals, names: [...names(hospitals), ...names(fields)] },
    { label: c.inside_shelters, names: names(shelters) },
    { label: c.inside_morgues, names: names(morgues) },
  ].filter((g) => g.names.length > 0);
  return (
    <div>
      <h3 className="surtitre mb-1.5">{c.inside}</h3>
      {groups.length === 0 ? (
        <p className="text-fg-3">{c.inside_none}</p>
      ) : (
        <dl className={`divide-y divide-line ${MAP_WELL}`}>
          {groups.map((g) => (
            <div key={g.label} className="px-2.5 py-1.5">
              <dt className="text-[12px] text-fg-3">{g.label}</dt>
              <dd className="font-medium leading-snug text-fg"><bdi>{g.names.join(", ")}</bdi></dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Les gestes que le serveur ouvre à ce compte sur ce tracé, en pied de fiche. */
export function TracingGestures({ id }: { id: string }) {
  const c = useModules().traces;
  const t = useTracing(id);
  const setDraft = useArgos((s) => s.setTracingDraft);
  const clearSelection = useArgos((s) => s.clearSelection);
  const [open, setOpen] = useState<TracingGesture | "edit" | null>(null);
  if (!t) return null;
  const may = (a: TracingAct) => t.may.includes(a);
  const big = "min-h-11 flex-1 justify-center text-[13px] lg:min-h-9";
  return (
    <>
      {may("place") && <button type="button" className={`btn-primaire basis-full ${big}`} onClick={() => setOpen("place")}>{c.acts.place}</button>}
      {may("lift") && <button type="button" className={`btn-primaire basis-full ${big}`} onClick={() => setOpen("lift")}>{c.acts.lift}</button>}
      {may("edit") && (
        <>
          <button type="button" className={`btn-secondaire ${big}`} onClick={() => setOpen("edit")}>{c.acts.edit}</button>
          <button
            type="button"
            className={`btn-secondaire ${big}`}
            onClick={() => {
              clearSelection();
              setDraft(draftOf(t));
            }}
          >
            {c.acts.redraw}
          </button>
        </>
      )}
      {may("erase") && <button type="button" className={`btn-danger ${big}`} onClick={() => setOpen("erase")}>{c.acts.erase}</button>}
      {open === "edit" && <TracingComposer tracing={t} onClose={() => setOpen(null)} />}
      {open && open !== "edit" && <TracingActModal tracing={t} kind={open} onClose={() => setOpen(null)} />}
    </>
  );
}
