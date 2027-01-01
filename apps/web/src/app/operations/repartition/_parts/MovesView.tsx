"use client";

// ============================================================================
// IRIS — vue « Convois » de la répartition : les convois tenus par le serveur
// (ADR 0028, 0094)
//
// Deux listes : à suivre (en route d'abord, par arrivée attendue, puis
// prévus) et terminés (arrivés, annulés). Chaque ligne ouvre la fiche du
// convoi, d'où partent les gestes. Les positions et les temps restants
// sont ceux que le serveur calcule à la lecture : l'écran relit la liste
// chaque minute tant qu'il est ouvert, et à chaque geste d'un autre poste.
// ============================================================================

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Segmented } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MUTED, TD_MONO } from "@/components/ui/Table";
import { EmptyState } from "@/components/ui/EmptyState";
import { UI_ICONS } from "@/lib/icons";
import { MOVEMENTS_HREF } from "@/lib/nav";
import { splitMovements, type TransportMovement } from "@/lib/transport";
import { MovementStatusPill, Punctuality, RoadPill, Route, meansText } from "./MovementParts";
import { MovementDetailModal, useArrivalText, type MovementGesture } from "./MovementDetailModal";
import { MovementFormModal } from "./MovementFormModal";
import { CancelMovementModal, ReportModal } from "./MovementGestureModals";

type Tab = "open" | "closed";
/** Relecture tant que la vue est ouverte : les positions estimées et les temps restants avancent avec l'heure. */
const REFRESH_MS = 60_000;

