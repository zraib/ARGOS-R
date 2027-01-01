"use client";

import Link from "next/link";
import { NeedGestures, type NeedSenders } from "@/components/demandes/NeedGestures";
import { NeedPath } from "@/components/demandes/NeedPath";
import { NeedService } from "@/components/demandes/NeedService";
import { ReceiveButton } from "@/components/demandes/ReceiveButton";
import { STAGE_TONE, URGENCY_TONE } from "@/components/demandes/tones";
import { Pill } from "@/components/ui/Pill";
import { lastReopen, stageOf, type DispatchNeed } from "@/lib/data/dispatch";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { incidentHref } from "@/lib/nav";
import { sideOfRole } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";

/** La demande choisie : ce qu'elle dit, où elle en est, et les gestes qui n'engagent aucun moyen. */
export function NeedHead({ need: n, send }: { need: DispatchNeed; send: NeedSenders }) {
  const m = useModules();
  const d = m.demandes;
  const f = useFormat();
  const role = useArgos((s) => s.role);
  const title = useArgos((s) => s.incidents.find((i) => i.id === n.incidentId)?.titre);
  const unit = useArgos((s) => s.units.find((u) => u.id === lastReopen(n)?.unitId)?.nom);
  const stage = stageOf(n);
  const back = n.status === "open" ? lastReopen(n) : null;
  return (
    <section aria-labelledby="demande-choisie" className="carte flex flex-col gap-4 p-4 sm:p-5">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-xs text-fg-3">{n.id}</span>
          <Pill tone={STAGE_TONE[stage]} label={d.stage[stage]} />
          {stage === "open" && <Pill tone={URGENCY_TONE[n.urgency]} label={d.urgency[n.urgency]} />}
          <span className="text-xs text-fg-2">{d.kind[n.kind]}</span>
        </p>
        <h2 id="demande-choisie" dir="auto" className="mt-1.5 text-lg font-semibold leading-snug tracking-tight text-fg [text-align:match-parent]">{n.label}</h2>
        <p className="mt-1 flex flex-wrap gap-x-4 text-xs leading-relaxed text-fg-2">
          <bdi>{tpl(m.repartition.list.by_at, { who: n.entity?.name || n.byName || n.by, time: f.when(n.createdAt) })}</bdi>
          {n.from !== sideOfRole(role) && <span>{n.from === "civil" ? m.moyens.request.from_civil : m.moyens.request.from_military}</span>}
          <Link href={incidentHref(n.incidentId)} className="underline-offset-2 hover:text-accent hover:underline"><bdi>{title ?? n.incidentId}</bdi></Link>
        </p>
      </div>
      {n.status === "served" ? <NeedService need={n} /> : <NeedPath need={n} />}
      {(n.settleNote || n.cancelNote) && <p dir="auto" className="text-[13px] leading-snug text-fg [text-align:match-parent]">{n.settleNote || n.cancelNote}</p>}
      {back && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[13px] leading-snug text-amber-800 dark:text-amber-300">
          <bdi>{tpl(back.cause === "declined" ? m.repartition.back_declined : m.repartition.back_cancelled, { unit: (back.convoy?.label ?? unit ?? back.unitId) || m.moyens.hidden_unit })}</bdi>
          {back.note && <bdi> {back.note}</bdi>}
        </p>
      )}
      <div className="flex justify-end border-t border-line pt-3 empty:hidden">
        <NeedGestures key={n.id} need={n} send={send} />
        <ReceiveButton need={n} />
      </div>
    </section>
  );
}
