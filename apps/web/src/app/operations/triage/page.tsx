"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { FilterChips } from "@/components/console";
import { useScope } from "@/components/operations/useFollowed";
import { TriageDesk } from "@/components/triage/TriageDesk";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { placesServed } from "@/lib/triage";

export default function TriagePage() {
  return (
    <Suspense fallback={null}>
      <Triage />
    </Suspense>
  );
}

/**
 * Triage de masse (ADR 0021, 0048). Chaque point sert une opération ou trie
 * l'entrée d'un hôpital de campagne : l'écran se lit pour toutes à la fois ou
 * pour une seule. La fiche ouverte est dans l'adresse (`?fiche=TV-12`), une
 * alerte y mène.
 */
function Triage() {
  const m = useModules();
  const c = m.conduite.triage;
  const e = m.evacuation;
  const f = useFormat();
  const path = usePathname();
  const asked = useSearchParams();
  const board = useArgos((s) => s.triageBoard);
  const status = useArgos((s) => s.triageStatus);
  const loadTriage = useArgos((s) => s.loadTriage);
  const permissions = useArgos((s) => s.permissions);
  // L'opération se choisit dans le bandeau ; ici, un hôpital de campagne, dont l'entrée trie pour plusieurs.
  const scope = useScope(board?.victims.find((v) => v.id === asked.get("fiche"))?.incidentId);
  const [hospital, setHospital] = useState("all");

  // Relu à l'ouverture et quand les droits du rôle arrivent ou changent ; les
  // autres postes le font relire par le flux temps réel.
  useEffect(() => {
    void loadTriage();
  }, [loadTriage, permissions]);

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

  const hospitals = useMemo(() => (board ? placesServed(board).filter((p) => p.kind === "field_hospital") : []), [board]);
  const place = scope ? { kind: "incident" as const, id: scope } : (hospitals.find((p) => p.id === hospital) ?? null);

  if (!board) {
    if (status === "denied") return <EmptyState carte label={c.err_denied} />;
    if (status !== "error") return <EmptyState carte label={c.loading} />;
    return (
      <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
        <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
        <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{c.load_error}</p>
        <button type="button" className="btn-secondaire text-sm" onClick={() => void loadTriage()}>
          <Icon path={UI_ICONS.refresh} size={14} />
          {m.conduite.retry}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {!scope && hospitals.length > 0 && (
        <FilterChips
          label={e.scope}
          value={place?.id ?? "all"}
          onChange={setHospital}
          format={f.n}
          options={[{ value: "all", label: e.scope_all, count: board.victims.length }, ...hospitals.map((p) => ({ value: p.id, code: p.id, label: p.nom, count: p.count }))]}
        />
      )}
      <TriageDesk board={board} place={place} opened={asked.get("fiche")} onOpen={open} />
    </div>
  );
}
