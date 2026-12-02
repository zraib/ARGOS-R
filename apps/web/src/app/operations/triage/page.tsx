"use client";

import { useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { type TriageColor } from "@/lib/data/modules";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { sharePct } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { START, START_ORDER } from "@/app/operations/triage/_parts/start";

type Filtre = "all" | TriageColor;

/** Pastille de catégorie : l'aplat START, jamais sans le nom à côté. */
function Swatch({ color, className = "h-3 w-3" }: { color: TriageColor; className?: string }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 rounded-[3px] ${className} ${START[color].fill} ${START[color].edge}`} />;
}

/**
 * Triage — zones, flux et victimes tirés du catalogue (`/catalog`) ; aucune
 * route ne sert encore les fiches de triage. Sans données : un état vide.
 *
 * Les quatre compteurs START restent affichés même à zéro : ils sont aussi la
 * légende du code couleur, et un poste neuf doit pouvoir la lire.
 */
export default function TriagePage() {
  const catalog = useArgos((s) => s.catalog);
  const TRIAGE_ZONES = catalog.triageZones;
  const TRIAGE_FLOW = catalog.triageFlow;
  const VICTIMS = catalog.victims;
  const m = useModules();
  const c = m.conduite.triage;
  const t = useDict();
  const f = useFormat();
  const [filtre, setFiltre] = useState<Filtre>("all");

  const totals = START_ORDER.reduce((acc, col) => {
    acc[col] = TRIAGE_ZONES.reduce((s, z) => s + z[col], 0);
    return acc;
  }, {} as Record<TriageColor, number>);
  const totalVictims = START_ORDER.reduce((s, col) => s + totals[col], 0);
  const pctLabel = (n: number) => {
    const v = sharePct(n, totalVictims);
    return v === null ? "—" : tpl(c.share, { p: f.pct(v) });
  };
  const vide = TRIAGE_ZONES.length === 0 && VICTIMS.length === 0;
  const shown = filtre === "all" ? VICTIMS : VICTIMS.filter((v) => v.color === filtre);

  const stages = [
    { label: m.triage.flow_site, value: TRIAGE_FLOW.site, icon: UI_ICONS.target },
    { label: m.triage.flow_evac, value: TRIAGE_FLOW.evac, icon: UI_ICONS.ambulance },
    { label: m.triage.flow_hosp, value: TRIAGE_FLOW.hospital, icon: UI_ICONS.hospitals },
  ];

  /** Catégorie d'une victime : aplat + nom + sens, les trois ensemble. */
  const tag = (col: TriageColor) => (
    <span className="inline-flex items-center gap-2">
      <Swatch color={col} />
      <span className="text-[13px] font-medium text-fg">{c.names[col]}</span>
      <span className="text-xs text-fg-2">{c.meanings[col]}</span>
    </span>
  );

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      {/* Compteurs START : un aplat par catégorie, le chiffre dessus, le nom et le sens à côté. */}
      <ul aria-label={c.legend} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {START_ORDER.map((col) => (
          <li key={col} className="carte flex overflow-hidden max-sm:flex-col">
            <div className={`flex shrink-0 items-center justify-center px-3 py-2.5 sm:w-24 xl:w-28 ${START[col].fill} ${START[col].on} ${START[col].edge}`}>
              <span className="text-[34px] font-semibold leading-none tabular-nums xl:text-[40px]">{f.n(totals[col])}</span>
            </div>
            <div className="min-w-0 flex-1 p-3 sm:px-4">
              <div className="text-base font-semibold leading-tight text-fg">{c.names[col]}</div>
              <div className="mt-0.5 text-[13px] leading-snug text-fg-2">{c.meanings[col]}</div>
              <div className="mt-1.5 text-xs tabular-nums text-fg-3">{pctLabel(totals[col])}</div>
            </div>
          </li>
        ))}
      </ul>

      {vide ? (
        <EmptyState carte label={m.triage.empty} />
      ) : (
        <>
          {/* Flux des victimes : trois étapes dans l'ordre du parcours. */}
          <Panel title={m.triage.flow} subtitle={tpl(c.total, { n: f.n(totalVictims) })}>
            <ol className="flex items-stretch gap-2 sm:gap-3">
              {stages.map((stage, i) => (
                <li key={stage.label} className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                  <div className="h-full min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 py-3 sm:px-4">
                    <div className="flex items-center gap-2 text-xs text-fg-2">
                      <Icon path={stage.icon} size={15} className="shrink-0 text-fg-3 max-sm:hidden" />
                      <span className="min-w-0 leading-tight">{stage.label}</span>
                    </div>
                    <div className="mt-2 text-[28px] font-semibold leading-none tabular-nums text-fg sm:text-[32px]">{f.n(stage.value)}</div>
                  </div>
                  {/* Sens du parcours ; la flèche se retourne en arabe. */}
                  {i < stages.length - 1 && (
                    <Icon path={UI_ICONS.chevronRight} size={16} strokeWidth={2.2} className="shrink-0 text-fg-3 max-sm:hidden rtl:rotate-180" />
                  )}
                </li>
              ))}
            </ol>
          </Panel>

          {/* Détail par zone */}
          <section aria-labelledby="triage-zones">
            <h2 id="triage-zones" className="surtitre mb-2.5">{m.triage.zones}</h2>
            {TRIAGE_ZONES.length === 0 ? (
              <EmptyState label={c.zones_none} />
            ) : (
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {TRIAGE_ZONES.map((z) => {
                  const zTotal = START_ORDER.reduce((s, col) => s + z[col], 0);
                  return (
                    <li key={z.id} className="carte flex flex-col gap-3 p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                        <h3 dir="auto" className="min-w-0 break-words text-sm font-semibold text-fg">{z.name}</h3>
                        <span className="shrink-0 text-xs tabular-nums text-fg-2">{tpl(c.zone_total, { n: f.n(zTotal) })}</span>
                      </div>
                      {/* La barre redit en proportion les quatre chiffres écrits dessous : décorative pour un lecteur d'écran. */}
                      <div aria-hidden="true" className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface-3">
                        {START_ORDER.map(
                          (col) => z[col] > 0 && <div key={col} className={`${START[col].fill} ${START[col].edge}`} style={{ width: `${sharePct(z[col], zTotal) ?? 0}%` }} />,
                        )}
                      </div>
                      <dl className="grid grid-cols-4 gap-2">
                        {START_ORDER.map((col) => (
                          <div key={col} className="min-w-0">
                            <dt className="flex items-center gap-1.5 text-xs text-fg-2">
                              <Swatch color={col} className="h-2.5 w-2.5" />
                              <span className="truncate">{c.names[col]}</span>
                            </dt>
                            <dd className="mt-0.5 text-xl font-semibold leading-tight tabular-nums text-fg">{f.n(z[col])}</dd>
                          </div>
                        ))}
                      </dl>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Victimes récentes, filtrables par catégorie */}
          <section aria-labelledby="triage-victimes" className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="triage-victimes" className="surtitre">{c.victims_title}</h2>
              <Segmented<Filtre>
                label={c.filter}
                value={filtre}
                onChange={setFiltre}
                options={[
                  { value: "all", label: m.conduite.all_f, count: VICTIMS.length },
                  ...START_ORDER.map((col) => ({
                    value: col as Filtre,
                    label: (
                      <>
                        <Swatch color={col} className="h-2.5 w-2.5" />
                        {c.names[col]}
                      </>
                    ),
                    count: VICTIMS.filter((v) => v.color === col).length,
                  })),
                ]}
              />
            </div>

            {shown.length === 0 && <EmptyState carte label={VICTIMS.length === 0 ? m.triage.empty : c.victims_none} />}

            {/* Tableau : à partir de `md`, la densité redevient lisible. */}
            {shown.length > 0 && (
              <div className="hidden md:block">
                <Table caption={c.victims_title} headers={[m.triage.col_tag, m.triage.col_category, m.common.zone, t.sort_time, m.triage.col_destination]}>
                  {shown.map((v) => (
                    <tr key={v.tag} className={TR}>
                      <td className={`${TD_MONO} font-semibold text-fg`}>{v.tag}</td>
                      <td className={TD}>{tag(v.color)}</td>
                      <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{v.zone}</td>
                      <td className={TD_MONO}>{v.time}</td>
                      <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{v.destination}</td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}

            {/* Sous `md` : une carte par victime — mêmes colonnes, rien de perdu. */}
            <ul className="flex flex-col gap-2 md:hidden">
              {shown.map((v) => (
                <li key={v.tag} className="carte flex flex-col gap-2 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="min-w-0 truncate font-mono text-sm font-semibold text-fg">{v.tag}</span>
                    {tag(v.color)}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                    <Champ label={m.common.zone} value={v.zone} donnee />
                    <Champ label={t.sort_time} value={v.time} mono />
                    <Champ label={m.triage.col_destination} value={v.destination} donnee />
                  </dl>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

/** Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du tableau). `donnee` marque un texte saisi, qui garde son sens d'écriture. */
function Champ({ label, value, mono, donnee }: { label: string; value: string; mono?: boolean; donnee?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-fg-3">{label}</dt>
      <dd dir={donnee ? "auto" : undefined} className={`break-words text-fg [text-align:match-parent] ${mono ? "font-mono tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}
