"use client";

// ============================================================================
// IRIS — la fiche d'un plan : ce qu'il fait faire, son état, son historique
//
// Le plan est relu dans le magasin à chaque rendu : un geste fait sur un autre
// poste s'y voit aussitôt, et un plan retiré ailleurs ferme la fenêtre. Les
// boutons sont ceux que le serveur acceptera : passages permis, contenu
// modifiable en brouillon et en révision, décisions dans la région du compte.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { ComposerModal, ComposerStep, RecordAction, RecordModal, RecordNote, RecordSection } from "@/components/console";
import { ActionTimeline } from "@/components/plans/ActionTimeline";
import { failureText } from "@/components/plans/failure";
import { usePlanWords } from "@/components/plans/words";
import type { PlansResult } from "@/lib/store/slices/plans";
import { EMPTY_DRAFT, bodyOf, contentEditable, draftChanged, draftOf, missingForForce, nextStatuses, progressOf, type PlanDraft, type PlanEvent, type PlanStatus } from "@/lib/plans";
import { PlanFields, PlanSheet, usePlanChecks } from "./PlanFields";
import { PlanPills } from "./Register";
import { TriggerModal } from "./TriggerModal";

type Mode = "view" | "edit" | "trigger" | "remove";

/**
 * Le libellé du bouton qui fait passer un plan de `from` à `to` : le même état
 * d'arrivée se dit autrement selon d'où l'on part.
 */
function transitionKey(from: PlanStatus, to: PlanStatus): "go_review" | "go_active" | "back_draft" | "open_review" | "go_expired" | "rework" {
  if (to === "active") return "go_active";
  if (to === "expired") return "go_expired";
  if (to === "review") return from === "active" ? "open_review" : "go_review";
  return from === "expired" ? "rework" : "back_draft";
}

