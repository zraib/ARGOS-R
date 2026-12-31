"use client";

// ============================================================================
// IRIS — les comptes rendus publiés par une entité, du plus récent au plus
// ancien, avec les chiffres figés à la publication
// ============================================================================

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { sitrepRef, type Sitrep } from "@/lib/sitreps";
import { STATE_TONE } from "@/components/poste/tones";

export interface MyReports {
  /** `null` tant que rien n'a été lu. */
  list: Sitrep[] | null;
  reload: () => void;
}

/** Les comptes rendus de l'entité ; aucune lecture sans entité. */
export function useMyReports(entityId: string | null): MyReports {
  const [list, setList] = useState<Sitrep[] | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!entityId) return;
    let vivant = true;
    void api
      .getSitreps(entityId)
      .then((res) => {
        if (vivant && res.data) setList(res.data.sitreps);
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, [entityId, turn]);
  const reload = useCallback(() => setTurn((n) => n + 1), []);
  return { list, reload };
}

export function Reports({ reports, onPublish }: { reports: MyReports; onPublish: () => void }) {
  const m = useModules();
  const p = m.poste;
  const { n, dayTime } = useFormat();
  const names = m.conduite.reports.snap as Record<string, string>;
  return (
    <>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-sm font-semibold text-fg">{p.sr_list}</h3>
        <button type="button" className="btn-primaire cible-tactile ms-auto text-sm" onClick={onPublish}>
          <Icon path={UI_ICONS.plus} size={14} />
          {p.sr_publish}
        </button>
      </header>
      {reports.list?.length === 0 && <EmptyState carte label={p.sr_none} />}
      {reports.list && reports.list.length > 0 && (
        <ol className="flex flex-col gap-3">
          {reports.list.map((r) => (
            <li key={r.id} className="carte flex flex-col gap-3 p-4">
              <p className="flex flex-wrap items-center gap-2">
                <span dir="ltr" className="font-mono text-[11px] text-fg-3">{sitrepRef(r)}</span>
                <Pill tone={STATE_TONE[r.state]} label={p.sr_states[r.state].t} size="sm" />
                <span className="text-xs text-fg-2">{dayTime(r.publishedAt)}</span>
                <span className="text-xs text-fg-3">{tpl(p.sr_by, { name: r.author })}</span>
              </p>
              {(r.needs || r.nextPoint) && (
                <dl className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
                  {r.needs && (
                    <div>
                      <dt className="text-xs text-fg-3">{p.sr_needs}</dt>
                      <dd dir="auto" className="mt-0.5 text-fg [text-align:match-parent]">{r.needs}</dd>
                    </div>
                  )}
                  {r.nextPoint && (
                    <div>
                      <dt className="text-xs text-fg-3">{p.sr_next}</dt>
                      <dd dir="auto" className="mt-0.5 text-fg [text-align:match-parent]">{r.nextPoint}</dd>
                    </div>
                  )}
                </dl>
              )}
              {r.snapshot && Object.keys(r.snapshot).length > 0 && (
                <dl aria-label={p.sr_facts} className="flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-3">
                  {Object.entries(r.snapshot).map(([key, value]) => (
                    <div key={key} className="flex items-baseline gap-1.5">
                      <dt className="text-xs text-fg-3">{names[key] ?? key}</dt>
                      <dd className="font-mono text-[13px] font-semibold tabular-nums text-fg">{n(value)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
