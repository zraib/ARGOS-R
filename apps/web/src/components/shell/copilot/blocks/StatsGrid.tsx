"use client";

import type { AiAnswerStats } from "@/lib/ai/copilot/answer";
import { toneForLevel } from "../format";

/** Indicateurs chiffrés d'une réponse, colorés par niveau. */
export function StatsGrid({ stats }: { stats: AiAnswerStats }) {
  if (!stats.items) return null;
  return (
    <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {stats.items.map((k) => (
        <div key={k.label} className="flex flex-col-reverse rounded-lg border border-line bg-surface-2 px-2 py-2 text-center">
          <dt className="mt-0.5 truncate text-[11px] text-fg-2" title={k.label}>
            {k.label}
          </dt>
          <dd className={`text-lg font-semibold leading-tight tabular-nums ${toneForLevel(k.level)}`}>{k.value}</dd>
        </div>
      ))}
    </dl>
  );
}
