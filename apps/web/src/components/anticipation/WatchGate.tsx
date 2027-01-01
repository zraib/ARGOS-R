"use client";

import type { ReactNode } from "react";
import { useModules } from "@/lib/store";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWatch } from "@/components/anticipation/useWatch";
import type { WatchView } from "@/lib/anticipation/vigilance";

/** Tient la vigilance à jour et attend la première lecture ; une lecture qui échoue se dit, avec de quoi réessayer. */
export function WatchGate({ children }: { children: (watch: WatchView) => ReactNode }) {
  const v = useModules().veille;
  const { watch, status, retry } = useWatch();
  if (watch) return children(watch);
  return status === "error" ? (
    <div className="carte flex flex-col items-center gap-3 p-8">
      <EmptyState label={v.error} />
      <button type="button" className="btn-secondaire" onClick={() => void retry()}>{v.retry}</button>
    </div>
  ) : (
    <p role="status" className="py-12 text-center text-sm text-fg-3">{v.loading}</p>
  );
}
