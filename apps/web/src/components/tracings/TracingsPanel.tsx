"use client";

import { useEffect, useState } from "react";
import { PanelBody, PanelSection } from "@/components/map/parts/Panel";
import { TracingDraw } from "@/components/tracings/TracingDraw";
import { TracingRow } from "@/components/tracings/TracingRow";
import { TracingSymbol } from "@/components/tracings/TracingSymbol";
import { Icon } from "@/components/ui/Icon";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { MAP_WELL } from "@/lib/map/overlay";
import { useArgos, useModules } from "@/lib/store";
import { TRACING_KINDS, RULES_OF, byOperation, newDraft, sortTracings } from "@/lib/tracings";

/**
 * L'outil « tracés » de la carte : placer un périmètre, un barrage ou un
 * itinéraire (pour qui en a le droit), et retrouver ceux des opérations en
 * cours. Tant que le panneau est ouvert, un clic sur la carte sert le dessin.
 */
export function TracingsPanel({ incidentId, onDone }: { /** L'opération d'où l'on vient. */ incidentId?: string; onDone?: () => void }) {
  const c = useModules().traces;
  const f = useFormat();
  const board = useArgos((s) => s.tracingsBoard);
  const failed = useArgos((s) => s.tracingsFailed);
  const draft = useArgos((s) => s.tracingDraft);
  const setDraft = useArgos((s) => s.setTracingDraft);
  const setArmed = useArgos((s) => s.setTracingArmed);
  const incidents = useArgos((s) => s.incidents);
  const selMarker = useArgos((s) => s.selMarker);
  const select = useArgos((s) => s.select);
  const clearSelection = useArgos((s) => s.clearSelection);
  const [showLifted, setShowLifted] = useState(false);

  useEffect(() => {
    setArmed(true);
    return () => setArmed(false);
  }, [setArmed]);

  if (draft) return <TracingDraw draft={draft} onDone={onDone} />;

  const all = board?.tracings ?? [];
  const standing = all.filter((t) => t.state !== "lifted");
  const lifted = sortTracings(all.filter((t) => t.state === "lifted"));
  const draws = (board?.drawsFor.length ?? 0) > 0;
  const title = (id: string) => incidents.find((i) => i.id === id)?.titre;
  // L'opération d'où l'on vient d'abord, puis celle du tracé le plus récent.
  const groups = byOperation(standing).sort((a, b) => Number(b.incidentId === incidentId) - Number(a.incidentId === incidentId));
  const row = (t: (typeof all)[number]) => (
    <li key={t.id}>
      <TracingRow tracing={t} all={all} on={selMarker?.kind === "trace" && selMarker.id === t.id} onOpen={() => select("trace", t.id)} className="min-h-11 px-2.5 py-2" />
    </li>
  );

  return (
    <PanelBody>
      {draws && (
        <PanelSection title={c.panel.place}>
          <div className="grid grid-cols-3 gap-2">
            {TRACING_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  clearSelection();
                  setDraft(newDraft(k, incidentId));
                }}
                className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-1 py-2 text-[12.5px] font-semibold text-fg transition-colors hover:border-accent hover:bg-surface-3"
              >
                <TracingSymbol kind={k} rule={RULES_OF[k][0]} />
                {c.kinds[k]}
              </button>
            ))}
          </div>
        </PanelSection>
      )}

      {standing.length === 0 ? (
        <p className="text-fg-2">{failed && !board ? c.panel.failed : draws ? c.panel.none_draw : c.panel.none}</p>
      ) : (
        groups.map((g) => (
          <PanelSection
            key={g.incidentId}
            title={
              <>
                <bdi className="font-mono">{g.incidentId}</bdi>
                {title(g.incidentId) && (
                  <>
                    {" · "}
                    <bdi>{title(g.incidentId)}</bdi>
                  </>
                )}
              </>
            }
          >
            <ul className={`divide-y divide-line overflow-hidden ${MAP_WELL}`}>{g.tracings.map(row)}</ul>
          </PanelSection>
        ))
      )}

      {lifted.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowLifted((v) => !v)} aria-expanded={showLifted} className="flex min-h-11 w-full items-center gap-1.5 rounded-md text-start text-[12.5px] font-medium text-fg-2 hover:text-fg lg:min-h-8">
            <Icon path={UI_ICONS.caretDown} size={11} strokeWidth={2.4} className={`transition-transform motion-reduce:transition-none ${showLifted ? "" : "-rotate-90 rtl:rotate-90"}`} />
            {tpl(c.panel.lifted, { n: f.n(lifted.length) })}
          </button>
          {showLifted && <ul className={`mt-1 divide-y divide-line overflow-hidden ${MAP_WELL}`}>{lifted.map(row)}</ul>}
        </section>
      )}
    </PanelBody>
  );
}
