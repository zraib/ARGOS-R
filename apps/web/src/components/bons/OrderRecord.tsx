"use client";

// ============================================================================
// IRIS — un bon de travail : ce qu'il demande, qui doit agir, et les gestes de
// celui qui le lit
//
// La logistique approuve, vérifie ou renvoie ; l'unité désigne, commence et
// rend le travail (ADR 0066). Désigner, renvoyer et annuler se disent en
// toutes lettres : ils ont leur fenêtre.
// ============================================================================

import { useEffect, useId, useState, type ReactNode } from "react";
import { AreaField, ComposerModal, ComposerStep, ComposerSummary, Delta, FactList, RecordAction, RecordModal, RecordNote, RecordSection, TextField } from "@/components/console";
import { useSave } from "@/components/console/useSave";
import { OrderComposer } from "@/components/bons/OrderComposer";
import { OrderDue, PriorityPill, StatusPill, useDue, useOrderDesk } from "@/components/bons/OrderParts";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { damageHref, incidentHref } from "@/lib/nav";
import { hasPermission } from "@/lib/permissions";
import { useArgos, useModules } from "@/lib/store";
import { ROSTER_READ } from "@/lib/store/slices/roster";
import { useMyPermissions } from "@/lib/usePermissions";
import { useReading } from "@/lib/useReading";
import { deadlineOf, isLate, orderActs, type WorkOrder } from "@/lib/workorders";

interface Props {
  order: WorkOrder;
  onClose: () => void;
  /** Un geste est passé : relire les bons. */
  onChanged: () => void;
}

export function OrderRecord({ order, onClose, onChanged }: Props) {
  const m = useModules();
  const b = m.bons;
  const { when } = useFormat();
  const { desk } = useOrderDesk();
  const holds = hasPermission(useMyPermissions(), "workorders:update");
  const showToast = useArgos((s) => s.showToast);
  const seesIncident = useArgos((s) => s.incidents.some((i) => i.id === order.incidentId));
  const place = useArgos((s) => s.damageBoard?.assessments.find((d) => d.id === order.damageId));
  const loadDamage = useArgos((s) => s.loadDamage);
  useEffect(() => {
    if (order.damageId) void loadDamage();
  }, [order.damageId, loadDamage]);
  const due = useDue();
  const { busy, error, save } = useSave();
  const [mode, setMode] = useState<"view" | "assign" | "edit" | "back" | "cancel">("view");

  const changed = (said: string = b.updated) => {
    setMode("view");
    showToast(said);
    onChanged();
  };
  if (mode === "assign") return <AssignWindow order={order} onClose={() => setMode("view")} onDone={() => changed()} />;
  if (mode === "edit") return <OrderComposer order={order} onClose={() => setMode("view")} onSaved={changed} />;
  if (mode === "back" || mode === "cancel") return <ReasonWindow order={order} act={mode} onClose={() => setMode("view")} onDone={() => changed()} />;

  const acts = orderActs(order, desk);
  const { next } = acts;
  // Sans exécutant, le geste attendu est d'en désigner un.
  const naming = acts.assign && !order.assignee && order.status !== "requested";
  const cancelLabel = order.status !== "requested" ? b.act.cancel : desk === "unit" ? b.act.withdraw : b.act.refuse;
  return (
    <RecordModal
      size="lg"
      title={order.subject}
      eyebrow={m.fenetres.eb.order}
      onClose={onClose}
      error={error}
      summary={<OrderSummaryCard order={order} facts={[{ label: b.col.due, value: <OrderDue order={order} /> }]} />}
      actions={
        holds && (
          <>
            {next && <RecordAction tone="main" label={b.act[next as keyof typeof b.act]} disabled={busy} onClick={() => void save(() => api.changeOrderStatus(order.id, next), changed)} />}
            {acts.sendBack && <RecordAction label={b.act.back} disabled={busy} onClick={() => setMode("back")} />}
            {acts.assign && <RecordAction tone={naming ? "main" : "other"} label={order.assignee ? b.act.reassign : b.act.assign} disabled={busy} onClick={() => setMode("assign")} />}
            {acts.amend && <RecordAction label={b.act.edit} disabled={busy} onClick={() => setMode("edit")} />}
            {acts.cancel && <RecordAction tone="danger" label={cancelLabel} disabled={busy} onClick={() => setMode("cancel")} />}
          </>
        )
      }
    >
      <RecordNote warn={isLate(order) || !!order.returnReason}>
        {isLate(order) && <span className="block font-semibold">{tpl(b.late_since, { when: due(order.sla) })}</span>}
        {order.returnReason && <span dir="auto" className="block font-semibold [text-align:match-parent]">{tpl(b.back_said, { reason: order.returnReason })}</span>}
        {b.awaits[order.status]}
      </RecordNote>
      <RecordSection title={b.step_work}>
        <FactList
          facts={[
            { label: b.col.unit, value: <span dir="auto">{order.unit}</span> },
            { label: b.col.assignee, value: <span dir="auto">{order.assignee || b.unassigned}</span> },
            // Un bon d'avant l'ADR 0066 ne porte qu'une heure écrite.
            { label: b.col.created, value: deadlineOf(order.created) === null ? order.created : when(order.created) },
            ...(order.incidentId || order.incidentElsewhere ? [{ label: b.col.incident, value: order.incidentId ? <span dir="ltr" className="font-mono text-xs">{order.incidentId}</span> : b.incident_hidden }] : []),
            ...(place ? [{ label: b.col.place, value: <bdi>{`${place.building}, ${place.zone}`}</bdi> }] : []),
            ...(order.cancelReason ? [{ label: b.col.cancel, value: <span dir="auto">{order.cancelReason}</span> }] : []),
          ]}
        />
        {(seesIncident || place) && (
          <div className="grid gap-2 sm:grid-cols-2">
            {place && <RecordAction icon={NAV_ICONS.damage} label={b.act.damage} href={damageHref(place.id)} />}
            {order.incidentId && seesIncident && <RecordAction icon={UI_ICONS.target} label={b.act.incident} href={incidentHref(order.incidentId)} />}
          </div>
        )}
      </RecordSection>
    </RecordModal>
  );
}

