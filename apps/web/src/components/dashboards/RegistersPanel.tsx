"use client";

// ============================================================================
// IRIS — tableau des registres : libre, part libre, état, sept jours, 24 h
//
// Dix lignes, une par mesure de la section : la même lecture pour des lits,
// des personnes ou des véhicules. La petite courbe dit d'où l'on vient, le
// dernier chiffre ce qui a changé depuis hier. Le nom mène au registre.
// ============================================================================

import Link from "next/link";
import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { Icon } from "@/components/ui/Icon";
import { Sparkline } from "@/components/charts/TrendChart";
import { SERIE } from "@/components/charts/palette";
import { ETAT_TEXTE } from "@/components/opsnet/OpsnetParts";
import { SPAN } from "@/components/dashboards/DashPanel";
import { useDelta } from "@/components/dashboards/parts";
import type { Registre, RegistreKey } from "@/components/dashboards/useRegistres";
import { change, sample, type Reading } from "@/lib/dashboards/history";

const left = (l: { total: number; used: number } | undefined) => (l ? l.total - l.used : undefined);

/** Ce que les relevés de la station disent de chaque mesure ; les unités et les stocks n'y sont pas. */
const SERIES: Partial<Record<RegistreKey, (r: Reading) => number | undefined>> = {
  strength: (r) => r.units?.ready,
  beds: (r) => left(r.beds),
  icu: (r) => left(r.icu),
  field: (r) => left(r.field),
  shelters: (r) => left(r.shelters),
  morgue: (r) => left(r.morgues),
  people: (r) => r.people?.available,
  vehicles: (r) => r.vehicles?.available,
};

export function RegistersPanel({ rows, readings, loading }: { rows: readonly { registre: Registre; href: string | null }[]; readings: readonly Reading[]; loading: boolean }) {
  const m = useModules();
  const c = m.capacite;
  const d = m.tableaux;
  const t = d.ov.registers;
  const { n, pct } = useFormat();
  const delta = useDelta();
  const points = useMemo(() => sample(readings, 60), [readings]);
  const TH = "whitespace-nowrap px-2 pb-2 text-[11px] font-medium text-fg-3";

  return (
    // Quelques lignes seulement (un responsable d'entité) : le panneau s'arrête à sa dernière ligne.
    <Panel title={t.title} className={`${SPAN.wide} ${rows.length < 5 ? "lg:self-start" : ""}`}>
      <div className="-mx-1 overflow-x-auto px-1" role="region" aria-label={t.title} tabIndex={0}>
        <table className="w-full text-[13px]" aria-busy={loading || undefined}>
          <caption className="sr-only">{t.title}</caption>
          <thead>
            <tr>
              <th scope="col" className={`${TH} ps-0 text-start`}>{t.register}</th>
              <th scope="col" className={`${TH} text-end`}>{d.col_free}</th>
              <th scope="col" className={`${TH} text-start max-md:hidden`}>{t.share}</th>
              <th scope="col" className={`${TH} text-start`}>{d.col_state}</th>
              <th scope="col" className={`${TH} text-start max-sm:hidden`}>{t.week}</th>
              <th scope="col" className={`${TH} pe-0 text-end`}>{t.day}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ registre: r, href }) => {
              const get = SERIES[r.key];
              const values = get ? points.map(get).filter((v): v is number => v !== undefined) : [];
              const day = get ? change(readings, 24, get) : null;
              const x = r.mesure;
              return (
                <tr key={r.key} className="border-t border-line/70 align-middle">
                  <th scope="row" className="py-2 pe-2 text-start font-normal">
                    <span className="flex items-center gap-2">
                      <Icon path={r.icon} size={15} className="shrink-0 text-sec max-sm:hidden" />
                      {href ? (
                        <Link href={href} className="cible-tactile leading-tight text-fg underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2">
                          {r.label}
                        </Link>
                      ) : (
                        <span className="leading-tight text-fg">{r.label}</span>
                      )}
                    </span>
                  </th>
                  {x === null ? (
                    <td colSpan={5} className="px-2 py-2 text-xs text-fg-3">
                      {loading ? c.loading : r.vide}
                    </td>
                  ) : (
                    <>
                      <td className="whitespace-nowrap px-2 py-2 text-end tabular-nums">
                        <span className="font-semibold text-fg">{n(x.libre)}</span> <span className="text-xs text-fg-3">{tpl(c.of_total, { t: n(x.total) })}</span>
                      </td>
                      <td className="px-2 py-2 max-md:hidden">
                        <span className="flex items-center gap-2">
                          <span className="flex h-1.5 w-20 gap-px overflow-hidden rounded-full bg-surface-3" aria-hidden>
                            {x.parts.map((p, i) => p.pct > 0 && <span key={i} className={`h-full ${p.fond}`} style={{ width: `${Math.min(100, p.pct)}%` }} />)}
                          </span>
                          <span className="text-xs tabular-nums text-fg-2">{pct(x.total > 0 ? Math.round((100 * x.libre) / x.total) : 0)}</span>
                        </span>
                      </td>
                      <td className="px-2 py-2 text-xs leading-snug text-fg-2">
                        <span className="flex flex-wrap gap-x-2.5">
                          {x.etat && <span className={`font-semibold ${ETAT_TEXTE[x.etat]}`}>{c.etat[x.etat]}</span>}
                          {x.faits.map((f) => (
                            <span key={f.label} className={`${f.alerte ? ETAT_TEXTE.critique : "max-xl:hidden"} whitespace-nowrap`}>
                              {f.label} <span className="font-semibold tabular-nums">{f.value}</span>
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="px-2 py-2 max-sm:hidden">{values.length > 1 && <Sparkline values={values} color={SERIE.section} />}</td>
                      <td className="py-2 ps-2 text-end text-xs tabular-nums text-fg-2">{day === null ? "—" : delta(day, "count")}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
