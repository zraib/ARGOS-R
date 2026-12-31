"use client";

// ============================================================================
// IRIS — les volets d'une fiche d'entité, et ceux que gagne un poste
//
// Le volet ouvert est dans l'adresse (`?volet=veh`) : il se partage, survit au
// rechargement, et une ligne de « Aujourd'hui » y mène. Sur le poste d'un
// responsable, « Aujourd'hui » passe devant, « Demandes » et « Comptes
// rendus » ferment la rangée ; les volets de la fiche restent les mêmes que
// pour un centre qui la lit.
// ============================================================================

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { usePoste } from "@/components/poste/PosteContext";
import { Today } from "@/components/poste/Today";
import { Requests } from "@/components/poste/Requests";
import { RequestModal } from "@/components/poste/RequestModal";
import { Reports, useMyReports } from "@/components/poste/Reports";
import { SitrepModal } from "@/components/poste/SitrepModal";
import { POSTE_TABS, type PosteAct, type Todo } from "@/lib/poste";
import type { RosterStatus } from "@/lib/store/slices/roster";

export interface RecordTab {
  value: string;
  label: ReactNode;
  count?: number;
  /** Un volet que le compte ne lit pas n'apparaît pas. */
  show?: boolean;
  content: () => ReactNode;
}

/** L'état d'une lecture qui n'a pas abouti, pour un volet. */
export type ReadStatus = RosterStatus;

export function RecordTabs({
  name,
  tabs,
  first,
  todos = [],
  onEdit,
  served = [],
  label,
}: {
  /** Le nom de l'entité, tel que le lisent ses demandes et ses comptes rendus. */
  name: string;
  tabs: readonly RecordTab[];
  /** Le volet ouvert quand l'adresse n'en nomme aucun (hors poste). */
  first?: string;
  /** Ce que la fiche demande de faire (lu sur un poste seulement). */
  todos?: readonly Todo[];
  /** Ouvre la fenêtre de modification de la fiche. */
  onEdit?: () => void;
  /** Les opérations que l'entité sert. */
  served?: readonly string[];
  label: string;
}) {
  const p = useModules().poste;
  const poste = usePoste();
  const asked = useSearchParams().get("volet");
  const path = usePathname();
  const panel = `volets-${useId().replace(/:/g, "")}`;
  const requests = useArgos((s) => s.myRequests);
  const loadMyRequests = useArgos((s) => s.loadMyRequests);
  const loadPosture = useArgos((s) => s.loadPosture);
  const [dialog, setDialog] = useState<"sitrep" | "request" | null>(null);
  const reportable = poste !== null && poste.kind !== "equipment";
  const reports = useMyReports(reportable ? poste.entityId : null);

  useEffect(() => {
    if (!poste) return;
    void loadMyRequests();
    void loadPosture();
  }, [poste, loadMyRequests, loadPosture]);

  const go = useCallback(
    (volet: string) => {
      const q = new URLSearchParams(window.location.search);
      q.set("volet", volet);
      window.history.replaceState(null, "", `${path}?${q.toString()}`);
    },
    [path],
  );

  const act = (a: PosteAct) => {
    if (a === "edit") onEdit?.();
    else setDialog(a);
  };

  // Ce qu'on attend, et ce qu'un hôpital doit à ses hôpitaux de campagne.
  const pending = requests ? requests.requests.filter((r) => r.status === "open").length + requests.received.filter((r) => r.canAnswer).length : undefined;
  const all: RecordTab[] = poste
    ? [
        {
          value: POSTE_TABS.today,
          label: p.tab_today,
          content: () => <Today todos={todos} served={served} reportable={reportable} last={reports.list?.[0]} onOpen={go} onAct={act} />,
        },
        ...tabs,
        { value: POSTE_TABS.requests, label: p.tab_requests, count: pending, content: () => <Requests name={name} onAsk={() => setDialog("request")} /> },
        ...(reportable
          ? [{ value: POSTE_TABS.reports, label: p.tab_reports, count: reports.list?.length, content: () => <Reports reports={reports} onPublish={() => setDialog("sitrep")} /> }]
          : []),
      ]
    : [...tabs];
  const shown = all.filter((t) => t.show !== false);
  const start = poste ? POSTE_TABS.today : first;
  const current = shown.find((t) => t.value === asked) ?? shown.find((t) => t.value === start) ?? shown[0];
  if (!current) return null;
  const options: SegmentedOption<string>[] = shown.map(({ value, label: l, count }) => ({ value, label: l, count }));

  return (
    <>
      {options.length > 1 && <Segmented options={options} value={current.value} onChange={go} label={poste ? p.tabs : label} controls={panel} className="max-w-full self-start" />}
      <div {...(options.length > 1 ? { id: panel, role: "tabpanel", "aria-labelledby": `${panel}-${current.value}` } : {})} className="flex min-w-0 flex-col gap-4">
        {current.content()}
      </div>
      {poste && dialog === "request" && <RequestModal kind={poste.kind} name={name} served={served} onClose={() => setDialog(null)} onSent={() => go(POSTE_TABS.requests)} />}
      {reportable && dialog === "sitrep" && (
        <SitrepModal kind={poste.kind} entityId={poste.entityId} name={name} onClose={() => setDialog(null)} onSent={reports.reload} />
      )}
    </>
  );
}
