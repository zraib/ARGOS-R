"use client";

// ============================================================================
// IRIS — passer d'une entité à l'autre (ADR 0058)
//
// Un responsable peut tenir deux entités, un hôpital et son hôpital de campagne
// par exemple. Il n'en sert qu'une à la fois : la fiche, les gestes et les
// droits sont ceux de l'entité ouverte. L'autre dit ici ce qui l'attend.
// ============================================================================

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ROLE_ICONS } from "@/lib/roles";
import { posteLabel, useMyEntities } from "@/lib/responsibility";
import { noticeEntity, unseenNotices } from "@/lib/notices";
import { HREF } from "@/lib/nav";
import { tpl } from "@/lib/i18n/format";
import type { MyEntity } from "@/lib/types";

export function EntitySwitch() {
  const p = useModules().poste;
  const router = useRouter();
  const { held, active, pass } = useMyEntities();
  const notices = useArgos((s) => s.rtNotices);
  const seen = useArgos((s) => s.rtNoticesSeen);
  const [passing, setPassing] = useState<string | null>(null);

  /** Les alertes à lire qui regardent chacune des autres entités. */
  const waiting = useMemo(() => {
    const count = new Map<string, number>();
    for (const n of unseenNotices(notices, seen)) {
      const e = noticeEntity(n, held, active);
      if (e) count.set(keyOf(e), (count.get(keyOf(e)) ?? 0) + 1);
    }
    return count;
  }, [notices, seen, held, active]);

  if (held.length < 2 || !active) return null;

  const go = async (to: MyEntity) => {
    if (passing) return;
    setPassing(keyOf(to));
    // Le volet ouvert est celui de l'entité quittée : on arrive sur « Aujourd'hui ».
    if (await pass(to)) router.replace(HREF.myresp);
    setPassing(null);
  };

  return (
    <nav aria-label={p.sw_title} className="mb-4 grid grid-cols-2 gap-2 sm:gap-3">
      {held.map((h) => {
        const on = h === active;
        const n = waiting.get(keyOf(h)) ?? 0;
        return (
          <button
            key={keyOf(h)}
            type="button"
            aria-current={on ? "true" : undefined}
            disabled={passing !== null && !on}
            aria-busy={passing === keyOf(h)}
            onClick={() => !on && void go(h)}
            className={`flex min-h-[60px] min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-start transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sec sm:px-4 ${
              on
                ? "cursor-default border-sec bg-sec/[0.07] shadow-[inset_0_0_0_1px_rgb(var(--sec))]"
                : "border-line bg-surface-2/50 hover:border-line-strong hover:bg-surface-2 disabled:opacity-60"
            }`}
          >
            <span aria-hidden className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:flex ${on ? "bg-sec/15 text-sec" : "bg-surface-3 text-fg-2"}`}>
              <Icon path={passing === keyOf(h) ? UI_ICONS.loading : ROLE_ICONS[h.role]} size={18} className={passing === keyOf(h) ? "animate-spin motion-reduce:animate-none" : ""} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-fg">{posteLabel(p.nav, h.role)}</span>
              <span dir="auto" className="block truncate text-xs text-fg-2 [text-align:match-parent]">{h.name}</span>
              {/* Sous le nom, ce qui distingue les deux sans la couleur. */}
              <span className={`mt-0.5 block truncate text-[11px] font-medium ${on ? "text-sec" : n > 0 ? "text-amber-800 dark:text-amber-400" : "text-fg-3"}`}>
                {on ? p.sw_now : n === 0 ? p.sw_go : tpl(n > 1 ? p.sw_alerts_many : p.sw_alerts_one, { n })}
              </span>
            </span>
            {on && <Icon path={UI_ICONS.check} size={15} strokeWidth={3} className="hidden shrink-0 text-sec sm:block" />}
          </button>
        );
      })}
    </nav>
  );
}

/** Une unité et son parc portent le même identifiant : le rôle les distingue. */
function keyOf(e: MyEntity): string {
  return `${e.role}:${e.id}`;
}
