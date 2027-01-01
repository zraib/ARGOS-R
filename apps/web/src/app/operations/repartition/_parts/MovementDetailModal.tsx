"use client";

// ============================================================================
// IRIS — fiche d'un convoi : où il en est, d'où vient sa position, ce qu'il
// porte, la demande à laquelle il répond, son historique, et les gestes du moment
//
// Prévu : départ, modification, annulation. En route : point de situation,
// arrivée, modification, annulation. Arrivé ou annulé : la fiche se lit
// seulement. Chaque côté conduit ses convois : le serveur dit, convoi par
// convoi, qui le conduit (`canConduct`) et qui le dit arrivé (`canReceive`).
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { ComposerSummary, FactList, RecordAction, RecordModal, RecordNote, RecordSection } from "@/components/console";
import { needHref } from "@/lib/nav";
import { isOpen, type TransportEvent, type TransportMovement } from "@/lib/transport";
import { MovementStatusPill, Punctuality, RoadPill, RoadWarnings, Route, meansText, transportFailureText, useDuration, type TransportDict } from "./MovementParts";

export type MovementGesture = "edit" | "report" | "cancel";

/** Ce que dit l'arrivée d'un mouvement, selon son état. */
export function useArrivalText(): (m: TransportMovement) => string {
  const tr = useModules().conduite.transport;
  const f = useFormat();
  const duree = useDuration();
  return (m) => {
    if (m.status === "planned") return tpl(tr.duration, { t: duree(m.durationMin) });
    if (m.status === "en_route") {
      const attendue = m.etaAt ? tpl(tr.expected, { time: f.dayTime(m.etaAt) }) : "";
      return [attendue, tpl(tr.remaining, { t: duree(m.etaMin) })].filter(Boolean).join(" · ");
    }
    if (m.status === "arrived" && m.arrivedAt) return tpl(tr.arrived_at, { time: f.dayTime(m.arrivedAt) });
    if (m.status === "cancelled" && m.cancelledAt) return tpl(tr.cancelled_at, { time: f.dayTime(m.cancelledAt) });
    return "—";
  };
}

