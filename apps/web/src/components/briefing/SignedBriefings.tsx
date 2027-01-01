"use client";

import { ScreenLink } from "@/components/ui/ScreenLink";
import { VersionMarks } from "@/components/briefing/VersionHead";
import { useBriefingName } from "@/components/briefing/useBriefingName";
import { useBriefings } from "@/components/briefing/useBriefings";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { useFormat } from "@/lib/i18n/useFormat";
import { briefingHref } from "@/lib/nav";
import { useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";

/** Les briefings signés d'une opération, parmi ses documents : chacun s'ouvre sur son texte. */
export function SignedBriefings({ incident }: { incident: Incident }) {
  const b = useModules().briefing;
  const f = useFormat();
  const side = useAccountSide();
  const nameOf = useBriefingName();
  const { data } = useBriefings(incident.id);
  const rows = data?.briefings ?? [];
  return (
    <Panel flush title={b.view.versions} actions={<ScreenLink href={briefingHref(incident.id)} className="btn-discret cible-tactile text-xs">{b.notice.open}</ScreenLink>}>
      {rows.length === 0 ? (
        <div className="p-4"><EmptyState label={b.view.versions_none} /></div>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((x) => (
            <li key={x.id}>
              <ScreenLink href={briefingHref(incident.id, x.id)} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3 transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2">
                <span className="min-w-0">
                  <span className={`block text-sm font-semibold ${x.withdrawn ? "text-fg-3 line-through" : "text-fg"}`}>{nameOf(x)}</span>
                  <span className="mt-0.5 block text-xs text-fg-2">{f.when(x.at)} · <bdi>{x.byName}</bdi></span>
                </span>
                <span className="flex flex-wrap gap-1.5"><VersionMarks side={side} briefing={x} /></span>
              </ScreenLink>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
