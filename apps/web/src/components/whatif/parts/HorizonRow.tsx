"use client";

import { beforeAfter } from "@/components/whatif/parts/shared";
import { BeforeAfter } from "@/components/whatif/parts/BeforeAfter";
import { DeltaBadge } from "@/components/whatif/parts/DeltaBadge";
import { Gauge } from "@/components/whatif/parts/Gauge";

/** Le risque projeté à une échéance : avant, après, écart et lecture qu'en donne le moteur. */
export function HorizonRow({ label, base, sim, delta, probLabel }: { label: string; base: number; sim: number; delta: number; probLabel: string }) {
  const { before, after } = beforeAfter(base, delta);
  return (
    <li className="min-w-0 rounded-xl border border-line bg-surface-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-semibold text-fg">{label}</span>
        <DeltaBadge delta={delta} />
      </div>
      <BeforeAfter before={before} after={after} className="mt-2 text-lg" />
      <Gauge before={before} after={sim} delta={delta} height="h-1.5" />
      <p className="text-xs text-fg-2">{probLabel}</p>
    </li>
  );
}
