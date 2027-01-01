"use client";

import { useBriefingName } from "@/components/briefing/useBriefingName";
import { OperationPick } from "@/components/operations/OperationPick";
import { api } from "@/lib/api";
import { useFormat } from "@/lib/i18n/useFormat";
import { useArgos, useModules } from "@/lib/store";
import { useReading } from "@/lib/useReading";

/** Sans opération choisie : toutes celles en cours, et le dernier briefing signé de chacune. */
export function BriefingIndex() {
  const v = useModules().briefing.view;
  const f = useFormat();
  const nameOf = useBriefingName();
  const { data } = useReading("latest", () => api.getLatestBriefings(), useArgos((s) => s.briefTurn));
  return (
    <OperationPick
      hint={v.pick}
      side={(i) => {
        const last = data?.latest.find((x) => x.incidentId === i.id);
        if (!last) return data ? v.last_none : "";
        return (
          <>
            <span className="text-fg">{`${nameOf(last)} · ${f.when(last.at)}`}</span>
            <bdi className="block truncate text-fg-2">{last.byName}</bdi>
          </>
        );
      }}
    />
  );
}
