"use client";

// ============================================================================
// IRIS — le tableau ORSEC (ADR 0018, 0084)
//
// De haut en bas, ce qu'on demande en entrant dans la salle de crise : où en
// sont l'alerte et le plan ; qui commande, à chaque échelon ; ce que les plans
// déclenchés attendent encore ; ce qu'il reste de marge ; ce qui a été décidé ;
// ce que la crise a coûté. Le serveur tient le plan, l'organigramme, la
// permanence et la main courante ; le reste se lit sur ses sources.
// ============================================================================

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useArgos, useModules } from "@/lib/store";
import { DashGrid, SPAN } from "@/components/dashboards/DashPanel";
import { useNow } from "@/components/incidents/useNow";
import { TriggeredPlans } from "@/components/plans/TriggeredPlans";
import { usePlans } from "@/components/plans/usePlans";
import { UI_ICONS } from "@/lib/icons";
import { entrerPleinEcran } from "@/lib/kiosque";
import { Notice } from "@/app/administration/_parts/AdminUI";
import { CommandChart } from "./_parts/CommandChart";
import { DutyPanel } from "./_parts/DutyPanel";
import { JournalPanel } from "./_parts/JournalPanel";
import { MarginPanel } from "./_parts/MarginPanel";
import { StateBar } from "./_parts/StateBar";
import { TollPanel } from "./_parts/TollPanel";

/** Le tableau seul sur le mur de la salle de crise : ni menus ni saisie, tout en plus grand. Échap en sort. */
function Wall({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return createPortal(
    <div data-mur className="fixed inset-x-0 bottom-0 top-[var(--bandeau)] z-[80] overflow-y-auto bg-app p-6 font-sans text-fg" style={{ zoom: 1.25 }}>
      {children}
    </div>,
    document.body,
  );
}

export default function OrsecPage() {
  const m = useModules();
  const a = m.anticipation;
  const kept = useArgos((s) => s.orsecBoard);
  const status = useArgos((s) => s.orsecStatus);
  const loadOrsec = useArgos((s) => s.loadOrsec);
  const permissions = useArgos((s) => s.permissions);
  const { plans: register, read } = usePlans();
  const now = useNow(30_000);
  const [wall, setWall] = useState(false);
  const close = useCallback(() => setWall(false), []);
  // Relu à l'ouverture et quand les droits du compte changent ; le flux temps réel le tient ensuite.
  useEffect(() => {
    void loadOrsec();
  }, [loadOrsec, permissions]);

  // Sur le mur, le tableau se lit : aucun geste n'y est proposé.
  const board = useMemo(() => (kept && wall ? { ...kept, canRecord: false, canManage: false, canOrganise: false } : kept), [kept, wall]);
  const plans = useMemo(() => (wall ? register.map((p) => ({ ...p, actions: p.actions.map((x) => ({ ...x, mayDo: false })) })) : register), [register, wall]);

  const content = (
    <DashGrid>
      <StateBar
        board={board}
        wall={wall}
        onWall={() => {
          if (!wall) void entrerPleinEcran();
          setWall(!wall);
        }}
      />
      {board && <CommandChart board={board} />}
      {!board && status === "error" && (
        <div className={SPAN.full}>
          <Notice tone="danger" icon={UI_ICONS.alert} role="alert" action={<button type="button" className="btn-secondaire cible-tactile text-xs" onClick={() => void loadOrsec()}>{a.retry}</button>}>
            {a.orsec.load_error}
          </Notice>
        </div>
      )}
      {!board && status !== "error" && status !== "denied" && <p role="status" className={`text-sm text-fg-3 ${SPAN.full}`}>{a.orsec.loading}</p>}
      {read && <TriggeredPlans plans={plans} now={now} className={SPAN.large} />}
      <MarginPanel className={read ? SPAN.small : SPAN.full} />
      {board && <JournalPanel board={board} className={SPAN.large} />}
      <div className={`flex flex-col gap-3 lg:gap-4 ${board ? SPAN.small : SPAN.full}`}>
        <TollPanel />
        {board && <DutyPanel board={board} />}
      </div>
    </DashGrid>
  );
  return wall ? <Wall onClose={close}>{content}</Wall> : content;
}
