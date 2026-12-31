"use client";

import { TracingSymbol } from "@/components/tracings/TracingSymbol";
import { STATE_BADGE, useTracingWords } from "@/components/tracings/useTracingWords";
import { Badge } from "@/components/ui/Badge";
import { tpl } from "@/lib/i18n/format";
import { useModules } from "@/lib/store";
import { obstaclesOf, type TracingView } from "@/lib/tracings";

/** Un tracé dans une liste : son symbole, sa consigne, sa mesure, et ce qui le coupe. Sans `onOpen`, il se lit sans s'ouvrir. */
export function TracingRow({ tracing: t, all, on = false, onOpen, className = "" }: { tracing: TracingView; all: readonly TracingView[]; on?: boolean; onOpen?: () => void; className?: string }) {
  const c = useModules().traces;
  const w = useTracingWords();
  const cut = t.state === "lifted" ? [] : obstaclesOf(t, all);
  const body = (
    <>
      {on && <span aria-hidden className="absolute inset-y-0 start-0 w-0.5 bg-sec" />}
      <TracingSymbol kind={t.kind} rule={t.rule} state={t.state} />
      <span className="min-w-0 flex-1">
        <span dir="auto" className="block break-words text-[13px] font-semibold leading-snug text-fg [text-align:match-parent]">{t.name}</span>
        <span className="block text-xs text-fg-3">{[w.rule(t.kind, t.rule), w.measure(t)].filter(Boolean).join(" · ")}</span>
        {cut.length > 0 && <span className="mt-0.5 block text-xs font-medium text-red-700 dark:text-danger-400">{tpl(c.card.blocked, { names: w.names(cut) })}</span>}
      </span>
      <Badge type={STATE_BADGE[t.state]} label={c.states[t.state]} />
    </>
  );
  const box = `relative flex w-full items-start gap-2.5 text-start ${on ? "bg-sec/[0.07]" : ""} ${className}`;
  if (!onOpen) return <div className={box}>{body}</div>;
  return (
    <button type="button" aria-current={on ? true : undefined} onClick={onOpen} className={`${box} transition-colors hover:bg-surface-3 focus-visible:-outline-offset-2`}>
      {body}
    </button>
  );
}
