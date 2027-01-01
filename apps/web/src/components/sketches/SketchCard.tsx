"use client";

import { useState } from "react";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { useSketchWords } from "@/components/sketches/useSketchWords";
import { tpl } from "@/lib/i18n/format";
import { OFFICIAL_KIND, officialDraft, sketchDraftOf, type SketchView } from "@/lib/sketches";
import { useArgos, useModules, type ArgosState } from "@/lib/store";

/** Le tracé que ce compte peut en faire : il trace sur son opération, ou sur une au moins s'il n'en a pas. */
const becomes = (s: SketchView, drawsFor: readonly string[] | undefined) => ((s.incidentId ? drawsFor?.includes(s.incidentId) : drawsFor?.length) ? OFFICIAL_KIND[s.kind] : null);

/** Ce croquis a-t-il un geste pour ce compte ? Sinon, pas de pied de fiche vide. */
export function hasSketchActs(st: Pick<ArgosState, "sketchesBoard" | "tracingsBoard">, id: string | undefined): boolean {
  const s = st.sketchesBoard?.sketches.find((x) => x.id === id);
  return !!s && (s.may.length > 0 || becomes(s, st.tracingsBoard?.drawsFor) !== null);
}

/**
 * Les gestes d'un croquis, en pied de fiche : le reprendre, l'effacer, et pour
 * qui trace les consignes, en faire un périmètre, un itinéraire ou un barrage.
 */
export function SketchGestures({ id }: { id: string }) {
  const c = useModules().croquis;
  const w = useSketchWords();
  const failure = useCommandFailure();
  const s = useArgos((st) => st.sketchesBoard?.sketches.find((x) => x.id === id));
  const drawsFor = useArgos((st) => st.tracingsBoard?.drawsFor);
  const setSketch = useArgos((st) => st.setSketchDraft);
  const setTracing = useArgos((st) => st.setTracingDraft);
  const clearSelection = useArgos((st) => st.clearSelection);
  const erase = useArgos((st) => st.eraseSketch);
  const showToast = useArgos((st) => st.showToast);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!s) return null;
  const official = becomes(s, drawsFor);
  const big = "min-h-11 flex-1 justify-center text-[13px] lg:min-h-9";

  if (asking) {
    return (
      <div className="flex w-full flex-col gap-2">
        <p role="alert" className="text-[13px] font-medium text-fg">{error ?? c.acts.erase_ask}</p>
        <div className="flex gap-2">
          <button type="button" className={`btn-discret ${big}`} onClick={() => setAsking(false)} disabled={busy}>{c.acts.keep}</button>
          <button
            type="button"
            className={`btn-danger ${big}`}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void erase(s.id).then((res) => {
                if (res.ok) return showToast(tpl(c.done.erased, { name: w.name(s) }));
                setBusy(false);
                setError(failure(res));
              });
            }}
          >
            {c.acts.erase_yes}
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      {official && (
        <button
          type="button"
          className={`btn-primaire basis-full ${big}`}
          onClick={() => {
            clearSelection();
            setTracing(officialDraft(s));
          }}
        >
          {c.acts.become[official]}
        </button>
      )}
      {s.may.includes("edit") && (
        <button
          type="button"
          className={`btn-secondaire ${big}`}
          onClick={() => {
            clearSelection();
            setSketch(sketchDraftOf(s));
          }}
        >
          {c.acts.edit}
        </button>
      )}
      {s.may.includes("erase") && <button type="button" className={`btn-danger ${big}`} onClick={() => setAsking(true)}>{c.acts.erase}</button>}
    </>
  );
}
