"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { SituationalAwareness } from "@/lib/ai/situational/types";
import { BADGE, SEV_TONE, TONE_CLS, TUILE } from "@/components/dashboard/situational/shared";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";

/**
 * Points chauds : une tuile par région, de la plus exposée à la moins exposée.
 *
 * Chaque tuile suit la grammaire des tuiles de chiffres du produit : rang,
 * badge de gravité écrit, nom de la région sur sa propre ligne (il n'est plus
 * tronqué par le badge), nombre d'incidents rapporté au total, part du risque
 * national. La gravité se lit au badge — la couleur ne fait que la répéter.
 */
export function HotspotsBars({ data, totalIncidents }: { data: SituationalAwareness["pointsChauds"]; totalIncidents: number }) {
  const m = useModules();
  const a = m.anticipation;
  const fmt = useFormat();
  if (!data.length) return <EmptyState label={m.situational.no_hotspot} />;

  const max = Math.max(...data.map((d) => d.poids), 0.3);
  const nTotal = Math.max(1, totalIncidents);

  return (
    <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-3">
      {data.map((h, i) => {
        const c = TONE_CLS[SEV_TONE[h.sev]];
        const sevLabel =
          h.sev === "high" ? m.situational.hb_sev_high : h.sev === "medium" ? m.situational.hb_sev_medium : m.situational.hb_sev_low;
        return (
          <li key={h.id} className={`flex min-w-0 flex-col gap-3 ${TUILE}`}>
            {/* rang · gravité, puis la région */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <span
                  aria-hidden
                  className={`flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs font-semibold tabular-nums ${c.chip}`}
                >
                  {i + 1}
                </span>
                <span className={`${BADGE} ${c.badge}`}>{sevLabel}</span>
              </div>
              {/* Le nom vient des incidents : sans région saisie, l'écran le dit. */}
              <h3 dir="auto" className="mt-2 break-words text-sm font-semibold leading-snug text-fg">{h.region || a.pred.sa.zone_unknown}</h3>
            </div>

            {/* incidents rapportés au total */}
            <div className="mt-auto">
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <span className="text-xs text-fg-2">{m.situational.incidents}</span>
                <span className="flex items-baseline gap-1">
                  <span className="text-2xl font-semibold leading-none tabular-nums text-fg">{fmt.n(h.nIncidents)}</span>
                  <span className="text-xs tabular-nums text-fg-3">{tpl(a.pred.of_total, { n: fmt.n(totalIncidents) })}</span>
                </span>
              </div>
              <ProgressBar value={Math.round((h.nIncidents / nTotal) * 100)} fill={c.fill} />
            </div>

            {/* part du risque national */}
            <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
              <span className="text-xs text-fg-2">{m.situational.hb_share}</span>
              <span className="text-xs font-semibold tabular-nums text-fg">{fmt.pct(Math.round((h.poids / max) * 100))}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
