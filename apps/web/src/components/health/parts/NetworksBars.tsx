"use client";

import { useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { type HospinetFacts } from "@/lib/ai/llmHospinetSummary";
import { kindLabel } from "@/lib/hospitals";
import { HealthGlyph } from "@/components/health/HealthGlyph";
import { LOAD_FILL, LOAD_TEXT } from "@/components/responsibility/Shared";
import { fmtInt, fmtPct, occLabelKey, occLevel } from "@/components/health/parts/shared";

/**
 * Les deux réseaux, militaire et civil : occupation des lits, puis de la
 * réanimation, puis le compte des établissements par catégorie. Le symbole de
 * chaque catégorie est celui de la carte (hexagone militaire, cercle civil).
 */
export function NetworksBars({
  networks,
  kinds,
  big = false,
}: {
  networks: HospinetFacts["networks"];
  kinds: HospinetFacts["kinds"];
  big?: boolean;
}) {
  const m = useModules();
  const t = useDict();
  const name = (r: "militaire" | "civil") => (r === "militaire" ? m.hospinet.network_mil : m.hospinet.network_civ);

  return (
    <div className={`flex w-full flex-col ${big ? "gap-5" : "gap-4"}`}>
      <ul aria-label={m.sante.hn_chart_alt_networks} className="flex flex-col gap-3">
        {networks.map((n) => {
          const level = occLevel(n.pct);
          const clamped = Math.max(0, Math.min(100, n.pct));
          // Aucun établissement du réseau n'a déclaré : « 0 lit, 0 % » en vert
          // se lirait comme un réseau à l'aise. On dit « non renseigné ».
          const muet = n.lits === 0;
          return (
            <li key={n.reseau} title={muet ? undefined : tpl(m.hospinet.free_of_beds, { l: name(n.reseau), f: fmtInt(n.free), b: fmtInt(n.lits), p: fmtPct(n.pct) })}>
              <div className={`mb-1.5 flex items-baseline justify-between gap-3 ${big ? "text-sm" : "text-xs"}`}>
                <span className="flex min-w-0 items-center gap-1.5 font-medium text-fg">
                  <HealthGlyph kind={n.reseau === "militaire" ? "mil" : "civ_reg"} size={big ? 16 : 14} />
                  <span className="truncate">{name(n.reseau)}</span>
                </span>
                {muet ? (
                  <span className="shrink-0 text-fg-2">{t.hosp_not_reported}</span>
                ) : (
                  <span className="shrink-0 tabular-nums text-fg-2">
                    {tpl(m.hospinet.beds_n, { n: fmtInt(n.lits) })} · <span className={`font-semibold ${LOAD_TEXT[level]}`}>{fmtPct(n.pct)}</span>
                    <span className="sr-only">{m.hospinet[occLabelKey(n.pct)]}</span>
                  </span>
                )}
              </div>
              <span className={`block overflow-hidden rounded-full bg-surface-3 ${big ? "h-2.5" : "h-2"}`} aria-hidden="true">
                {!muet && <span className={`block h-full rounded-full ${LOAD_FILL[level]}`} style={{ width: `${Math.max(2, clamped)}%` }} />}
              </span>
            </li>
          );
        })}
      </ul>

      {/* Réanimation par réseau : le chiffre qui décide d'une évacuation lourde. */}
      {!big && (
        <dl className="grid grid-cols-2 gap-2">
          {networks.map((n) => (
            <div key={n.reseau} className="rounded-xl border border-line bg-surface-2 px-3 py-2">
              <dt className="truncate text-[11px] font-medium uppercase tracking-wide text-fg-3">{tpl(m.sante.hn_icu_net, { l: name(n.reseau) })}</dt>
              <dd className="text-sm font-semibold tabular-nums text-fg">
                {fmtInt(n.reaFree)}
                <span className="font-normal text-fg-3"> {tpl(m.sante.hn_free_of, { t: fmtInt(n.rea) })}</span>
              </dd>
              <dd className={`text-xs tabular-nums ${LOAD_TEXT[occLevel(n.reaPct)]}`}>{tpl(m.sante.hn_occ_of, { p: fmtPct(n.reaPct) })}</dd>
            </div>
          ))}
        </dl>
      )}

      <ul className={`grid gap-x-4 gap-y-1.5 ${big ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2"}`}>
        {kinds.slice(0, 4).map((k) => (
          <li key={k.kind ?? k.label} className="flex min-w-0 items-center gap-1.5 text-xs text-fg-2">
            {k.kind ? <HealthGlyph kind={k.kind} size={14} /> : <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-fg-3" aria-hidden="true" />}
            <span className="truncate">{kindLabel(k.kind, m.sante)}</span>
            <span className="shrink-0 tabular-nums text-fg-3">{fmtInt(k.count)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