export function MovesView({ scope, defaultIncident, asked }: { /** L'opération suivie : ses mouvements seulement. */ scope: string | null; defaultIncident: string; /** Le mouvement qu'une alerte ou la carte demande d'ouvrir. */ asked?: string | null }) {
  const m0 = useModules();
  const tr = m0.conduite.transport;
  const f = useFormat();
  const arrival = useArrivalText();
  const board = useArgos((s) => s.transportBoard);
  const status = useArgos((s) => s.transportStatus);
  const loadTransport = useArgos((s) => s.loadTransport);

  useEffect(() => {
    const id = window.setInterval(() => void loadTransport(), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [loadTransport]);

  // Les itinéraires qu'un convoi peut suivre (ADR 0073).
  const loadTracings = useArgos((s) => s.loadTracings);
  useEffect(() => {
    void loadTracings();
  }, [loadTracings]);

  const { open, closed } = useMemo(() => splitMovements((board?.movements ?? []).filter((x) => !scope || x.incidentId === scope)), [board, scope]);
  const [tab, setTab] = useState<Tab>("open");
  const list = tab === "open" ? open : closed;

  // La fiche suit le mouvement choisi dans la liste relue : elle reste à jour.
  const [selId, setSelId] = useState<string | null>(null);
  useEffect(() => {
    if (asked) setSelId(asked);
  }, [asked]);
  const [gesture, setGesture] = useState<{ kind: MovementGesture | "new"; id: string | null } | null>(null);
  const find = (id: string | null) => (id ? board?.movements.find((m) => m.id === id) ?? null : null);
  const selected = find(selId);
  const target = gesture ? find(gesture.id) : null;

  const ouvrir = (m: TransportMovement) => setSelId(m.id);
  // La fiche fermée quitte l'adresse : la même alerte la rouvre.
  const router = useRouter();
  const fermer = () => {
    setSelId(null);
    if (asked) router.replace(MOVEMENTS_HREF, { scroll: false });
  };
  const onGesture = (g: MovementGesture, m: TransportMovement) => {
    setSelId(null);
    setGesture({ kind: g, id: m.id });
  };
  const finGeste = () => {
    // Après un geste, la fiche du mouvement revient : on voit ce qui a changé.
    const id = gesture?.id ?? null;
    setGesture(null);
    if (id) setSelId(id);
  };

  const empty = tab === "open" ? tr.empty_open : tr.empty_closed;
  const nomme = (m: TransportMovement) => tpl(tr.open_named, { label: m.label });

  return (
    <Panel
      title={tr.title}
      subtitle={tr.hint}
      actions={
        board?.canCreate ? (
          <button type="button" className="btn-secondaire whitespace-nowrap px-3 py-1.5 text-xs max-lg:min-h-[44px]" onClick={() => setGesture({ kind: "new", id: null })}>
            <Icon path={UI_ICONS.plus} size={13} strokeWidth={2.4} />
            {tr.new}
          </button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        <Segmented<Tab>
          label={tr.tabs}
          value={tab}
          onChange={setTab}
          options={[
            { value: "open", label: tr.tab_open, count: open.length },
            { value: "closed", label: tr.tab_closed, count: closed.length },
          ]}
        />

        {board === null && status === "error" && <EmptyState carte label={tr.load_error} />}
        {board !== null && list.length === 0 && <EmptyState carte label={empty} />}

        {list.length > 0 && (
          <div className="hidden md:block">
            <Table caption={tr.title} headers={[m0.common.ref, tr.col_movement, tr.check_load, tr.col_route, tr.col_progress, tr.col_arrival, tr.col_status]}>
              {list.map((m) => (
                <tr key={m.id} className={TR}>
                  <td className={`${TD_MONO} whitespace-nowrap`}>{m.id}</td>
                  <td className={TD}>
                    <button type="button" className="text-start font-medium text-fg hover:text-accent hover:underline" aria-label={nomme(m)} onClick={() => ouvrir(m)}>
                      <span dir="auto">{m.label}</span>
                    </button>
                    <div className="text-xs text-fg-3">
                      {tr.kinds[m.kind]} · <span className="font-mono">{m.incidentId}</span>
                      {m.needId && <> · {tr.answers} <span className="font-mono">{m.needId}</span></>}
                    </div>
                  </td>
                  <td dir="auto" className={`${TD_MUTED} max-w-[16rem] [text-align:match-parent]`}>{m.cargo || meansText(m, tr)}</td>
                  <td className={TD_MUTED}><Route from={m.origin.label} to={m.destination.label} /></td>
                  <td className={TD}>
                    {m.status === "en_route" || m.status === "arrived" ? (
                      <div className="flex items-center gap-2">
                        <div className="w-20"><ProgressBar value={m.progress} fill="bg-accent-fill" /></div>
                        <span className="font-mono text-xs tabular-nums text-fg-2">{f.pct(m.progress)}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-fg-3">—</span>
                    )}
                  </td>
                  <td className={`${TD_MUTED} tabular-nums`}>{arrival(m)}</td>
                  <td className={TD}>
                    <div className="flex flex-col items-start gap-1">
                      <MovementStatusPill status={m.status} size="sm" />
                      <Punctuality m={m} />
                      <RoadPill m={m} />
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          </div>
        )}

        {/* Sous md : une carte par mouvement — mêmes données que le tableau. */}
        <ul className="flex flex-col gap-2 md:hidden">
          {list.map((m) => (
            <li key={m.id}>
              <button type="button" className="carte flex w-full flex-col gap-2 p-3 text-start" aria-label={nomme(m)} onClick={() => ouvrir(m)}>
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-fg-2">{m.id}</div>
                    <div dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{m.label}</div>
                    <div className="text-xs text-fg-3">{tr.kinds[m.kind]}{m.needId && <> · {tr.answers} <span className="font-mono">{m.needId}</span></>}</div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <MovementStatusPill status={m.status} size="sm" />
                    <Punctuality m={m} />
                    <RoadPill m={m} />
                  </div>
                </div>
                <div className="text-[13px] text-fg-2"><Route from={m.origin.label} to={m.destination.label} /></div>
                <div dir="auto" className="w-full text-xs text-fg-3 [text-align:match-parent]">{m.cargo || meansText(m, tr)}</div>
                <div className="text-xs tabular-nums text-fg-2">{arrival(m)}</div>
                {(m.status === "en_route" || m.status === "arrived") && (
                  <div className="w-full">
                    <div className="mb-1 flex items-center justify-between text-xs text-fg-3">
                      <span>{tr.col_progress}</span>
                      <span className="font-mono tabular-nums text-fg-2">{f.pct(m.progress)}</span>
                    </div>
                    <ProgressBar value={m.progress} fill="bg-accent-fill" />
                  </div>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <MovementDetailModal movement={selected} onClose={fermer} onGesture={onGesture} />
      <MovementFormModal
        open={gesture?.kind === "new" || (gesture?.kind === "edit" && target !== null)}
        movement={gesture?.kind === "edit" ? target : null}
        defaultIncident={defaultIncident}
        onClose={finGeste}
        onSaved={(id) => {
          setGesture(null);
          setTab("open");
          setSelId(id);
        }}
      />
      <ReportModal movement={gesture?.kind === "report" ? target : null} onClose={finGeste} />
      <CancelMovementModal movement={gesture?.kind === "cancel" ? target : null} onClose={finGeste} />
    </Panel>
  );
}
