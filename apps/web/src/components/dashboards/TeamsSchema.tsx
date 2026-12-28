"use client";

// ============================================================================
// IRIS — schéma des équipes formables : les rôles requis, le maillon qui borne
//
// Une équipe demande plusieurs métiers à la fois : on en forme autant que le
// plus rare le permet. Chaque rôle est relié à l'équipe ; celui qui borne est
// marqué, c'est lui qu'il faut faire venir pour en former une de plus.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import type { FormableTeam, TeamKey } from "@/lib/dashboards/personnel";

const ICON: Record<TeamKey, string> = { surgical: UI_ICONS.heart, projectable: UI_ICONS.ambulance, dvi: UI_ICONS.search };

export function TeamsSchema({ teams }: { teams: readonly FormableTeam[] }) {
  const t = useModules().tableaux.pe.teams;
  const { n } = useFormat();
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {teams.map((team) => {
        const top = Math.max(1, ...team.roles.map((r) => r.free));
        return (
          <li key={team.key} className="flex flex-col gap-3 rounded-lg border border-line p-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sec/10 text-sec" aria-hidden>
                <Icon path={ICON[team.key]} size={17} />
              </span>
              <h3 className="min-w-0 flex-1 text-[13px] font-medium leading-tight text-fg">{t.key[team.key]}</h3>
              <p>
                <span className={`block text-[28px] font-semibold leading-none tabular-nums ${team.teams === 0 ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{n(team.teams)}</span>
              </p>
            </div>
            <ul className="relative flex flex-col gap-2 border-s-2 border-line ps-4">
              {team.roles.map((r) => {
                const limit = team.limit === r.role;
                return (
                  <li key={r.role} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-1">
                    <span aria-hidden className={`absolute -start-4 top-2 h-0.5 w-3 ${limit ? "bg-amber-500" : "bg-line-strong"}`} />
                    <span className="min-w-0 text-xs leading-snug text-fg-2">
                      {t.role[r.role]}
                      {limit && <span className="ms-1.5 rounded border border-current px-1 text-[10.5px] font-semibold text-amber-800 dark:text-amber-400">{t.limit}</span>}
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-fg">{tpl(t.free, { n: n(r.free) })}</span>
                    <span className="relative col-span-2 h-1.5 rounded-full bg-surface-3" aria-hidden>
                      <span className={`absolute inset-y-0 start-0 rounded-full ${limit ? "bg-amber-500" : "bg-sec"}`} style={{ width: `${(100 * r.free) / top}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
