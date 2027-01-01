"use client";

import { Icon } from "@/components/ui/Icon";
import type { UnitChain } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import { OrderGestures } from "@/components/ordres/OrderGestures";
import { OrderNews } from "@/components/ordres/OrderNews";
import { pendingImpediment } from "@/lib/engagements";

/**
 * Où en est une unité affectée : a-t-elle reçu l'ordre, et quelle tâche tient-elle
 * du PC tactique. Une unité affectée sans tâche appelle un geste : il est là.
 */
export function UnitChainLine({ chain, unitName, onEmploy }: { chain: UnitChain | undefined; unitName: string; onEmploy?: () => void }) {
  const d = useModules().dispositif;
  const { order, task } = chain ?? {};
  const live = task && task.state !== "completed" ? task : undefined;
  const last = order?.milestones.at(-1)?.key;
  const text = task
    ? `${task.payload.kind === "task" && task.payload.zone ? tpl(d.chain.tasked, { zone: task.payload.zone }) : d.chain.tasked_plain} · ${d.chain.task_state[task.state]}`
    : !order
      ? d.chain.listed
      : order.state === "issued"
        ? d.chain.ordered
        : order.state === "completed"
          ? d.chain.done
          : last === "on_site"
            ? d.chain.on_site
            : last === "en_route"
              ? d.chain.en_route
              : d.chain.acknowledged;
  // L'empêchement d'une tâche en cours prime : c'est lui qui attend une décision.
  const news = task && pendingImpediment(task) ? task : order;
  const blocked = !!news && !!pendingImpediment(news);
  return (
    <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-fg-3">
        <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${blocked ? "bg-danger-500" : live ? "bg-blue-500" : order?.state === "issued" ? "bg-amber-500" : "bg-line-strong"}`} />
        <span dir="auto" className="min-w-0 truncate">{text}</span>
      </span>
      {news && <OrderGestures mission={news} only={["decide", "confirm_arrival", "relay"]} />}
      {onEmploy && (
        <button
          type="button"
          className="cible-tactile inline-flex shrink-0 items-center gap-1 rounded-md border border-line-strong px-2 py-1 text-xs font-semibold text-fg-2 transition-colors hover:border-sec hover:text-sec"
          aria-label={`${task ? d.employ.again : d.employ.button} : ${unitName}`}
          onClick={onEmploy}
        >
          <Icon path={UI_ICONS.send} size={12} />
          {task ? d.employ.again : d.employ.button}
        </button>
      )}
      {news && <div className="w-full empty:hidden"><OrderNews mission={news} /></div>}
    </div>
  );
}
