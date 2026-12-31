"use client";

// ============================================================================
// Hospinet — ce que les établissements ont d'engagé, vu d'en haut (ADR 0032)
//
// Le registre des engagements dit, ressource par ressource, ce qui est parti
// sur un incident. Ici, il se lit par établissement : lequel a le plus de
// soignants ou de véhicules dehors, et qui doit être relevé (au-delà du seuil
// de relève du serveur). C'est la question qu'une cellule de crise pose avant
// de demander encore une équipe à un hôpital. La libération se fait dans la
// fiche de l'établissement. Seulement pour un compte qui lit le registre
// (`assignments:view`).
// ============================================================================

import { useEffect, useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { engagedByHolder } from "@/lib/soins";
import { hospKind } from "@/lib/hospitals";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Insignia } from "@/components/console";
import { Chargement } from "@/components/opsnet/OpsnetParts";
import { useCanReadEngagements } from "@/components/soins/HolderEngagements";

export function HospitalsEngagements({ onOpen }: { onOpen: (id: string) => void }) {
  const mo = useModules();
  const net = mo.soins.net;
  const e = mo.entites;
  const d = mo.registres;
  const { n } = useFormat();
  const hospitals = useArgos((s) => s.hospitals);
  const board = useArgos((s) => s.engagementsBoard);
  const status = useArgos((s) => s.boardStatus);
  const loadEngagements = useArgos((s) => s.loadEngagements);
  const lit = useCanReadEngagements();

  useEffect(() => {
    if (lit) void loadEngagements();
  }, [lit, loadEngagements]);

  const lignes = useMemo(() => (board ? engagedByHolder(board.open, "hospital") : []), [board]);
  const parId = useMemo(() => new Map(hospitals.map((h) => [h.id, h])), [hospitals]);

  if (!lit) return null;
  if (status === "denied") return <EmptyState carte label={mo.soins.eng_denied} />;
  if (status === "error" && !board) return <EmptyState carte label={mo.soins.eng_error} />;
  if (!board) return <Chargement />;

  const total = lignes.reduce((s, l) => s + l.total, 0);
  const releves = lignes.reduce((s, l) => s + l.relief, 0);

  return (
    <section className="carte trame-console relative flex flex-col overflow-hidden" aria-labelledby="hospinet-engagements">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id="hospinet-engagements" className="text-[15px] font-semibold tracking-tight text-fg">
            {net.eng_title}
          </h2>
          <p className="mt-0.5 text-xs text-fg-2">{net.eng_hint}</p>
        </div>
        <p className="text-xs tabular-nums text-fg-2">
          {total === 1 ? net.eng_total_one : tpl(net.eng_total, { n: n(total) })}
          {releves > 0 && (
            <>
              {" · "}
              <span className="font-semibold text-amber-800 dark:text-amber-400">{tpl(e.eng_relief, { n: n(releves), h: n(board.reliefHours) })}</span>
            </>
          )}
        </p>
      </div>
      {lignes.length === 0 ? (
        <div className="p-4">
          <EmptyState label={net.eng_empty} />
        </div>
      ) : (
        <ul className="flex flex-col">
          {lignes.map((l) => {
            const h = parId.get(l.id);
            const k = net.kinds[h ? hospKind(h) : "civ"];
            return (
              <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line/60 px-4 py-2.5 last:border-b-0 sm:px-5">
                <Insignia size="xs" code={k.code} title={k.name} />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="min-h-[44px] max-w-full text-start text-sm font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline md:min-h-0"
                    aria-label={tpl(mo.console.open_record, { name: h?.nom ?? l.name })}
                    onClick={() => onOpen(l.id)}
                  >
                    <bdi>{h?.nom ?? l.name}</bdi>
                  </button>
                  {h?.ville && (
                    <p dir="auto" className="truncate text-xs text-fg-3 [text-align:match-parent]">
                      {h.ville}
                    </p>
                  )}
                </div>
                <span className="text-xs tabular-nums text-fg-2">
                  {[
                    l.people > 0 ? (l.people === 1 ? net.eng_people_one : tpl(net.eng_people, { n: n(l.people) })) : null,
                    l.vehicles > 0 ? (l.vehicles === 1 ? net.eng_vehicles_one : tpl(net.eng_vehicles, { n: n(l.vehicles) })) : null,
                    l.stock > 0 ? (l.stock === 1 ? net.eng_stock_one : tpl(net.eng_stock, { n: n(l.stock) })) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {l.relief > 0 && <Pill tone="amber" label={`${d.relief} · ${n(l.relief)}`} size="sm" />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
