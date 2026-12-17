"use client";

// ============================================================================
// IRIS — Abris : la bande des besoins du jour du réseau
//
// Sous le bandeau d'état, une bande fine : ce que tout le réseau consomme et
// réclame aujourd'hui (eau, repas, latrines, encadrants à renforcer), chaque
// chiffre avec sa règle. En pied, les abris en rupture ou en ravitaillement
// faible, NOMMÉS, chacun un lien vers sa fiche, avec ce qu'il déclare
// manquer : c'est la liste qu'on dicte au logisticien, pas une alarme rouge.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SIGNAL_FILL, SIGNAL_TEXT, type Signal } from "@/components/console";
import { NeedsGrid, useNeedCells } from "@/components/abris/NeedsGrid";
import type { NetworkReading } from "@/lib/entites";
import { shelterNeedsText } from "@/lib/shelter-needs";

export function NeedsBand({ reading, onOpen }: { reading: NetworkReading; onOpen: (id: string) => void }) {
  const mo = useModules();
  const a = mo.entites.ab;
  const { n } = useFormat();
  const cells = useNeedCells(reading.needs);
  const alerts: { key: string; label: string; signal: Signal; items: NetworkReading["rupture"] }[] = [
    { key: "rupture", label: a.rupture, signal: "crit" as const, items: reading.rupture },
    { key: "low", label: a.low, signal: "warn" as const, items: reading.low },
  ].filter((x) => x.items.length > 0);

  return (
    <section aria-labelledby="abris-besoins" className="carte overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-3 sm:px-5">
        <h2 id="abris-besoins" className="text-[13px] font-semibold tracking-tight text-fg">
          {a.needs_title}
        </h2>
        <p className="text-xs tabular-nums text-fg-3">{tpl(a.needs_scope, { n: n(reading.occupants) })}</p>
      </div>
      <NeedsGrid cells={cells} />
      {alerts.length > 0 && (
        <div role="group" aria-label={a.supply_alerts} className="flex flex-col gap-1.5 border-t border-line px-4 py-2.5 sm:px-5">
          {alerts.map((al) => (
            <div key={al.key} className="flex flex-col gap-x-3 gap-y-0.5 text-xs sm:flex-row sm:items-baseline">
              <p className={`inline-flex shrink-0 items-center gap-1.5 font-semibold uppercase tracking-[0.08em] sm:min-w-[6.5rem] ${SIGNAL_TEXT[al.signal]}`}>
                <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${SIGNAL_FILL[al.signal]}`} />
                {al.label}
              </p>
              <ul className="-mx-1 flex min-w-0 flex-1 flex-col gap-x-3 sm:flex-row sm:flex-wrap">
                {al.items.map((s) => (
                  <li key={s.id} className="max-w-full">
                    <button
                      type="button"
                      onClick={() => onOpen(s.id)}
                      title={tpl(mo.entites.open_record, { nom: s.nom })}
                      className="inline-flex min-h-[32px] max-w-full flex-wrap items-baseline gap-x-1.5 rounded-md px-1 py-1 text-start hover:bg-surface-3 sm:min-h-0 sm:py-0.5"
                    >
                      <span dir="auto" className="font-medium text-fg underline decoration-line-strong underline-offset-2">
                        {s.nom}
                      </span>
                      {shelterNeedsText(s, mo.console.needs.items) && (
                        <span dir="auto" className="text-fg-2">
                          {shelterNeedsText(s, mo.console.needs.items)}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
