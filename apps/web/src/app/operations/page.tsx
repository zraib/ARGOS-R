"use client";

// ============================================================================
// IRIS — l'accueil d'Opérations (ADR 0089)
//
// Quatre regards sur les mêmes opérations, chacun à son adresse (`?vue=`) : la
// carte et la liste avec ce que chacune attend ; le dispositif militaire région
// par région ; ce que la semaine leur prépare ; le bilan du pays. Un onglet que
// le serveur refuserait de remplir ne se montre pas.
// ============================================================================

import { Suspense } from "react";
import { OperationsAhead } from "@/components/anticipation/OperationsAhead";
import { useWatch } from "@/components/anticipation/useWatch";
import { CommandBoard } from "@/components/command/CommandBoard";
import { SignalButton } from "@/components/command/SignalButton";
import { useView } from "@/components/dashboards/useView";
import { NationalBoard } from "@/components/operations/NationalBoard";
import { OperationsBoard } from "@/components/operations/OperationsBoard";
import { SectionLanding } from "@/components/sections/SectionLanding";
import { Icon } from "@/components/ui/Icon";
import { Segmented } from "@/components/ui/Segmented";
import { operationsAhead, threatened } from "@/lib/anticipation/ahead";
import { filterActiveIncidents } from "@/lib/derive";
import { UI_ICONS } from "@/lib/icons";
import { moduleEnabled } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import { useNavContext } from "@/lib/useNavContext";
import { useCan } from "@/lib/usePermissions";

const VIEWS = ["operations", "dispositif", "avenir", "bilan"] as const;
type View = (typeof VIEWS)[number];

export default function OperationsPage() {
  return (
    <SectionLanding area="operations">
      <Suspense fallback={null}>
        <Views />
      </Suspense>
    </SectionLanding>
  );
}

function Views() {
  const m = useModules();
  const p = m.pilotage.tabs;
  const openWizard = useArgos((s) => s.openWizard);
  const canDeclare = useCan("incidents:create");
  const incidents = useArgos((s) => s.incidents);
  const [asked, setView] = useView<View>(VIEWS, "operations");
  // Le dispositif de tout le pays et son bilan reviennent à ceux qui le coordonnent.
  const nav = useNavContext();
  const national = useCan("dashboard:view") && moduleEnabled("dashboard", nav);
  const { watch, status } = useWatch();
  const ongoing = filterActiveIncidents(incidents);
  const hot = watch ? threatened(operationsAhead(ongoing, watch)).length : 0;
  const open: Record<View, boolean> = { operations: true, dispositif: national, avenir: status !== "denied", bilan: national };
  const view = open[asked] ? asked : "operations";
  const label: Record<View, string> = { operations: p.operations, dispositif: p.command, avenir: p.ahead, bilan: p.national };
  const count: Partial<Record<View, number>> = { operations: ongoing.length, ...(hot > 0 ? { avenir: hot } : {}) };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<View>
          label={p.label}
          value={view}
          onChange={setView}
          options={VIEWS.filter((v) => open[v]).map((v) => ({ value: v, label: label[v], ...(count[v] === undefined ? {} : { count: count[v] }) }))}
        />
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>*]:flex-auto">
          <SignalButton />
          {canDeclare && (
            <button type="button" className="btn-primaire cible-tactile justify-center whitespace-nowrap text-sm" onClick={() => openWizard()}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {m.shell.hub_declare}
            </button>
          )}
        </div>
      </div>
      {view === "operations" && <OperationsBoard />}
      {view === "dispositif" && <CommandBoard />}
      {view === "avenir" && <OperationsAhead operations={ongoing} />}
      {view === "bilan" && <NationalBoard />}
    </div>
  );
}
