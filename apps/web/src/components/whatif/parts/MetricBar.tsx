"use client";

import type { WhatIfSubMetric } from "@/lib/ai/whatif/types";
import { beforeAfter } from "@/components/whatif/parts/shared";
import { BeforeAfter } from "@/components/whatif/parts/BeforeAfter";
import { DeltaBadge } from "@/components/whatif/parts/DeltaBadge";
import { Gauge } from "@/components/whatif/parts/Gauge";

/** Un facteur de risque : ce qu'il mesure, sa valeur avant et après, son écart. */
export function MetricBar({ label, metric, base, detail }: { label: string; metric: WhatIfSubMetric; base: number; detail?: string }) {
  const { before, after } = beforeAfter(base, metric.delta);
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1 basis-40">
          <div className="text-[13px] font-medium text-fg">{label}</div>
          {detail && <div className="mt-0.5 text-xs leading-snug text-fg-2">{detail}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <BeforeAfter before={before} after={after} className="text-[13px]" />
          <DeltaBadge delta={metric.delta} />
        </div>
      </div>
      <Gauge before={before} after={metric.value} delta={metric.delta} height="h-1.5" />
    </li>
  );
}
