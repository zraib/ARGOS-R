"use client";

// ============================================================================
// IRIS — de quel briefing il s'agit : qui l'a signé, s'il fait foi, qui l'a reçu
// ============================================================================

import type { BriefingDesk } from "@/components/briefing/useBriefingDesk";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { currentOf, type BriefingView } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import type { Side } from "@/lib/sides";
import { useModules } from "@/lib/store";

/** Les marques d'une version : retirée, reçue de l'autre côté, donnée à l'autre côté. */
export function VersionMarks({ side, briefing: x, size }: { side: Side; briefing: BriefingView; size?: "sm" }) {
  const v = useModules().briefing.view;
  const f = useFormat();
  return (
    <>
      {x.withdrawn && <Pill tone="red" size={size} label={v.withdrawn} />}
      {x.side === side && x.given && <Pill tone="green" size={size} label={tpl(x.side === "military" ? v.given_military : v.given_civil, { when: f.when(x.given.at) })} />}
    </>
  );
}

export function VersionHead({ desk, dense = false }: { desk: BriefingDesk; dense?: boolean }) {
  const b = useModules().briefing;
  const v = b.view;
  const f = useFormat();
  const { shown: x, side } = desk;
  const pad = dense ? "px-4 py-2.5" : "px-4 py-4 sm:px-5";
  if (!x) {
    return (
      <div className={`border-b border-line bg-surface-2/60 ${pad}`}>
        {!dense && <h2 className="text-base font-semibold text-fg">{v.live}</h2>}
        <p className={`text-fg-2 ${dense ? "text-xs leading-snug" : "mt-1 text-[13px]"}`}>{tpl(v.live_hint, { when: f.time(Date.now()) })}</p>
      </div>
    );
  }
  const mine = x.side === side;
  /** Le plus récent du même côté, quand on en lit un plus ancien. */
  const newer = x.withdrawn ? undefined : currentOf(desk.signed, x.side);
  return (
    <div className={`border-b border-line ${x.withdrawn ? "bg-danger-500/5" : "bg-surface-2/60"} ${pad}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {!dense && <h2 className="text-base font-semibold text-fg">{desk.title}</h2>}
            <VersionMarks side={desk.side} briefing={x} size={dense ? "sm" : undefined} />
          </div>
          <p className={`mt-1 break-words text-fg-2 ${dense ? "text-xs leading-snug" : "text-[13px]"}`}>{desk.signature}</p>
          {x.withdrawn && (
            <p className={`mt-1 break-words text-fg ${dense ? "text-xs" : "text-[13px]"}`}>
              {tpl(v.withdrawn_by, { when: f.when(x.withdrawn.at), name: x.withdrawn.byName })}
              {x.withdrawn.reason && <> <bdi>{tpl(v.reason, { reason: x.withdrawn.reason })}</bdi></>}
            </p>
          )}
          {newer && newer.id !== x.id && (
            <p className={`mt-1 flex flex-wrap items-center gap-x-2 text-fg ${dense ? "text-xs" : "text-[13px]"}`}>
              <button type="button" className="font-medium underline decoration-line-strong underline-offset-4 hover:decoration-current" onClick={() => desk.pick(newer.id)}>
                {tpl(v.older, { n: f.n(newer.n) })}
              </button>
            </p>
          )}
        </div>
        {!dense && mine && (
          <div className="flex flex-wrap gap-2">
            {x.given?.parts && (
              <button type="button" aria-pressed={desk.theirs} className="btn-discret cible-tactile text-[13px]" onClick={() => desk.setTheirs(!desk.theirs)}>
                <Icon path={UI_ICONS.eye} size={14} />
                {desk.theirs ? v.own_text : v.their_text}
              </button>
            )}
            {x.mayChange && (
              <>
                <button type="button" className="btn-secondaire cible-tactile text-[13px]" disabled={!desk.live.ready} onClick={() => desk.setOpen({ kind: "give", briefing: x })}>
                  <Icon path={UI_ICONS.users} size={14} />
                  {x.given ? v.regive : side === "military" ? v.give_military : v.give_civil}
                </button>
                <button type="button" className="btn-discret cible-tactile text-[13px]" onClick={() => desk.setOpen({ kind: "withdraw", briefing: x })}>
                  <Icon path={UI_ICONS.close} size={14} />
                  {v.withdraw}
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {desk.theirs && <p className="mt-2 text-xs font-medium text-sec">{v.their_text}</p>}
    </div>
  );
}
