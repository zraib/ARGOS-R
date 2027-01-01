"use client";

// ============================================================================
// IRIS — le dossier de commandement d'une opération (ADR 0093)
//
// D'abord ce qui attend ce compte. Puis le plan d'action, nature par nature :
// ce qui est approuvé fait foi et s'imprime d'un bloc. Puis ce qui suit
// l'opération et se remet à d'autres.
// ============================================================================

import { useState } from "react";
import { FormComposer, type FormStart } from "@/components/ics/FormComposer";
import { FormRecord } from "@/components/ics/FormRecord";
import { FormRow, FormRows } from "@/components/ics/FormRows";
import { FormsSheet } from "@/components/ics/FormsSheet";
import { useForms } from "@/components/ics/useForms";
import { OperationHead } from "@/components/operations/OperationHead";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ICS_GROUPS, inForce, waitingFor } from "@/lib/ics";
import { UI_ICONS } from "@/lib/icons";
import { COLLABORATEURS_CIVILS } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

export function OperationForms({ incident: i, asked, onOpen }: { incident: Incident; /** Le formulaire que l'adresse demande. */ asked: string | null; onOpen: (id: string | null) => void }) {
  const m = useModules();
  const b = m.fiches.board;
  const { n } = useFormat();
  const me = useArgos((s) => s.sessionUser?.matricule ?? "");
  const { board, forms } = useForms(i.id);
  // Un formulaire peut être fermé à une autorité civile : on ne lui donne pas de total.
  const civil = useArgos((s) => COLLABORATEURS_CIVILS.includes(s.role));
  const [composing, setComposing] = useState<FormStart | null>(null);
  const [printing, setPrinting] = useState(false);
  const waits = waitingFor(forms, me);
  const plan = inForce(forms, ICS_GROUPS.plan);
  const covered = new Set(plan.map((f) => f.kind)).size;
  const prepare = board?.canCreate ? (kind: NonNullable<FormStart["kind"]>) => setComposing({ kind }) : undefined;
  const attention = [
    { key: "approve", list: waits.approve, title: waits.approve.length === 1 ? b.wait_one : tpl(b.wait_many, { n: n(waits.approve.length) }) },
    { key: "back", list: waits.back, title: waits.back.length === 1 ? b.back_one : tpl(b.back_many, { n: n(waits.back.length) }) },
  ].filter((x) => x.list.length > 0);

  return (
    <div className="flex flex-col gap-4">
      <OperationHead incident={i}>
        {plan.length > 0 && (
          <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm" onClick={() => setPrinting(true)}>
            <Icon path={UI_ICONS.file} size={15} />
            {b.print_plan}
          </button>
        )}
        {prepare && (
          <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm" onClick={() => setComposing({})}>
            <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
            {m.fiches.compose.title}
          </button>
        )}
      </OperationHead>

      {i.st === "closed" && <p className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-[13px] text-fg-2">{b.closed}</p>}

      {attention.length > 0 && (
        <section className={`grid gap-4 ${attention.length > 1 ? "lg:grid-cols-2" : ""}`}>
          {attention.map((x) => (
            <div key={x.key} className="carte min-w-0 border-amber-500/50 p-4">
              <h2 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-fg">
                <Icon path={x.key === "approve" ? UI_ICONS.eye : UI_ICONS.edit} size={16} className="shrink-0 text-amber-700 dark:text-amber-400" />
                {x.title}
              </h2>
              <ul className={`grid gap-1.5 ${attention.length > 1 ? "" : "lg:grid-cols-2"}`}>
                {x.list.map((f) => <li key={f.id}><FormRow named form={f} onOpen={onOpen} /></li>)}
              </ul>
            </div>
          ))}
        </section>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel flush title={b.plan} subtitle={b.plan_hint} actions={<span className="text-xs tabular-nums text-fg-2">{civil ? tpl(b.approved_count, { n: n(covered) }) : tpl(b.in_force, { n: n(covered), total: n(ICS_GROUPS.plan.length) })}</span>}>
          <FormRows kinds={ICS_GROUPS.plan} forms={forms} onOpen={onOpen} onPrepare={prepare} />
        </Panel>
        <Panel flush title={b.record} subtitle={b.record_hint}>
          <FormRows kinds={ICS_GROUPS.record} forms={forms} onOpen={onOpen} onPrepare={prepare} />
        </Panel>
      </div>

      {composing && <FormComposer incident={i} start={composing} onClose={() => setComposing(null)} onCreated={onOpen} />}
      {asked && !composing && (
        <FormRecord
          key={asked}
          id={asked}
          onClose={() => onOpen(null)}
          onRenew={(from) => {
            onOpen(null);
            setComposing({ kind: from.kind, from });
          }}
        />
      )}
      {printing && <FormsSheet incident={i} title={b.plan} forms={plan} onDone={() => setPrinting(false)} />}
    </div>
  );
}