export function PlanModal({ id, operation, now, onClose }: { id: string; /** L'opération d'où l'on vient : le déclenchement la propose. */ operation?: string; now: number; onClose: () => void }) {
  const m = useModules();
  const a = m.anticipation.plans;
  const w = usePlanWords();
  const fmt = useFormat();
  const opens = useOpens();
  const register = useArgos((s) => s.plansRegister);
  const editPlan = useArgos((s) => s.editPlan);
  const setPlanStatus = useArgos((s) => s.setPlanStatus);
  const deletePlan = useArgos((s) => s.deletePlan);
  const showToast = useArgos((s) => s.showToast);
  const p = register?.plans.find((x) => x.id === id) ?? null;
  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState<PlanDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checks = usePlanChecks(draft);

  // Retiré sur un autre poste : plus rien à montrer.
  useEffect(() => {
    if (register && !p && !busy) onClose();
  }, [register, p, busy, onClose]);

  if (!p || !register) return null;
  const editable = contentEditable(p);
  const enforces = register.canEnforce && p.within;
  const commands = register.canCommand && p.within;
  // Rédiger revient à ceux qui écrivent les plans (`canCreate`) ; les faire
  // avancer (`canEdit`) et les mettre en vigueur (`canEnforce`), au commandement.
  const moves = nextStatuses(p).filter((to) => (to === "active" || p.status === "active" ? enforces : register.canEdit));
  const lacks = p.status === "review" || p.status === "active" ? missingForForce(p) : [];
  const locked = p.triggered ? a.locked_triggered : editable ? null : p.status === "active" ? a.locked_active : a.locked_expired;
  const t = p.triggered;
  const g = progressOf(p, now);

  /** Joue un geste ; en cas d'échec, la raison s'affiche dans la fenêtre. */
  const play = async (act: () => Promise<PlansResult>, toast: string) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    const r = await act();
    setBusy(false);
    if (!r.ok) {
      setError(failureText(r, a));
      return false;
    }
    showToast(toast);
    return true;
  };
  const open = (next: Mode) => {
    setError(null);
    if (next === "edit") setDraft(draftOf(p));
    setMode(next);
  };
  const save = async () => {
    if (checks.every((c) => c.ok) && (await play(() => editPlan(p.id, bodyOf(draft)), a.saved))) setMode("view");
  };
  const remove = async () => {
    if (await play(() => deletePlan(p.id), a.removed)) onClose();
  };

  const eyebrow = m.fenetres.eb.plan;
  const marks = <PlanPills plan={p} size="sm" />;
  const sheet = <PlanSheet code={p.id} value={draftOf(p)} marks={marks} />;

  if (mode === "edit")
    return (
      <ComposerModal
        title={tpl(m.fenetres.edit_title, { what: a.edit, name: p.name })}
        eyebrow={eyebrow}
        onClose={() => open("view")}
        onSubmit={() => void save()}
        submitLabel={a.save}
        cancelLabel={a.cancel}
        busy={busy}
        error={error}
        checks={[...checks, { key: "changed", label: m.fenetres.ck.changed, ok: draftChanged(draft, p) }]}
        preview={<PlanSheet code={p.id} value={draft} from={p} marks={marks} />}
      >
        <PlanFields value={draft} onChange={setDraft} />
      </ComposerModal>
    );

  if (mode === "trigger") return <TriggerModal plan={p} operation={operation} sheet={sheet} onClose={() => open("view")} />;

  if (mode === "remove")
    return (
      <ComposerModal
        danger
        size="lg"
        title={`${a.remove} — ${p.id}`}
        eyebrow={eyebrow}
        onClose={() => open("view")}
        onSubmit={() => void remove()}
        submitLabel={a.remove_yes}
        submitIcon={UI_ICONS.trash}
        cancelLabel={a.cancel}
        busy={busy}
        error={error}
        preview={sheet}
      >
        <ComposerStep index={1} last title={m.fenetres.step.effect} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{tpl(a.remove_confirm, { id: p.id })}</p>
        </ComposerStep>
      </ComposerModal>
    );

  return (
    <RecordModal
      title={`${p.id} · ${p.name}`}
      eyebrow={eyebrow}
      onClose={onClose}
      error={error}
      summary={sheet}
      actions={
        <>
          {commands && (t || p.status === "active") && (
            <RecordAction tone={t ? "other" : "main"} icon={t ? UI_ICONS.power : UI_ICONS.alert} label={t ? a.stand_down : a.trigger} disabled={busy} onClick={() => open("trigger")} />
          )}
          {t?.incidentId && opens(incidentHref(t.incidentId)) && <RecordAction icon={UI_ICONS.eye} label={a.open_op} href={incidentHref(t.incidentId)} />}
          {moves.map((to) => (
            <RecordAction
              key={to}
              tone={to === "active" ? "main" : "other"}
              label={a[transitionKey(p.status, to)]}
              disabled={busy}
              onClick={() => void play(() => setPlanStatus(p.id, to), tpl(a.status_changed, { id: p.id, status: w.status(to) }))}
            />
          ))}
          {editable && register.canCreate && <RecordAction icon={UI_ICONS.edit} label={a.edit} disabled={busy} onClick={() => open("edit")} />}
          {register.canDelete && !t && <RecordAction tone="danger" icon={UI_ICONS.trash} label={a.remove} disabled={busy} onClick={() => open("remove")} />}
        </>
      }
    >
      {lacks.length > 0 && <RecordNote warn>{tpl(a.incomplete, { list: lacks.map((l) => a.lacks[l]).join(a.list_sep) })}</RecordNote>}
      {!p.within && (register.canEnforce || register.canCommand) && <RecordNote>{a.not_yours}</RecordNote>}
      {locked && (register.canCreate || enforces) && <RecordNote>{locked}</RecordNote>}
      <RecordSection title={a.actions_title} side={t ? tpl(a.progress, { n: fmt.n(g.done), total: fmt.n(g.total) }) : undefined}>
        {t && (
          <p className="text-[13px] leading-snug text-fg-2">
            {t.incidentId ? tpl(a.for_op, { op: t.incidentTitle ?? t.incidentId }) : t.incidentElsewhere ? a.op_elsewhere : a.preventive}
            {" · "}
            {fmt.dayTime(t.since)} · <bdi>{t.byName || t.by}</bdi>
          </p>
        )}
        <ActionTimeline plan={p} now={now} />
      </RecordSection>
      {p.note && (
        <RecordSection title={a.note_label}>
          <p dir="auto" className="whitespace-pre-line break-words text-sm leading-relaxed text-fg [text-align:match-parent]">{p.note}</p>
        </RecordSection>
      )}
      <RecordSection title={a.history}>
        <ol className="flex flex-col">
          {[...p.history].reverse().map((e, i) => (
            <li key={`${e.at}-${e.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
              <Event e={e} />
            </li>
          ))}
        </ol>
      </RecordSection>
    </RecordModal>
  );
}

/** Un geste de l'historique : ce qui s'est passé, qui, quand. */
function Event({ e }: { e: PlanEvent }) {
  const a = useModules().anticipation.plans;
  const w = usePlanWords();
  const fmt = useFormat();
  const status = e.status ? w.status(e.status) : "";
  const fields = (e.fields ?? []).map((f) => tpl(a.field[f], { version: e.version ?? "" })).join(a.list_sep);
  const what = {
    created: tpl(a.ev_created, { status, version: e.version ?? "" }),
    edited: tpl(a.ev_edited, { fields }),
    status: tpl(a.ev_status, { status }),
    triggered: a.ev_triggered,
    stood_down: e.total ? tpl(a.ev_stood_down_n, { n: fmt.n(e.done ?? 0), total: fmt.n(e.total) }) : a.ev_stood_down,
  }[e.kind];
  return (
    <div className="flex flex-col gap-0.5">
      <p dir="auto" className={`text-sm leading-snug text-fg [text-align:match-parent] ${e.kind === "triggered" || e.kind === "stood_down" ? "font-semibold" : ""}`}>
        {what}
        {e.incidentId && <span className="font-normal text-fg-2"> · {e.incidentId}</span>}
      </p>
      <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{tpl(a.by_at, { name: e.byName || e.by, when: fmt.dayTime(e.at) })}</p>
    </div>
  );
}
