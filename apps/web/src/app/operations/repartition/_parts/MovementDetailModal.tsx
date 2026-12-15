"use client";

// ============================================================================
// IRIS — fiche d'un mouvement de transport : où il en est, d'où vient sa
// position, ce qu'il porte, son historique, et les gestes du moment
//
// Prévu : départ, modification, annulation. En route : point de situation,
// arrivée, modification, annulation. Arrivé ou annulé : la fiche se lit
// seulement. Les gestes n'apparaissent qu'à un compte qui peut les faire
// (`canEdit`, dit par le serveur).
// ============================================================================

import { useState, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { FieldError } from "@/app/administration/_parts/AdminUI";
import type { TransportEvent, TransportMovement } from "@/lib/transport";
import { MovementStatusPill, Punctuality, Route, meansText, transportFailureText, useDuration, type TransportDict } from "./MovementParts";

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
  canEdit,
  onClose,
  onGesture,
}: {
  movement: TransportMovement | null;
  canEdit: boolean;
  onClose: () => void;
  /** Ouvre la saisie d'un geste (la fiche se ferme). */
  onGesture: (g: MovementGesture, m: TransportMovement) => void;
}) {
  const tr = useModules().conduite.transport;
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
  return (
    <Modal open={m !== null} title={m ? `${m.id} · ${m.label}` : ""} onClose={fermer} size="lg">
      {m && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <MovementStatusPill status={m.status} />
            <Punctuality m={m} />
            <span className="text-xs text-fg-2">{tr.kinds[m.kind]}</span>
            <span className="text-xs text-fg-3">·</span>
            <span className="font-mono text-xs text-fg-2">{m.incidentId}</span>
            <span dir="auto" className="min-w-0 truncate text-xs text-fg-3">{m.incidentTitle}</span>
          </div>

          <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-[13px] sm:grid-cols-2">
            <Line label={tr.col_route} wide>
              <Route from={m.origin.label} to={m.destination.label} />
            </Line>
            <Line label={tr.col_means} wide>
              <span dir="auto">{meansText(m, tr)}</span>
            </Line>
            {m.cargo && (
              <Line label={tr.f_cargo}>
                <span dir="auto">{m.cargo}</span>
              </Line>
            )}
            <Line label={tr.col_arrival}>{arrival(m)}</Line>
            {m.departAt && <Line label={tr.depart}>{f.dayTime(m.departAt)}</Line>}
            {m.status === "en_route" && m.plannedEtaAt && <Line label={tr.planned_arrival}>{f.dayTime(m.plannedEtaAt)}</Line>}
            {(m.status === "en_route" || m.status === "arrived") && (
              <Line label={tr.col_progress} wide>
                <div className="flex items-center gap-2">
                  <div className="w-32"><ProgressBar value={m.progress} fill="bg-accent-fill" /></div>
                  <span className="font-mono text-xs tabular-nums text-fg-2">{f.pct(m.progress)}</span>
                  {m.status === "en_route" && m.progressBasis !== "none" && (
                    <span className="text-xs text-fg-3">{m.progressBasis === "position" ? tr.basis_position : tr.basis_time}</span>
                  )}
                </div>
              </Line>
            )}
            {m.position && (
              <Line label={tr.position} wide>
                {tr.sources[m.position.source]} · {f.dayTime(m.position.at)}
                <span dir="ltr" className="block font-mono text-xs text-fg-3 [text-align:match-parent]">{`${m.position.ll[1]}, ${m.position.ll[0]}`}</span>
              </Line>
            )}
            {m.lastReport && (
              <Line label={tr.last_report} wide>
                <bdi>{m.lastReport.byName}</bdi> · {f.dayTime(m.lastReport.at)}
              </Line>
            )}
            {m.note && (
              <Line label={tr.f_note} wide>
                <span dir="auto">{m.note}</span>
              </Line>
            )}
            {m.cancelNote && (
              <Line label={tr.cancel_note} wide>
                <span dir="auto">{m.cancelNote}</span>
              </Line>
            )}
          </dl>

          {canEdit && (m.status === "planned" || m.status === "en_route") && (
            <div className="flex flex-wrap gap-2">
              {m.status === "planned" ? (
                <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={busy} aria-busy={busy} onClick={() => void geste("depart", m)}>
                  {tr.depart}
                </button>
              ) : (
                <>
                  <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={busy} onClick={() => onGesture("report", m)}>
                    {tr.report}
                  </button>
                  <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" disabled={busy} aria-busy={busy} onClick={() => void geste("arrive", m)}>
                    {tr.arrive}
                  </button>
                </>
              )}
              <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" disabled={busy} onClick={() => onGesture("edit", m)}>
                {tr.edit}
              </button>
              <button type="button" className="btn-danger text-sm max-lg:min-h-[44px] sm:ms-auto" disabled={busy} onClick={() => onGesture("cancel", m)}>
                {tr.cancel}
              </button>
            </div>
          )}
          {erreur && <FieldError>{erreur}</FieldError>}

          <section aria-labelledby={`hist-${m.id}`}>
            <h3 id={`hist-${m.id}`} className="surtitre mb-2">{tr.history}</h3>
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
          </section>
        </div>
      )}
    </Modal>
  );
}

function Line({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
      <dt className="text-[11px] text-fg-3">{label}</dt>
      <dd className="break-words text-fg [text-align:match-parent]">{children}</dd>
    </div>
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
