"use client";

// ============================================================================
// IRIS — le bandeau « Exercice » (réponse 83, ADR 0060)
//
// Sur tous les écrans d'un exercice, au-dessus de tout, fenêtres comprises : on
// ne doit jamais se demander dans quel monde on est. Il garde un œil sur le
// réel : une vraie alerte, un vrai message Flash s'y annoncent, et l'exercice
// qu'on ferme ramène chacun au réel.
// ============================================================================

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { returnToReal, station } from "@/lib/api";
import type { ExerciseSeat } from "@/lib/exercise-seat";
import { realWaiting, type RealWaiting } from "@/lib/exercises";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { scenarioHref } from "@/lib/nav";
import { playNotificationTone } from "@/lib/sound";
import { useArgos, useModules } from "@/lib/store";

/** Le réel est relu à ce rythme : une alerte y attend au plus ce temps-là. */
const WATCH_MS = 20_000;

function useRealWatch(seat: ExerciseSeat): RealWaiting {
  const [waiting, setWaiting] = useState<RealWaiting>({ alerts: 0, flash: 0 });
  const heard = useRef(0);
  const { id, since } = seat;
  useEffect(() => {
    let alive = true;
    const look = async () => {
      const [board, notices, comms] = await Promise.all([
        station.getExercises().catch(() => null),
        station.getNotices().catch(() => null),
        station.getComms().catch(() => null),
      ]);
      if (!alive) return;
      if (board?.data && board.data.open?.id !== id) return returnToReal("closed");
      if (!notices?.data) return;
      const next = realWaiting(notices.data, comms?.data?.flashes ?? [], since);
      const total = next.alerts + next.flash;
      if (total > heard.current && useArgos.getState().sounds.alerts) playNotificationTone();
      heard.current = total;
      setWaiting(next);
    };
    void look();
    const timer = setInterval(() => void look(), WATCH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [id, since]);
  return waiting;
}

export function ExerciseBand({ seat }: { seat: ExerciseSeat }) {
  const x = useModules().exercice;
  const { n } = useFormat();
  const { alerts, flash } = useRealWatch(seat);
  const said = flash > 0 ? x.band.flash : alerts === 1 ? x.band.alerts_one : alerts > 1 ? tpl(x.band.alerts_many, { n: n(alerts) }) : null;
  return (
    <>
      {/* Le cadre : même une capture d'un coin d'écran dit que c'est un exercice. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[10000] border-[3px] border-t-0 border-amber-400" />
      <section
        aria-label={tpl(x.band.label, { name: seat.name })}
        className="bandeau-exercice fixed inset-x-0 top-0 z-[10001] flex h-[var(--bandeau)] items-center gap-2 bg-amber-400 px-2 text-[13px] text-black sm:gap-3 sm:px-4"
      >
        <span className="rounded bg-black px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-300">{x.word}</span>
        <bdi className="min-w-0 truncate font-semibold">{seat.name}</bdi>
        {/* Le scénario joué : sa fiche est au registre de l'exercice (ADR 0108). */}
        {seat.scenario && (
          <ScreenLink
            href={scenarioHref(seat.scenario.id)}
            title={seat.scenario.name}
            className="shrink-0 rounded px-1 font-medium underline underline-offset-2 hover:bg-black/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-black max-md:hidden"
          >
            {tpl(x.band.scenario, { id: seat.scenario.id })}
          </ScreenLink>
        )}
        <span className="shrink-0 text-black/75 max-xl:hidden">{x.band.rule}</span>
        <div className="ms-auto flex shrink-0 items-center gap-2">
          <span role="status" className="contents">
            {said && (
              <span className="flex items-center gap-1.5 rounded bg-red-700 px-2 py-0.5 text-xs font-semibold text-white">
                <Icon path={flash > 0 ? UI_ICONS.alert : UI_ICONS.bell} size={13} />
                <span className="max-md:sr-only">{said}</span>
                <span aria-hidden className="tabular-nums md:hidden">{n(alerts + flash)}</span>
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={() => returnToReal("left")}
            className="flex h-7 items-center gap-1.5 rounded-md bg-black px-2.5 text-xs font-semibold text-white transition-colors hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black max-lg:h-9"
          >
            <Icon path={UI_ICONS.logout} size={13} className="rtl:-scale-x-100" />
            {x.band.back}
          </button>
        </div>
      </section>
    </>
  );
}
