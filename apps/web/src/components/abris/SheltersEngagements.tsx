"use client";

// ============================================================================
// Abris — ce que les abris ont d'engagé, vu d'en haut (ADR 0032)
//
// Le registre des engagements dit, ressource par ressource, ce qui est parti
// sur un incident. Ici, il se lit par abri : lequel a envoyé du monde ou un
// véhicule dehors (une citerne, un bus), et qui doit être relevé (au-delà du
// seuil de relève du serveur). Un abri qui se vide de ses encadrants se
// sous-encadre : c'est la question à poser avant de puiser encore dans ses
// équipes. Seulement pour un compte qui lit le registre (`assignments:view`).
// ============================================================================

import { useEffect, useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { mayRead } from "@/lib/permissions";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";

interface ParAbri {
  id: string;
  name: string;
  total: number;
  people: number;
  vehicles: number;
  stock: number;
  relief: number;
}

export function SheltersEngagements({ onOpen }: { onOpen: (id: string) => void }) {
  const mo = useModules();
  const e = mo.entites;
  const d = mo.registres;
  const { n } = useFormat();
  const permissions = useArgos((s) => s.permissions);
  const board = useArgos((s) => s.engagementsBoard);
  const loadEngagements = useArgos((s) => s.loadEngagements);
  const lit = permissions !== null && mayRead(permissions, "assignments:view");

  useEffect(() => {
    if (lit) void loadEngagements();
  }, [lit, loadEngagements]);

  const lignes = useMemo(() => {
    if (!board) return [];
    const map = new Map<string, ParAbri>();
    for (const x of board.open) {
      if (x.holderKind !== "shelter") continue;
      const cur = map.get(x.holderId) ?? { id: x.holderId, name: x.holderName, total: 0, people: 0, vehicles: 0, stock: 0, relief: 0 };
      cur.total += 1;
      if (x.kind === "person") cur.people += 1;
      else if (x.kind === "vehicle") cur.vehicles += 1;
      else cur.stock += 1;
      if (x.relief) cur.relief += 1;
      map.set(x.holderId, cur);
    }
    return [...map.values()].sort((a, b) => b.relief - a.relief || b.total - a.total || a.name.localeCompare(b.name, "fr"));
  }, [board]);

  if (!lit || !board) return null;
  const total = lignes.reduce((s, l) => s + l.total, 0);
  const releves = lignes.reduce((s, l) => s + l.relief, 0);

  return (
    <section className="carte flex flex-col gap-3 p-4" aria-labelledby="abris-engagements">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="abris-engagements" className="text-sm font-semibold text-fg">{e.ab.eng_title}</h2>
        <p className="text-xs tabular-nums text-fg-2">
          {tpl(e.eng_total, { n: n(total) })}
          {releves > 0 && (
            <>
              {" · "}
              <span className="font-semibold text-amber-800 dark:text-amber-400">{tpl(e.eng_relief, { n: n(releves), h: n(board.reliefHours) })}</span>
            </>
          )}
        </p>
      </div>
      {lignes.length === 0 ? (
        <EmptyState label={e.eng_empty} />
      ) : (
        <ul className="flex flex-col">
          {lignes.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line/60 py-2 last:border-b-0">
              <button
                type="button"
                className="min-h-[44px] min-w-0 flex-1 text-start text-sm font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline md:min-h-0"
                aria-label={tpl(e.open_record, { nom: l.name })}
                onClick={() => onOpen(l.id)}
              >
                <bdi>{l.name}</bdi>
              </button>
              <span className="text-xs tabular-nums text-fg-2">
                {[
                  l.people > 0 ? (l.people === 1 ? e.eng_people_one : tpl(e.eng_people, { n: n(l.people) })) : null,
                  l.vehicles > 0 ? (l.vehicles === 1 ? e.eng_vehicles_one : tpl(e.eng_vehicles, { n: n(l.vehicles) })) : null,
                  l.stock > 0 ? (l.stock === 1 ? e.eng_stock_one : tpl(e.eng_stock, { n: n(l.stock) })) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {l.relief > 0 && <Pill tone="amber" label={`${d.relief} · ${n(l.relief)}`} size="sm" />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
