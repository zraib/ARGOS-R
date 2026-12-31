"use client";

import type { ReactNode } from "react";
import { ComposerSummary } from "@/components/console";
import { DVI_TONES } from "@/components/responsibility/Shared";
import { Pill } from "@/components/ui/Pill";
import { useModules } from "@/lib/store";
import type { DviStatus, MortuaryRecord } from "@/lib/types";
import { namedAs, whenShort } from "@/lib/victims";

/** Le corps dont on parle, à droite de la fenêtre : son nom, son étape, puis ce que la fenêtre ajoute. */
export function BodySummary({ record, title, status, facts = [] }: { record: MortuaryRecord; title?: string; status?: DviStatus; facts?: { label: string; value: ReactNode }[] }) {
  const m = useModules();
  const st = status ?? record.status;
  const from = record.origin?.label || record.foundAt;
  return (
    <ComposerSummary
      code={record.reference}
      title={title || namedAs(record, m.victims)}
      marks={<Pill tone={DVI_TONES[st]} label={m.resp.dvi_status[st]} size="sm" />}
      facts={[
        ...facts,
        ...(from ? [{ label: m.morgue.col_origin, value: <span dir="auto">{from}</span> }] : []),
        ...(record.incidentId ? [{ label: m.resp.g_incident, value: <bdi dir="ltr">{record.incidentId}</bdi> }] : []),
        ...(record.deathAt && !facts.some((x) => x.label === m.victims.death_at) ? [{ label: m.victims.death_at, value: whenShort(record.deathAt) ?? "—" }] : []),
      ]}
    />
  );
}
