"use client";

// ============================================================================
// IRIS — Formulaires ICS (ADR 0022, 0093)
//
// Le dossier de commandement de l'opération choisie dans le bandeau. Sans elle,
// l'écran les propose toutes. Le formulaire ouvert est dans l'adresse
// (`?fiche=FI-3`) : une alerte y mène, un lien se partage.
// ============================================================================

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback } from "react";
import { FormsIndex } from "@/components/ics/FormsIndex";
import { OperationForms } from "@/components/ics/OperationForms";
import { useForms } from "@/components/ics/useForms";
import { useFollowed } from "@/components/operations/useFollowed";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";

export default function IcsPage() {
  return (
    <Suspense fallback={null}>
      <Forms />
    </Suspense>
  );
}

function Forms() {
  const m = useModules();
  const c = m.conduite.ics;
  const path = usePathname();
  const asked = useSearchParams().get("fiche");
  const followed = useFollowed();
  const { board, status, load } = useForms();
  const open = useCallback(
    (id: string | null) => {
      const q = new URLSearchParams(window.location.search);
      if (id) q.set("fiche", id);
      else q.delete("fiche");
      const tail = q.toString();
      window.history.replaceState(null, "", tail ? `${path}?${tail}` : path);
    },
    [path],
  );

  if (!board) {
    if (status === "denied") return <EmptyState carte label={c.err_denied} />;
    if (status !== "error") return <EmptyState carte label={c.loading} />;
    return (
      <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
        <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
        <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{c.load_error}</p>
        <button type="button" className="btn-secondaire text-sm" onClick={() => void load()}>
          <Icon path={UI_ICONS.refresh} size={14} />
          {m.conduite.retry}
        </button>
      </div>
    );
  }
  return followed ? <OperationForms key={followed.id} incident={followed} asked={asked} onOpen={open} /> : <FormsIndex />;
}
