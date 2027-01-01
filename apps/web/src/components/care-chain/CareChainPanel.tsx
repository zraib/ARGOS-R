"use client";

import type { ReactNode } from "react";
import { useModules } from "@/lib/store";
import { useAccountSide } from "@/lib/useAccountSide";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { DashPanel } from "@/components/dashboards/DashPanel";
import { CARE_STAGES, flowTotal, pieceName, piecesOf, type CareChain } from "@/lib/care-chain";
import { ExplodedChain } from "./ExplodedChain";
import { usePieceFacts } from "./PieceCard";
import { useCareChain } from "./useCareChain";

/** La chaîne de prise en charge d'une opération : ce qui manque en une phrase, la vue éclatée, et le même contenu en tableau. */
export function CareChainPanel({ incidentId, title, actions, className }: { incidentId: string; title?: string; actions?: ReactNode; className?: string }) {
  const m = useModules();
  const c = m.chaine;
  const civil = useAccountSide() === "civil";
  const { n } = useFormat();
  const factsOf = usePieceFacts();
  const { chain, failed, retry } = useCareChain(incidentId);

  const insight = (v: CareChain) => {
    if (!v.open) return c.closed;
    const now = v.gaps.filter((g) => g.level === "now").length;
    const soon = v.gaps.length - now;
    return now > 0 ? tpl(c.to_treat, { n: n(now), s: n(soon) }) : soon > 0 ? tpl(c.to_watch, { s: n(soon) }) : c.calm;
  };
  const rows = (v: CareChain) => {
    const pieces = piecesOf(v);
    return CARE_STAGES.flatMap((s) =>
      pieces[s].map((p) => {
        const facts = factsOf(p);
        const through = v.flows.filter((f) => f.from === p.key || f.to === p.key).reduce((t, f) => t + flowTotal(f), 0);
        return { key: p.key, cells: [pieceName(p), c.stages[s], [facts.main, ...facts.notes.map((x) => x.text)].join(" · "), n(through)] };
      }),
    );
  };

  return (
    <DashPanel
      title={title ?? c.title}
      insight={chain ? insight(chain) : undefined}
      actions={actions}
      className={className}
      table={chain ? { headers: [c.table.piece, c.table.stage, c.table.state, c.table.victims], rows: rows(chain) } : undefined}
    >
      {chain ? (
        <>
          {civil && <p className="mb-3 text-xs leading-snug text-fg-2">{m.moyens.civil_view}</p>}
          <ExplodedChain key={incidentId} chain={chain} civil={civil} />
        </>
      ) : failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 py-6 text-sm text-fg-2">
          {c.failed}
          <button type="button" onClick={retry} className="btn-secondaire text-[13px] max-lg:min-h-[44px]">{c.retry}</button>
        </div>
      ) : (
        <p role="status" className="py-10 text-center text-sm text-fg-3">{c.loading}</p>
      )}
    </DashPanel>
  );
}
