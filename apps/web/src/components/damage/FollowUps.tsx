"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { FollowUp, FollowUpKind } from "@/lib/damage";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { lacksLogistics } from "@/lib/command";
import { incidentHref } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import { useFollowUpActs, type DamageWindow } from "./useDamage";

const LOOK: Record<FollowUpKind, { icon: string; tint: string }> = {
  rehouse: { icon: NAV_ICONS.shelters, tint: "bg-danger-500/10 text-red-700 dark:text-danger-400" },
  block: { icon: UI_ICONS.outline, tint: "bg-danger-500/10 text-red-700 dark:text-danger-400" },
  cordon: { icon: UI_ICONS.outline, tint: "bg-amber-500/15 text-amber-800 dark:text-amber-400" },
  repair: { icon: NAV_ICONS.dis, tint: "bg-amber-500/15 text-amber-800 dark:text-amber-400" },
  confirm: { icon: UI_ICONS.check, tint: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-400" },
  attach: { icon: UI_ICONS.pin, tint: "bg-surface-3 text-fg-2" },
  recheck: { icon: UI_ICONS.clock, tint: "bg-surface-3 text-fg-2" },
};

export function useFollowUpText(): (f: FollowUp) => string {
  const t = useModules().conduite.damage.todo;
  const { n } = useFormat();
  return ({ kind, people = 0 }) => (kind !== "rehouse" ? t[kind] : people === 1 ? t.rehouse_one : tpl(t.rehouse, { n: n(people) }));
}

/** À qui revient ce geste ; et si personne ne tient la logistique de l'opération, où la désigner. */
function Owner({ f }: { f: FollowUp }) {
  const t = useModules().conduite.damage.todo;
  const incident = useArgos((s) => s.incidents.find((i) => i.id === f.damage.incidentId));
  if (f.kind === "repair" && incident && lacksLogistics(incident)) {
    return <Link href={`${incidentHref(incident.id)}?vue=moyens`} className="block text-xs leading-snug text-fg-2 underline decoration-line-strong underline-offset-2 hover:text-sec">{t.no_logistics}</Link>;
  }
  return <span className="block text-xs leading-snug text-fg-3">{t.who[f.kind]}</span>;
}

/**
 * Ce que le relevé appelle : une ligne par bâtiment, la plus pressante d'abord.
 * Le geste n'est là que pour qui peut le faire ; les autres ouvrent la fiche.
 * Sans `onOpen`, on est déjà dans la fiche : elle a dit le nom.
 */
export function FollowUps({ todo, onOpen, onWindow, shown = 5 }: { todo: readonly FollowUp[]; onOpen?: (id: string) => void; onWindow: (w: DamageWindow) => void; shown?: number }) {
  const t = useModules().conduite.damage.todo;
  const { n } = useFormat();
  const [all, setAll] = useState(false);
  const acts = useFollowUpActs(onWindow);
  const text = useFollowUpText();
  if (todo.length === 0) return <p className="flex items-start gap-2 p-4 text-[13px] leading-relaxed text-fg-2"><Icon path={UI_ICONS.check} size={16} strokeWidth={2.4} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" />{t.none}</p>;
  // Une seule ligne de plus tient la place du bouton qui la cacherait.
  const rest = todo.length - shown > 1 ? todo.length - shown : 0;
  return (
    <>
      <ul className="divide-y divide-line">
        {(all || rest === 0 ? todo : todo.slice(0, shown)).map((f) => {
          const act = acts(f);
          const { building, zone, id } = f.damage;
          const said = <span className="block text-[13px] font-semibold leading-snug text-fg">{text(f)}</span>;
          return (
            <li key={`${f.kind}-${id}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${LOOK[f.kind].tint}`}>
                <Icon path={LOOK[f.kind].icon} size={17} />
              </span>
              {onOpen ? (
                <button type="button" onClick={() => onOpen(id)} className="min-w-0 flex-1 basis-40 rounded-md text-start underline-offset-2 hover:underline">
                  {said}
                  <bdi className="block text-xs leading-snug text-fg-2">{`${building} · ${zone}`}</bdi>
                </button>
              ) : (
                <div className="min-w-0 flex-1 basis-40">
                  {said}
                  {!act && <Owner f={f} />}
                </div>
              )}
              {act && (
                <button type="button" onClick={act} aria-label={tpl(t.act_on, { act: t.act[f.kind], name: `${building}, ${zone}` })} className={`${f.kind === "rehouse" || f.kind === "block" ? "btn-primaire" : "btn-secondaire"} cible-tactile whitespace-nowrap text-xs max-sm:ms-12`}>
                  {t.act[f.kind]}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {rest > 0 && (
        <button type="button" aria-expanded={all} className="btn-discret cible-tactile m-2 text-xs" onClick={() => setAll((v) => !v)}>
          {all ? t.less : tpl(t.more, { n: n(rest) })}
        </button>
      )}
    </>
  );
}