export function MovementDetailModal({
  movement,
  onClose,
  onGesture,
}: {
  movement: TransportMovement | null;
  onClose: () => void;
  /** Ouvre la saisie d'un geste (la fiche se ferme). */
  onGesture: (g: MovementGesture, m: TransportMovement) => void;
}) {
  const mod = useModules();
  const tr = mod.conduite.transport;
  const f = useFormat();
  const arrival = useArrivalText();
  const duree = useDuration();
  const departTransport = useArgos((s) => s.departTransport);
  const arriveTransport = useArgos((s) => s.arriveTransport);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const fermer = () => {
    if (busy) return;
    setErreur(null);
    onClose();
  };

  const geste = async (kind: "depart" | "arrive", m: TransportMovement) => {
    if (busy) return;
    setBusy(true);
    setErreur(null);
    const r = kind === "depart" ? await departTransport(m.id) : await arriveTransport(m.id);
    setBusy(false);
    if (!r.ok) return setErreur(transportFailureText(r, tr));
    showToast(tpl(kind === "depart" ? tr.departed : tr.arrived, { id: m.id }));
  };

  const m = movement;
  if (!m) return null;
  const live = isOpen(m);
  return (
    <RecordModal
      title={`${m.id} · ${m.label}`}
      eyebrow={mod.fenetres.eb.transport}
      onClose={fermer}
      error={erreur}
      summary={
        <ComposerSummary
          code={m.id}
          title={m.label}
          marks={
            <>
              <MovementStatusPill status={m.status} />
              <Punctuality m={m} />
              <RoadPill m={m} />
            </>
          }
          facts={[
            { label: tr.f_kind, value: tr.kinds[m.kind] },
            { label: tr.f_incident, value: <span dir="ltr">{m.incidentId}</span> },
            ...(m.needId ? [{ label: tr.answers, value: <ScreenLink href={needHref(m.needId)} className="font-mono underline-offset-2 hover:text-accent hover:underline" text="font-mono">{m.needId}</ScreenLink> }] : []),
            { label: tr.col_arrival, value: arrival(m) },
          ]}
        />
      }
      actions={
        live && (m.canConduct || m.canReceive) && (
          <>
            {m.canConduct && m.status === "planned" && <RecordAction tone="main" label={tr.depart} disabled={busy} onClick={() => void geste("depart", m)} />}
            {m.canConduct && m.status === "en_route" && <RecordAction tone="main" label={tr.report} disabled={busy} onClick={() => onGesture("report", m)} />}
            {m.canReceive && m.status === "en_route" && <RecordAction label={tr.arrive} tone={m.canConduct ? undefined : "main"} disabled={busy} onClick={() => void geste("arrive", m)} />}
            {m.canConduct && (
              <>
                <RecordAction label={tr.edit} disabled={busy} onClick={() => onGesture("edit", m)} />
                <RecordAction tone="danger" label={tr.cancel} disabled={busy} onClick={() => onGesture("cancel", m)} />
              </>
            )}
          </>
        )
      }
    >
      <RoadWarnings m={m} />
      {m.discreet && <RecordNote>{tr.discreet_note}</RecordNote>}
      <RecordSection title={tr.col_route} side={<span dir="auto">{m.incidentTitle}</span>}>
        <p className="text-sm text-fg"><Route from={m.origin.label} to={m.destination.label} /></p>
        {(m.status === "en_route" || m.status === "arrived") && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40"><ProgressBar value={m.progress} fill="bg-sec" /></div>
            <span className="font-mono text-xs tabular-nums text-fg-2">{f.pct(m.progress)}</span>
            {m.status === "en_route" && m.progressBasis !== "none" && <span className="text-xs text-fg-3">{m.progressBasis === "position" ? tr.basis_position : tr.basis_time}</span>}
          </div>
        )}
        <FactList
          facts={[
            ...(m.discreet ? [] : [
              { label: tr.f_route, value: <span dir="auto">{m.route?.name ?? tr.route_unknown}</span> },
              { label: tr.col_means, value: <span dir="auto">{meansText(m, tr)}</span> },
            ]),
            ...(m.loads ?? []).map((l) => ({ label: l.label, value: f.n(l.qty) })),
            ...(!m.loads?.length && m.cargo ? [{ label: tr.f_cargo, value: <span dir="auto">{m.cargo}</span> }] : []),
            ...(m.departAt ? [{ label: tr.depart, value: f.dayTime(m.departAt) }] : []),
            ...(m.status === "en_route" && m.plannedEtaAt ? [{ label: tr.planned_arrival, value: f.dayTime(m.plannedEtaAt) }] : []),
            ...(m.position
              ? [{
                  label: tr.position,
                  value: (
                    <>
                      {tr.sources[m.position.source]} · {f.dayTime(m.position.at)}
                      <span dir="ltr" className="block font-mono text-xs text-fg-3">{`${m.position.ll[1]}, ${m.position.ll[0]}`}</span>
                    </>
                  ),
                }]
              : []),
            ...(m.lastReport ? [{ label: tr.last_report, value: <><bdi>{m.lastReport.byName}</bdi> · {f.dayTime(m.lastReport.at)}</> }] : []),
          ]}
        />
      </RecordSection>
      {(m.note || m.cancelNote) && (
        <RecordSection title={m.cancelNote ? tr.cancel_note : tr.f_note}>
          {[m.cancelNote, m.note].filter(Boolean).map((text) => (
            <p key={text} dir="auto" className="whitespace-pre-line break-words text-[13px] leading-relaxed text-fg [text-align:match-parent]">{text}</p>
          ))}
        </RecordSection>
      )}
      <RecordSection title={tr.history}>
        <ol className="flex flex-col gap-2 border-s border-line ps-3">
          {[...m.history].reverse().map((e, i) => (
            <li key={`${e.at}-${i}`} className="text-[13px]">
              <div className="text-fg">{eventText(e, tr, duree)}</div>
              <div className="text-xs text-fg-3">
                <span dir="auto">{e.byName}</span>
                {" · "}
                {f.dayTime(e.at)}
              </div>
              {e.note && <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{e.note}</p>}
            </li>
          ))}
        </ol>
      </RecordSection>
    </RecordModal>
  );
}

/** Ce que dit un geste de l'historique. */
function eventText(e: TransportEvent, tr: TransportDict, duree: (min: number) => string): string {
  if (e.kind === "changed") {
    const names = (e.fields ?? []).map((k) => (tr.fields as Record<string, string>)[k] ?? k);
    return tpl(tr.ev_changed, { fields: names.join(", ") });
  }
  if (e.kind === "report") {
    const bits = [tr.ev_report];
    if (e.etaMin !== undefined) bits.push(tpl(tr.ev_eta, { t: duree(e.etaMin) }));
    return bits.join(" · ");
  }
  const LABELS = { created: tr.ev_created, departed: tr.ev_departed, arrived: tr.ev_arrived, cancelled: tr.ev_cancelled } as const;
  return LABELS[e.kind];
}
