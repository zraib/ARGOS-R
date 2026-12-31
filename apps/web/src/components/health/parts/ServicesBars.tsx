"use client";

import { useMemo } from "react";
import { type HospinetFacts } from "@/lib/ai/llmHospinetSummary";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useServiceName } from "@/lib/useServiceName";
import { EmptyState } from "@/components/ui/EmptyState";
import { LOAD_FILL, LOAD_TEXT } from "@/components/responsibility/Shared";
import { fmtInt, fmtPct, occLabelKey, occLevel } from "@/components/health/parts/shared";

/**
 * Occupation par service, en barres HORIZONTALES : les intitulés (« Chirurgie
 * orthopédique », « Médecine interne ») sont longs, et posés sous des barres
 * verticales ils se chevauchaient dès neuf services. En ligne, chaque nom a
 * sa place à toute largeur d'écran. Les services les plus chargés viennent en
 * tête : c'est eux qu'on cherche.
 */
export function ServicesBars({ services, big = false }: { services: HospinetFacts["services"]; big?: boolean }) {
  const m = useModules();
  const serviceName = useServiceName();
  const rows = useMemo(() => [...services].sort((a, b) => b.pct - a.pct), [services]);

  // Aucun service déclaré dans le réseau : pas de barres inventées.
  if (rows.length === 0) return <EmptyState label={m.resp.no_ward} />;

  return (
    <ul aria-label={m.sante.hn_chart_alt_services} className={`flex w-full flex-col ${big ? "gap-3" : "gap-2"}`}>
      {rows.map((s) => {
        const level = occLevel(s.pct);
        const clamped = Math.max(0, Math.min(100, s.pct));
        return (
          <li
            key={s.name}
            title={`${serviceName(s.name)} · ${tpl(m.sante.hn_svc_free, { f: fmtInt(s.free), t: fmtInt(s.total) })}`}
            // Colonnes de largeur FIXE : en `auto`, chaque ligne calait sa barre
            // sur la longueur de son propre chiffre et les barres ne s'alignaient plus.
            className={`grid items-center gap-x-3 grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_2.75rem] ${big ? "text-[13px] sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_12rem] sm:text-sm" : "text-xs"}`}
          >
            {/* Nom venu des données : sa direction suit son écriture, l'alignement celle de la ligne. */}
            <span dir="auto" className="truncate font-medium text-fg [text-align:match-parent]">{serviceName(s.name)}</span>
            <span className={`block overflow-hidden rounded-full bg-surface-3 ${big ? "h-2.5" : "h-2"}`} aria-hidden="true">
              <span className={`block h-full rounded-full ${LOAD_FILL[level]}`} style={{ width: `${Math.max(2, clamped)}%` }} />
            </span>
            <span className="flex items-baseline justify-end gap-2 tabular-nums">
              {big && <span className="hidden truncate text-xs text-fg-3 sm:inline">{tpl(m.sante.hn_svc_free, { f: fmtInt(s.free), t: fmtInt(s.total) })}</span>}
              <span className={`font-semibold ${LOAD_TEXT[level]}`}>{fmtPct(s.pct)}</span>
              {/* Le palier n'est porté que par la couleur à l'écran : on le dit aux lecteurs d'écran. */}
              <span className="sr-only">{m.hospinet[occLabelKey(s.pct)]}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
