"use client";

import { useFormat } from "@/lib/i18n/useFormat";
import { isToday } from "@/lib/i18n/format";

/**
 * L'instant d'une ligne : l'heure seule si c'est aujourd'hui, le jour avec
 * l'heure sinon. `at` absent (ligne écrite avant ce champ) : l'heure telle que
 * le serveur l'a notée, sans jour inventé.
 *
 * `stack` pose le jour SOUS l'heure : dans une liste ou un tableau, la colonne
 * garde la largeur d'une heure.
 */
export function EventTime({ at, time, stack = false, className }: { at?: string | null; time?: string | null; stack?: boolean; className?: string }) {
  const f = useFormat();
  const cls = `whitespace-nowrap tabular-nums ${className ?? ""}`;
  if (!at) return <span className={cls}>{time || "—"}</span>;
  return (
    <time dateTime={at} title={f.dateTime(at)} className={cls}>
      {!stack || isToday(at) ? (
        f.when(at)
      ) : (
        <>
          <span className="block">{f.time(at)}</span>
          <span className="block font-sans text-[11px] leading-tight">{f.dayShort(at)}</span>
        </>
      )}
    </time>
  );
}
