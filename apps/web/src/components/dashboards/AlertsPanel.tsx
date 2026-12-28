"use client";

// ============================================================================
// IRIS — « À traiter en premier » : les seuils franchis, du plus grave au moins
//
// Chaque ligne nomme ce qui a franchi un seuil, combien, et lesquels ; un clic
// mène à l'écran où le geste se fait. Une liste vide le dit : aucun seuil
// franchi dans les registres que ce compte lit.
// ============================================================================

import Link from "next/link";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { SIGNAL_FILL, SIGNAL_TEXT } from "@/components/console/signal";
import { SPAN } from "@/components/dashboards/DashPanel";
import type { Alert, AlertKind } from "@/lib/dashboards/synthese";

const SHOWN = 8;
const NAMED = 2;

export function AlertsPanel({ alerts, hrefOf, className = SPAN.third }: { alerts: readonly Alert[]; hrefOf: (kind: AlertKind) => string | null; className?: string }) {
  const m = useModules();
  const d = m.tableaux.ov.alerts;
  const { n } = useFormat();
  const caps = m.conduite.dispatch.caps;

  const detail = (a: Alert): string | null => {
    const names = "names" in a ? a.names : "capabilities" in a ? a.capabilities.map((k) => caps[k]) : [];
    if (names.length === 0) return null;
    const list = names.slice(0, NAMED).join(", ");
    return names.length > NAMED ? tpl(d.more, { list, n: n(names.length - NAMED) }) : list;
  };

  return (
    <Panel title={d.title} className={className} flush>
      {alerts.length === 0 ? (
        <p className="p-4 text-[13px] leading-snug text-fg-2">{d.none}</p>
      ) : (
        <ul className="divide-y divide-line/70">
          {alerts.slice(0, SHOWN).map((a) => {
            const signal = a.severity === "crit" ? ("crit" as const) : ("warn" as const);
            const href = hrefOf(a.kind);
            const more = detail(a);
            const body = (
              <>
                <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${SIGNAL_FILL[signal]}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] leading-snug text-fg">
                    {d.kind[a.kind]} <span className="sr-only">({a.severity === "crit" ? d.crit : d.warn})</span>
                  </span>
                  {more && (
                    <span dir="auto" className="block truncate text-xs text-fg-3 [text-align:match-parent]" title={more}>
                      {more}
                    </span>
                  )}
                </span>
                <span className={`shrink-0 text-lg font-semibold leading-6 tabular-nums ${SIGNAL_TEXT[signal]}`}>{n(a.n)}</span>
                {href && <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.2} className="mt-1.5 shrink-0 text-fg-3 rtl:rotate-180" />}
              </>
            );
            const cls = "flex min-h-[44px] items-start gap-2.5 px-4 py-2";
            return (
              <li key={a.kind}>
                {href ? (
                  <Link href={href} className={`${cls} hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2`}>
                    {body}
                  </Link>
                ) : (
                  <div className={cls}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
