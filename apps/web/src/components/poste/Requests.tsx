"use client";

// ============================================================================
// IRIS — les demandes d'une entité et leurs réponses (ADR 0043, 0045)
//
// Celles qui attendent d'abord, avec le poste où elles attendent et l'heure à
// laquelle le niveau au-dessus sera alerté ; puis les réponses : quel moyen a
// été désigné, ce qui a été fait, ou pourquoi c'est refusé. Un directeur
// d'hôpital lit en tête celles de ses hôpitaux de campagne, et y répond.
// ============================================================================

import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { lastReopen, outcomeOf, type DispatchNeed } from "@/lib/data/dispatch";
import { NeedGestures, type NeedSenders } from "@/components/demandes/NeedGestures";
import { NeedPath } from "@/components/demandes/NeedPath";
import { OUTCOME_TONE, URGENCY_TONE } from "@/components/demandes/tones";

export function Requests({ name, onAsk }: { name: string; onAsk: () => void }) {
  const p = useModules().poste;
  const d = useModules().demandes;
  const view = useArgos((s) => s.myRequests);
  const withdraw = useArgos((s) => s.withdrawRequest);
  const forward = useArgos((s) => s.forwardRequest);
  const settle = useArgos((s) => s.settleRequest);
  const refuse = useArgos((s) => s.refuseRequest);
  const mine = useMemo<NeedSenders>(() => ({ forward, settle, refuse: withdraw }), [forward, settle, withdraw]);
  const theirs = useMemo<NeedSenders>(() => ({ forward, settle, refuse }), [forward, settle, refuse]);
  const waiting = (rows: readonly DispatchNeed[] = []) => rows.filter((r) => r.status === "open");
  const answered = view?.requests.filter((r) => r.status !== "open") ?? [];
  const received = view?.received ?? [];

  return (
    <>
      {received.length > 0 && (
        <section className="flex flex-col gap-2">
          <header>
            <h3 className="text-sm font-semibold text-fg">{d.received}</h3>
            <p className="mt-0.5 text-xs text-fg-3">{d.received_hint}</p>
          </header>
          <Rows rows={[...waiting(received), ...received.filter((r) => r.status !== "open")]} send={theirs} />
        </section>
      )}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-sm font-semibold text-fg">{tpl(p.rq_list, { name })}</h3>
        <button type="button" className="btn-primaire cible-tactile ms-auto text-sm" onClick={onAsk}>
          <Icon path={UI_ICONS.plus} size={14} />
          {p.ask_title}
        </button>
      </header>
      {view && view.requests.length === 0 && (
        <div className="carte flex flex-col gap-1 p-5">
          <p className="text-[13px] font-medium text-fg">{p.rq_none}</p>
          <p className="text-xs text-fg-3">{p.rq_none_hint}</p>
        </div>
      )}
      {waiting(view?.requests).length > 0 && <Group title={p.rq_waiting} rows={waiting(view?.requests)} send={mine} />}
      {answered.length > 0 && <Group title={p.rq_answered} rows={answered} send={mine} />}
    </>
  );
}

function Group({ title, rows, send }: { title: string; rows: readonly DispatchNeed[]; send: NeedSenders }) {
  return (
    <section className="flex flex-col gap-2">
      <h4 className="surtitre">{title}</h4>
      <Rows rows={rows} send={send} />
    </section>
  );
}

function Rows({ rows, send }: { rows: readonly DispatchNeed[]; send: NeedSenders }) {
  return (
    <ul className="carte divide-y divide-line overflow-hidden">
      {rows.map((r) => (
        <Row key={r.id} r={r} send={send} />
      ))}
    </ul>
  );
}

function Row({ r, send }: { r: DispatchNeed; send: NeedSenders }) {
  const p = useModules().poste;
  const d = useModules().demandes;
  const { dayTime } = useFormat();
  const units = useArgos((s) => s.units);
  const outcome = outcomeOf(r);
  const back = r.status === "open" ? lastReopen(r) : null;
  const unit = r.served ? (units.find((u) => u.id === r.served!.unitId)?.nom ?? (r.served.unitName || p.rq_served_hidden)) : null;
  return (
    <li className="flex flex-wrap items-end gap-x-4 gap-y-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1.5">
        <p className="flex flex-wrap items-center gap-2">
          <span dir="ltr" className="font-mono text-[11px] text-fg-3">{r.id}</span>
          <Pill tone={OUTCOME_TONE[outcome]} label={d.status[outcome]} size="sm" />
          <Pill tone={URGENCY_TONE[r.urgency]} label={d.urgency[r.urgency]} size="sm" />
        </p>
        <div>
          <p dir="auto" className="break-words text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{r.label}</p>
          <p className="mt-0.5 text-xs text-fg-3">
            {r.entity && <><bdi>{r.entity.name}</bdi> · </>}
            {tpl(p.rq_sent, { when: dayTime(r.createdAt) })} · <span dir="ltr" className="font-mono">{r.incidentId}</span>
          </p>
        </div>
        <NeedPath need={r} />
        {unit && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400"><bdi>{tpl(p.rq_served_by, { unit })}</bdi></p>}
        {r.settleNote && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400"><bdi>{r.settleNote}</bdi></p>}
        {r.status === "cancelled" && r.cancelNote && <p className="text-xs text-fg-2"><bdi>{tpl(p.rq_reason, { reason: r.cancelNote })}</bdi></p>}
        {back && <p className="text-xs text-amber-800 dark:text-amber-400">{p.rq_reopened}</p>}
      </div>
      <NeedGestures need={r} send={send} />
    </li>
  );
}
