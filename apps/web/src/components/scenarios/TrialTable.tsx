"use client";

// ============================================================================
// IRIS — l'épreuve des moyens, telle qu'elle se lit (ADR 0100)
//
// Cinq lignes au plus : ce que le bilan posé demande, ce que la région a, ce
// que le pays a, ce qui manque. Aucune note, aucun score : deux quantités et
// leur différence. Ce qui n'a rien déclaré compte pour zéro, et la phrase du
// bas le dit ; un registre que le compte ne lit pas n'a pas de ligne, plutôt
// qu'une ligne à zéro.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useScenarioWords } from "@/components/scenarios/words";
import { TRIAL_NEEDS, type Trial, type TrialLine } from "@/lib/scenarios";

/** Les lignes de l'épreuve, dans l'ordre de lecture, celles qui ne demandent rien comprises. */
export function trialRows(trial: Trial): TrialLine[] {
  const by = new Map(trial.lines.map((l) => [l.key, l]));
  return TRIAL_NEEDS.flatMap((k) => {
    const line = by.get(k);
    return line ? [line] : [];
  });
}

export function TrialTable({
  trial,
  region,
  hasToll,
  conclusion = true,
}: {
  trial: Trial;
  /** La région du scénario, pour l'en-tête de colonne. */
  region: string | null;
  hasToll: boolean;
  /** La phrase qui conclut sous le tableau ; absente quand l'écran la dit déjà au-dessus. */
  conclusion?: boolean;
}) {
  const d = useModules().simu.scen;
  const w = useScenarioWords();
  const f = useFormat();
  const rows = trialRows(trial);
  const silent = rows.reduce((t, l) => t + l.silent, 0);
  const regionGaps = rows.filter((l) => l.need > 0 && l.gapRegion > 0);
  const countryGaps = rows.filter((l) => l.need > 0 && l.gapCountry > 0);

  if (!hasToll) return <p className="text-[13px] leading-snug text-fg-2">{d.trial_no_toll}</p>;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[22rem] text-[13px]">
          <caption className="sr-only">{d.trial}</caption>
          <thead>
            <tr className="text-xs text-fg-3">
              <th scope="col" className="border-b border-line py-1.5 pe-2 text-start font-medium"><span className="sr-only">{d.trial}</span></th>
              <th scope="col" className="border-b border-line px-2 py-1.5 text-end font-medium">{d.trial_col_need}</th>
              <th scope="col" className="border-b border-line px-2 py-1.5 text-end font-medium"><bdi>{region ?? d.trial_col_region}</bdi></th>
              <th scope="col" className="border-b border-line px-2 py-1.5 text-end font-medium">{d.trial_col_country}</th>
              <th scope="col" className="border-b border-line ps-2 py-1.5 text-end font-medium">{d.trial_col_gap}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => {
              const short = l.need > 0 && l.gapRegion > 0;
              const country = l.need > 0 && l.gapCountry > 0;
              return (
                <tr key={l.key} className="border-b border-line/60 last:border-b-0">
                  <th scope="row" className="py-1.5 pe-2 text-start font-normal text-fg">
                    {w.need(l.key)}
                    <span className="block text-[11px] leading-snug text-fg-3">{d.trial_rule[l.key]}</span>
                  </th>
                  <td className="px-2 py-1.5 text-end tabular-nums text-fg">{f.n(l.need)}</td>
                  <td className={`px-2 py-1.5 text-end tabular-nums ${short ? "text-amber-800 dark:text-amber-400" : "text-fg-2"}`}>{f.n(l.region)}</td>
                  <td className={`px-2 py-1.5 text-end tabular-nums ${country ? "text-red-700 dark:text-danger-400" : "text-fg-2"}`}>{f.n(l.country)}</td>
                  <td className="py-1.5 ps-2 text-end tabular-nums">
                    {l.need === 0 ? (
                      <span className="text-fg-3">—</span>
                    ) : l.gapRegion === 0 ? (
                      <Icon path={UI_ICONS.check} size={14} className="inline text-emerald-700 dark:text-emerald-400" aria-label={d.trial_holds} />
                    ) : (
                      <span className={`font-semibold ${country ? "text-red-700 dark:text-danger-400" : "text-amber-800 dark:text-amber-400"}`} title={tpl(d.trial_gap_of, { n: f.n(l.gapRegion), need: f.n(l.need) })}>
                        {f.n(l.gapRegion)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {conclusion && (
        <p className="text-xs leading-snug text-fg-2">
          {countryGaps.length > 0
            ? tpl(d.trial_country_gap, { n: f.n(countryGaps.length) })
            : regionGaps.length > 0
              ? tpl(d.trial_region_gap, { n: f.n(regionGaps.length) })
              : d.trial_holds}
        </p>
      )}
      {silent > 0 && <p className="text-xs leading-snug text-fg-3">{tpl(d.trial_silent, { n: f.n(silent) })}</p>}
      {trial.unread.length > 0 && <p className="text-xs leading-snug text-fg-3">{tpl(d.trial_unread, { list: trial.unread.map((k) => d.trial_kind[k]).join(", ") })}</p>}
    </div>
  );
}
