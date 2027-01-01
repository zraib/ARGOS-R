"use client";

// ============================================================================
// IRIS — déclencher un plan en vigueur, ou le lever
//
// Un plan sert une opération ouverte de son territoire, ou se déclenche à titre
// préventif. La fenêtre dit qui sera prévenu avant qu'on ne confirme.
// ============================================================================

import { useState, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { ComposerModal, ComposerStep, SelectField } from "@/components/console";
import { failureText } from "@/components/plans/failure";
import { usePlanWords } from "@/components/plans/words";
import { coversRegion, suits, type Plan } from "@/lib/plans";

export function TriggerModal({ plan: p, operation, sheet, onClose }: { plan: Plan; operation?: string; sheet: ReactNode; onClose: () => void }) {
  const m = useModules();
  const a = m.anticipation.plans;
  const w = usePlanWords();
  const f = useFormat();
  const incidents = useArgos((s) => s.incidents);
  const setPlanActivation = useArgos((s) => s.setPlanActivation);
  const showToast = useArgos((s) => s.showToast);
  const open = incidents.filter((i) => i.st !== "closed" && !i.archived && coversRegion(p, i.region)).sort((x, y) => Number(suits(p, y)) - Number(suits(p, x)));
  const fitting = open.filter((i) => suits(p, i) && p.hazards.length > 0);
  const [op, setOp] = useState(open.find((i) => i.id === operation)?.id ?? (fitting.length === 1 ? fitting[0].id : ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const on = p.triggered !== null;
  const left = p.actions.filter((x) => !x.done);
  const called = [...new Set(left.map((x) => x.owner))].map((owner) => ({ owner, n: left.filter((x) => x.owner === owner).length }));
  const label = on ? a.stand_down : a.trigger;

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await setPlanActivation(p.id, !on, op || undefined);
    setBusy(false);
    if (!r.ok) return setError(failureText(r, a));
    showToast(on ? a.stood_down_done : a.triggered_done);
    onClose();
  };

  return (
    <ComposerModal
      title={`${label} — ${p.id}`}
      eyebrow={m.fenetres.eb.plan}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={label}
      submitIcon={on ? UI_ICONS.power : UI_ICONS.alert}
      cancelLabel={a.cancel}
      busy={busy}
      error={error}
      preview={sheet}
    >
      {!on && (
        <ComposerStep index={1} title={a.step_op} done>
          {open.length > 0 ? (
            <SelectField label={a.op_label} hint={a.op_hint} value={op} none={a.preventive} options={open.map((i) => ({ value: i.id, label: `${i.id} · ${i.titre}` }))} onChange={setOp} />
          ) : (
            <p className="text-[13px] leading-relaxed text-fg-2">{a.op_none}</p>
          )}
        </ComposerStep>
      )}
      {called.length > 0 && (
        <ComposerStep index={on ? 1 : 2} title={a.step_called} done>
          <ul className="flex flex-col gap-1.5">
            {called.map((c) => (
              <li key={c.owner} className="text-[13px] leading-snug text-fg">{tpl(a.called, { role: w.role(c.owner), n: f.n(c.n) })}</li>
            ))}
          </ul>
        </ComposerStep>
      )}
      <ComposerStep index={(on ? 1 : 2) + (called.length > 0 ? 1 : 0)} last title={m.fenetres.step.effect} done>
        <p className="text-[13px] leading-relaxed text-fg-2">{on ? `${left.length > 0 ? `${tpl(a.stand_down_left, { n: f.n(left.length) })} ` : ""}${a.stand_down_body}` : a.trigger_body}</p>
      </ComposerStep>
    </ComposerModal>
  );
}
