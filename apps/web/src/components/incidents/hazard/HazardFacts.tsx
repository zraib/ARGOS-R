"use client";

import { useSubstance } from "@/components/incidents/hazard/useSubstance";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { NrbcDetails } from "@/lib/types";

/** La substance, l'ampleur et les distances du guide ERG : ce que le terrain doit savoir avant d'approcher. */
export function HazardFacts({ nrbc, className = "sm:grid-cols-2" }: { nrbc: NrbcDetails; className?: string }) {
  const t = useDict();
  const { detail, hazard } = useModules().operations;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const { substance: s, distances: d } = useSubstance(nrbc);
  if (nrbc.family !== "C") return null;
  if (!s) return <p className="text-sm text-fg-2">{hazard.no_substance}</p>;
  const facts: [string, React.ReactNode][] = [
    [t.nrbc_substance, <>{s.labels[lang]} <span className="text-xs tabular-nums text-fg-2">{tpl(detail.nrbc_codes, { un: s.un ?? "—", guide: s.ergGuide ?? "—" })}</span></>],
    [t.nrbc_spill, nrbc.spill === "small" ? t.nrbc_spill_small : t.nrbc_spill_large],
    ...(d
      ? ([
          [t.nrbc_iso, tpl(detail.meters, { n: f.n(d.isolationM) })],
          [t.nrbc_protect_day, tpl(detail.km, { n: f.n(d.protectDayKm) })],
          [t.nrbc_protect_night, tpl(detail.km, { n: f.n(d.protectNightKm) })],
        ] satisfies [string, string][])
      : []),
  ];
  const warning = !d ? hazard.no_distance : !s.ergVerified ? t.nrbc_unverified : null;
  return (
    <div className="flex flex-col gap-3">
      <dl className={`grid grid-cols-1 gap-x-6 gap-y-3 text-sm ${className}`}>
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{label}</dt>
            <dd className="break-words font-medium tabular-nums text-fg">{value}</dd>
          </div>
        ))}
      </dl>
      {warning && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-400">
          <Icon path={UI_ICONS.alert} size={13} className="shrink-0" />
          {warning}
        </p>
      )}
    </div>
  );
}
