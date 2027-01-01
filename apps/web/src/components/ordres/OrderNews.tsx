"use client";

import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { useModules } from "@/lib/store";
import { pendingImpediment } from "@/lib/engagements";
import type { Mission } from "@/lib/types";

/** Ce qui sort de l'ordinaire sur un ordre : un empêchement qui attend, un ordre maintenu, une arrivée confirmée. */
export function OrderNews({ mission }: { mission: Mission }) {
  const o = useModules().ordres;
  const f = useFormat();
  const block = pendingImpediment(mission);
  const last = mission.impediments?.at(-1)?.decision;
  if (block) {
    return (
      <p className="flex items-start gap-1.5 text-xs text-red-700 dark:text-danger-400">
        <Icon path={UI_ICONS.alert} size={13} className="mt-0.5 shrink-0" />
        <span className="min-w-0">
          <span className="font-semibold">{tpl(o.waiting, { time: f.when(block.at) })}</span>{" "}
          <bdi>{block.reason}</bdi>
        </span>
      </p>
    );
  }
  if (mission.gestures.includes("relay") && mission.state === "issued") return <p className="text-xs text-fg-2">{o.radio_why}</p>;
  if (mission.arrival) return <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{tpl(o.arrived, { time: f.when(mission.arrival.at) })}</p>;
  if (last?.verdict === "maintained") {
    return (
      <p className="text-xs text-fg-2">
        <span className="font-semibold">{tpl(o.maintained, { time: f.when(last.at) })}</span>{" "}
        {last.note && <bdi>{last.note}</bdi>}
      </p>
    );
  }
  return null;
}
