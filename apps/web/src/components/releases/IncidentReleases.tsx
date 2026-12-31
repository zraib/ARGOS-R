"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ReleaseComposer } from "@/components/releases/ReleaseComposer";
import { ReleaseRow } from "@/components/releases/ReleaseRow";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { UI_ICONS } from "@/lib/icons";
import { HREF, releaseHref } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import { ScreenLink } from "@/components/ui/ScreenLink";

/** Sur la fiche d'un incident : ce qui en a été dit au public, ou s'apprête à l'être. */
export function IncidentReleases({ incidentId }: { incidentId: string }) {
  const c = useModules().communiques;
  const router = useRouter();
  const board = useArgos((s) => s.releasesBoard);
  const load = useArgos((s) => s.loadReleases);
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    void load();
  }, [load]);
  const rows = (board?.releases ?? []).filter((r) => r.incidentId === incidentId && r.stage !== "dropped");
  const writes = board?.writesFor.includes(incidentId) ?? false;
  if (!writes && rows.length === 0) return null;
  return (
    <Panel
      title={c.panel}
      actions={
        <>
          {rows.length > 0 && <ScreenLink href={HREF.releases} className="btn-discret cible-tactile text-xs">{c.panel_all}</ScreenLink>}
          {writes && (
            <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm" onClick={() => setWriting(true)}>
              <Icon path={UI_ICONS.edit} size={14} />
              {c.write}
            </button>
          )}
        </>
      }
    >
      {rows.length === 0 ? (
        <EmptyState label={c.panel_empty} />
      ) : (
        <ul className="-mx-4 -my-3 divide-y divide-line sm:grid sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-3">
          {rows.slice(0, 6).map((r) => (
            <li key={r.id}>
              <ReleaseRow release={r} onOpen={() => router.push(releaseHref(r.id))} />
            </li>
          ))}
        </ul>
      )}
      {writing && <ReleaseComposer incidentId={incidentId} onClose={() => setWriting(false)} onSaved={(r) => router.push(releaseHref(r.id))} />}
    </Panel>
  );
}