function OrderSummaryCard({ order, facts }: { order: WorkOrder; facts: { label: string; value: ReactNode }[] }) {
  return (
    <ComposerSummary
      code={order.id}
      title={order.subject}
      marks={
        <>
          <StatusPill order={order} size="sm" />
          <PriorityPill order={order} size="sm" />
        </>
      }
      facts={facts}
    />
  );
}

/** Désigner l'exécutant : la liste de l'unité aide à l'écrire, quand le compte la lit. */
function AssignWindow({ order, onClose, onDone }: { order: WorkOrder; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const b = m.bons;
  const list = useId();
  const { busy, error, save } = useSave();
  const [name, setName] = useState(order.assignee);
  const reads = hasPermission(useMyPermissions(), ROSTER_READ.unit.members);
  const said = name.trim();
  const ready = said !== "" && said !== order.assignee;
  return (
    <ComposerModal
      size="lg"
      title={order.assignee ? b.act.reassign : b.act.assign}
      eyebrow={m.fenetres.eb.order}
      onClose={onClose}
      onSubmit={() => void save(() => api.assignOrder(order.id, said), onDone)}
      submitLabel={order.assignee ? b.act.reassign : b.act.assign}
      busy={busy}
      error={error}
      checks={[{ key: "name", label: b.ck.assignee, ok: ready }]}
      preview={<OrderSummaryCard order={order} facts={[{ label: b.col.assignee, value: <Delta from={order.assignee || b.unassigned} to={said || b.unassigned} /> }]} />}
    >
      <ComposerStep index={1} last title={b.col.assignee} done={ready}>
        <TextField hideLabel label={b.col.assignee} list={list} maxLength={120} value={name} placeholder={b.assignee_ph} onChange={setName} />
        {order.unitId && reads && <MemberNames id={list} unitId={order.unitId} />}
      </ComposerStep>
    </ComposerModal>
  );
}

function MemberNames({ id, unitId }: { id: string; unitId: string }) {
  const { data } = useReading(unitId, (unit) => api.getMembers("unit", unit), 0);
  return (
    <datalist id={id}>
      {data?.members.map((x) => (
        <option key={x.id} value={[x.grade, x.nom].filter(Boolean).join(" ")} />
      ))}
    </datalist>
  );
}

/** Renvoyer un travail ou annuler un bon : l'autre lit pourquoi. */
function ReasonWindow({ order, act, onClose, onDone }: { order: WorkOrder; act: "back" | "cancel"; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const b = m.bons;
  const { desk } = useOrderDesk();
  const { busy, error, save } = useSave();
  const [reason, setReason] = useState("");
  const said = reason.trim();
  const back = act === "back";
  const title = back ? b.act.back : order.status !== "requested" ? b.act.cancel : desk === "unit" ? b.act.withdraw : b.act.refuse;
  const label = back ? b.back_reason : b.cancel_reason;
  return (
    <ComposerModal
      danger={!back}
      size="lg"
      title={title}
      eyebrow={m.fenetres.eb.order}
      onClose={onClose}
      onSubmit={() => void save(() => (back ? api.changeOrderStatus(order.id, "inprogress", said) : api.cancelOrder(order.id, said)), onDone)}
      submitLabel={title}
      submitIcon={back ? undefined : UI_ICONS.close}
      busy={busy}
      error={error}
      checks={[{ key: "reason", label: b.ck.reason, ok: said !== "" }]}
      preview={<OrderSummaryCard order={order} facts={[]} />}
    >
      <ComposerStep index={1} last title={label} done={said !== ""}>
        <AreaField hideLabel label={label} value={reason} maxLength={back ? 200 : 120} onChange={setReason} />
      </ComposerStep>
    </ComposerModal>
  );
}
