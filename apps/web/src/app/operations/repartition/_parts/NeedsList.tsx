"use client";

// ============================================================================
// IRIS — ce qui est demandé : la colonne de gauche de la répartition (ADR 0094)
//
// D'abord ce qui attend une réponse de ce compte, puis ce qu'un autre poste
// tient, ce dont la réponse est en chemin, et les opérations qu'on peut
// renforcer sans qu'on le demande. Ce qui est fini se replie en bas.
// ============================================================================

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { STAGE_TONE, URGENCY_TONE } from "@/components/demandes/tones";
import { stageOf, type DispatchNeed, type NeedGroups } from "@/lib/data/dispatch";
import { unitsOn } from "@/lib/engagements";
import { sevBadge } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";

export type Picked = { kind: "need" | "incident"; id: string };

/** Demandes finies montrées au plus : les plus récentes. */
const OVER_SHOWN = 20;
const HEAD = "sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-1.5";

export function NeedsList({ groups, operations, picked, onPick, unread, folded }: { groups: NeedGroups; /** Les opérations qu'on peut renforcer ; aucune pour qui n'envoie pas de moyens. */ operations: readonly Incident[]; picked: Picked | null; onPick: (p: Picked) => void; /** La file ne se lit pas. */ unread: boolean; /** Une alerte mène à une demande finie : la liste repliée s'ouvre. */ folded: boolean }) {
  const r = useModules().repartition;
  const l = r.list;
  const f = useFormat();
  const t = useDict();
  const engagements = useArgos((s) => s.engagements);
  const civil = useAccountSide() === "civil";
  const on = (kind: Picked["kind"], id: string) => picked?.kind === kind && picked.id === id;
  const needs = (rows: readonly DispatchNeed[]) => (
    <ul>
      {rows.map((n) => (
        <Line key={n.id} active={on("need", n.id)} onPick={() => onPick({ kind: "need", id: n.id })}>
          <NeedLine need={n} />
        </Line>
      ))}
    </ul>
  );
  return (
    <div className="max-h-[24rem] overflow-y-auto overscroll-contain rounded-b-card xl:max-h-[calc(100dvh-13.5rem)]">
      <Group id="a-vous" title={l.mine} count={groups.mine.length} urgent={groups.mine.length > 0}>
        {groups.mine.length > 0 ? needs(groups.mine) : <p className="px-4 py-3 text-xs text-fg-3">{unread ? l.error : l.none_mine}</p>}
      </Group>
      {groups.coming.length > 0 && <Group id="en-chemin" title={l.coming} count={groups.coming.length}>{needs(groups.coming)}</Group>}
      {groups.elsewhere.length > 0 && <Group id="ailleurs" title={l.elsewhere} count={groups.elsewhere.length}>{needs(groups.elsewhere)}</Group>}
      {operations.length > 0 && (
        <Group id="renforcer" title={l.reinforce}>
          <ul>
            {operations.map((i) => {
              const n = unitsOn(i, engagements).length;
              const sev = sevBadge(i.sev, t);
              return (
                <Line key={i.id} active={on("incident", i.id)} onPick={() => onPick({ kind: "incident", id: i.id })}>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono text-[11px] text-fg-3">{i.id}</span>
                    <Badge type={sev.type} label={sev.label} />
                  </span>
                  <span dir="auto" className="mt-1 block text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{i.titre}</span>
                  <span className="mt-0.5 block text-[11px] text-fg-2">{n > 0 ? tpl(civil ? l.units_civil : l.units, { n: f.n(n) }) : civil ? l.no_units_civil : l.no_units}</span>
                </Line>
              );
            })}
          </ul>
        </Group>
      )}
      {groups.over.length > 0 && (
        <details className="group border-t border-line" open={folded || undefined}>
          <summary className={`${HEAD} cursor-pointer list-none max-lg:min-h-[44px] [&::-webkit-details-marker]:hidden`}>
            <span className="flex items-center gap-1.5">
              <Icon path={UI_ICONS.chevronRight} size={12} strokeWidth={2.4} className="shrink-0 text-fg-3 transition-transform group-open:rotate-90 motion-reduce:transition-none rtl:rotate-180 rtl:group-open:rotate-90" />
              <h3 className="surtitre">{l.over}</h3>
            </span>
            <span className="text-[11px] tabular-nums text-fg-3">{f.n(groups.over.length)}</span>
          </summary>
          {needs(groups.over.slice(0, OVER_SHOWN))}
        </details>
      )}
    </div>
  );
}

function Group({ id, title, count, urgent = false, children }: { id: string; title: string; count?: number; urgent?: boolean; children: ReactNode }) {
  const { n } = useFormat();
  return (
    <section aria-labelledby={`demandes-${id}`} className="border-t border-line first:border-t-0">
      <div className={HEAD}>
        <h3 id={`demandes-${id}`} className="surtitre">{title}</h3>
        {count !== undefined && (urgent ? <Pill tone="amber" size="sm" label={n(count)} /> : <span className="text-[11px] tabular-nums text-fg-3">{n(count)}</span>)}
      </div>
      {children}
    </section>
  );
}

function Line({ active, onPick, children }: { active: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <li className="border-b border-line/60 last:border-b-0">
      <button
        type="button"
        aria-pressed={active}
        onClick={onPick}
        className={`group flex w-full items-start gap-3 border-s-2 px-4 py-2.5 text-start transition-colors max-lg:min-h-[44px] ${active ? "border-accent bg-accent/5" : "border-transparent hover:bg-surface-2"}`}
      >
        <span className="min-w-0 flex-1">{children}</span>
        <Icon path={UI_ICONS.chevronRight} size={14} strokeWidth={2.2} className={`mt-1 shrink-0 rtl:rotate-180 ${active ? "text-accent" : "text-fg-3"}`} />
      </button>
    </li>
  );
}

/** Une demande en trois lignes : son urgence ou où elle en est, ce qu'elle dit, de qui elle vient. */
function NeedLine({ need: n }: { need: DispatchNeed }) {
  const m = useModules();
  const d = m.demandes;
  const l = m.repartition.list;
  const f = useFormat();
  const stage = stageOf(n);
  return (
    <>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {stage === "open" ? <Pill tone={URGENCY_TONE[n.urgency]} label={d.urgency[n.urgency]} /> : <Pill tone={STAGE_TONE[stage]} label={d.stage[stage]} />}
        <span className="text-xs text-fg-2">{d.kind[n.kind]}</span>
        {stage === "open" && !(n.canAnswer || n.canServe) && <Pill tone="gray" size="sm" label={d.level[n.level]} />}
        {stage === "open" && n.alertedAt && <Pill tone="red" size="sm" label={l.late} />}
      </span>
      <span dir="auto" className="mt-1 block text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{n.label}</span>
      <span className="mt-0.5 block text-[11px] text-fg-3">
        <bdi>{tpl(l.by, { who: n.entity?.name || n.byName || n.by })}</bdi>
        <span aria-hidden="true"> · </span>
        {(stage === "moving" || stage === "waiting") && n.served?.etaAt ? tpl(d.service.eta, { time: f.when(n.served.etaAt) }) : f.when(n.status === "open" ? n.createdAt : n.updatedAt)}
      </span>
    </>
  );
}
