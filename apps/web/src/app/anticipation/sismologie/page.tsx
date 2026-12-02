"use client";

// ============================================================================
// IRIS — Sismologie (flux CSEM/EMSC via proxy souverain)
// Situation sismique en direct : chiffres clés, filtres, liste, renvoi carte.
// Données depuis l'API (store.quakes) — aucun fetch manuel (§4.2).
// ============================================================================

import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { FLUX } from "@/lib/i18n/flux";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill } from "@/components/ui/Pill";
import { TD, TR } from "@/components/ui/Table";
import { FLUX_ICONS, UI_ICONS } from "@/lib/icons";
import { LivePill, SourceNote, StatTile as FluxStatTile, ToggleChip } from "@/components/flux/FluxUI";
import { fmtUTC, magClass, MAG_SCALE } from "@/app/anticipation/_parts/quakes";
import { pointInMorocco } from "@/lib/map/morocco";
import type { SeismicEvent } from "@/lib/types";
import { HREF } from "@/lib/nav";

/** Date/heure locale complète (fuseau du poste), localisée. */
function fmtLocal(iso: string, lang: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const locale = lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-FR";
  return d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
}

/** Champ libellé / valeur d'une zone de détail (dépliée). */
function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="surtitre">{label}</dt>
      {/* Coordonnées et dates : isolées du sens d'écriture, sinon l'arabe
          renvoie le signe « − » derrière le nombre et inverse la paire. */}
      <dd className={`mt-0.5 break-words text-[13px] text-fg ${mono ? "font-mono tabular-nums" : ""}`}>{mono ? <bdi>{value}</bdi> : value}</dd>
    </div>
  );
}

// Codes de type d'événement EMSC → libellé lisible (trilingue), repli sur le code.
const EVTYPE: Record<string, { fr: string; en: string; ar: string }> = {
  ke: { fr: "Séisme", en: "Earthquake", ar: "زلزال" },
  se: { fr: "Séisme suspecté", en: "Suspected earthquake", ar: "زلزال مشتبه" },
  qb: { fr: "Tir de carrière", en: "Quarry blast", ar: "تفجير محجر" },
  ex: { fr: "Explosion", en: "Explosion", ar: "انفجار" },
  ls: { fr: "Glissement de terrain", en: "Landslide", ar: "انزلاق أرضي" },
};
function evLabel(code: string, lang: "fr" | "ar" | "en"): string {
  const e = EVTYPE[(code || "").toLowerCase()];
  return e ? e[lang] : code || "—";
}

const MINMAGS = ["2.5", "3", "4", "5"] as const;
const TH = "px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-wider text-fg-3";
const MAG_CHIP = "inline-flex h-8 min-w-[3rem] shrink-0 items-center justify-center rounded-lg px-2 text-sm font-semibold tabular-nums";

export default function SeismologiePage() {
  const lang = useArgos((s) => s.lang);
  const f = FLUX[lang];
  const a = useModules().anticipation;
  const router = useRouter();
  const quakes = useArgos((s) => s.quakes);
  const quakesOn = useArgos((s) => s.quakesOn);
  const minmag = useArgos((s) => s.quakesMinMag);
  const region = useArgos((s) => s.quakesRegion);
  const setQuakesOn = useArgos((s) => s.setQuakesOn);
  const setQuakesFilter = useArgos((s) => s.setQuakesFilter);
  const loadQuakes = useArgos((s) => s.loadQuakes);
  const focusQuake = useArgos((s) => s.focusQuake);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null); // ligne dépliée

  // Chargement initial + rechargement à chaque changement de filtre.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    void loadQuakes().finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [loadQuakes, minmag, region]);

  const strongest = useMemo(() => (quakes.length ? quakes.reduce((x, y) => (y.mag > x.mag ? y : x)) : null), [quakes]);
  const last24 = useMemo(() => {
    const cut = Date.now() - 24 * 3600 * 1000;
    return quakes.filter((q) => new Date(q.time).getTime() >= cut).length;
  }, [quakes]);
  const avgDepth = useMemo(() => {
    if (!quakes.length) return null;
    return Math.round(quakes.reduce((s, q) => s + Math.abs(q.depth), 0) / quakes.length);
  }, [quakes]);

  const seeOnMap = (ev: SeismicEvent) => { focusQuake(ev); router.push(HREF.map); };
  const refresh = () => { setLoading(true); void loadQuakes().finally(() => setLoading(false)); };

  const details = (q: SeismicEvent) => (
    <>
      <Detail label={f.seis_evtype} value={evLabel(q.evtype, lang)} />
      <Detail label={f.seis_magtype} value={q.magType || "—"} />
      <Detail label={f.seis_agency} value={q.agency} />
      <Detail label={f.seis_coords} value={`${q.lat.toFixed(3)}, ${q.lon.toFixed(3)}`} mono />
      <Detail label={f.seis_local} value={fmtLocal(q.time, lang)} mono />
      <Detail label={f.seis_update} value={fmtLocal(q.lastUpdate, lang)} mono />
      {q.sourceId && <Detail label={f.seis_ref} value={q.sourceId} mono />}
    </>
  );

  /** Liste vide : on dit si l'on attend encore le flux, ou s'il n'y a vraiment rien. */
  const empty =
    loading ? (
      <p role="status" className="px-4 py-10 text-center text-sm text-fg-3">{a.seis.loading}</p>
    ) : (
      <div className="p-4"><EmptyState label={f.seis_empty} /></div>
    );

  return (
    <div className="flex animate-fade-in flex-col gap-4">
      {/* 1. Chiffres clés */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={FLUX_ICONS.activity} tint="blue" label={a.watch.quakes_count} value={quakes.length} />
        <StatTile icon={FLUX_ICONS.clock} tint="gray" label={f.seis_last24} value={last24} />
        <FluxStatTile
          icon={FLUX_ICONS.alert}
          iconWrap={strongest && strongest.mag >= 5 ? "bg-danger-500/15 text-danger-600 dark:text-danger-400" : "bg-amber-500/15 text-amber-700 dark:text-amber-400"}
          label={f.seis_strongest}
          value={strongest ? `M ${strongest.mag.toFixed(1)}` : "—"}
          sub={strongest ? strongest.region : undefined}
        />
        <StatTile icon={FLUX_ICONS.depth} tint="gray" label={a.seis.depth_avg} value={avgDepth != null ? avgDepth : "—"} sub={avgDepth != null ? f.seis_km : undefined} />
      </div>

      {/* 2. Barre d'outils : le périmètre à gauche, le temps réel à droite. Tout
          s'enroule sur téléphone au lieu de pousser la page hors de l'écran. */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<"morocco" | "world">
          label={a.seis.scope_label}
          value={region}
          onChange={(r) => setQuakesFilter(minmag, r)}
          options={[
            { value: "morocco", label: f.seis_region_morocco },
            { value: "world", label: f.seis_region_world },
          ]}
        />
        <Segmented
          label={a.seis.minmag_label}
          value={String(minmag)}
          onChange={(v) => setQuakesFilter(Number(v), region)}
          options={MINMAGS.map((v) => ({ value: v, label: `M ≥ ${v}` }))}
        />
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <LivePill label={f.seis_live} />
          <ToggleChip on={quakesOn} onClick={() => setQuakesOn(!quakesOn)} label={f.seis_layer} />
          <button type="button" onClick={refresh} disabled={loading} className="btn-secondaire min-h-[36px] px-3 text-[13px] max-lg:min-h-[44px]">
            <Icon path={UI_ICONS.refreshCw} size={15} className={loading ? "animate-spin motion-reduce:animate-none" : ""} />
            {loading ? a.seis.refreshing : a.seis.refresh}
          </button>
        </div>
      </div>

      {/* 3. Liste des séismes */}
      <Panel
        flush
        title={a.seis.list_title}
        subtitle={f.seis_sub}
        actions={<span className="text-xs tabular-nums text-fg-3">{tpl(a.seis.list_count, { n: quakes.length })}</span>}
      >
        {/* Tableau : à partir de `md`, la densité redevient lisible. */}
        <div className="hidden overflow-x-auto md:block">
          {quakes.length === 0 ? empty : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={TH}>{f.seis_col_mag}</th>
                <th scope="col" className={TH}>{f.seis_col_region}</th>
                <th scope="col" className={TH}>{f.seis_col_depth}</th>
                <th scope="col" className={TH}>{f.seis_col_time}</th>
                <th scope="col" className={TH}><span className="sr-only">{f.seis_details}</span></th>
              </tr>
            </thead>
            <tbody>
              {quakes.map((q) => {
                const open = openId === q.id;
                return (
                  <Fragment key={q.id}>
                    {/* Le clic sur la ligne déplie, pour qui pointe ; le clavier
                        passe par le bouton chevron de la dernière cellule. */}
                    <tr onClick={() => setOpenId(open ? null : q.id)} className={`${TR} cursor-pointer ${open ? "bg-surface-2" : ""}`}>
                      <td className={TD}>
                        <span className={`${MAG_CHIP} ${magClass(q.mag)}`}>{q.mag.toFixed(1)}</span>
                      </td>
                      <td className={`${TD} text-fg`}>
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-medium">{q.region}</span>
                          {pointInMorocco(q.lon, q.lat) && <Pill tone="blue" size="sm" label={a.seis.national} />}
                        </span>
                      </td>
                      <td className={`${TD} whitespace-nowrap font-mono text-xs tabular-nums text-fg-2`}>{Math.round(Math.abs(q.depth))} {f.seis_km}</td>
                      <td className={`${TD} whitespace-nowrap font-mono text-xs tabular-nums text-fg-2`}><bdi>{fmtUTC(q.time)}</bdi></td>
                      <td className={TD}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            className="btn-discret min-h-[32px] whitespace-nowrap px-2.5 py-1 text-xs max-lg:min-h-[44px]"
                            onClick={(e) => { e.stopPropagation(); seeOnMap(q); }}
                          >
                            <Icon path={UI_ICONS.map} size={13} /> {f.seis_on_map}
                          </button>
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-label={`${open ? a.seis.details_hide : a.seis.details_show} — ${q.region}`}
                            onClick={(e) => { e.stopPropagation(); setOpenId(open ? null : q.id); }}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg max-lg:h-11 max-lg:w-11"
                          >
                            <Icon path={UI_ICONS.caretDown} size={15} className={`transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {open && (
                      <tr className="border-b border-line/60 bg-surface-2 last:border-b-0">
                        <td colSpan={5} className="px-4 pb-4 pt-1">
                          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">{details(q)}</dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          )}
        </div>

        {/* Sous `md` : une carte par séisme — mêmes colonnes, même dépliement de
            détail, même renvoi vers la carte. Rien n'est retiré. */}
        <div className="md:hidden">
          {quakes.length === 0 ? (
            empty
          ) : (
            <ul className="flex flex-col gap-2 p-3">
              {quakes.map((q) => {
                const open = openId === q.id;
                return (
                  <li key={q.id} className="overflow-hidden rounded-xl border border-line">
                    {/* L'en-tête entier est la commande de dépliement : cible large au doigt. */}
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenId(open ? null : q.id)}
                      className={`flex min-h-[56px] w-full items-center gap-3 p-3 text-start transition-colors ${open ? "bg-surface-2" : ""}`}
                    >
                      <span className={`${MAG_CHIP} ${magClass(q.mag)}`}>{q.mag.toFixed(1)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-medium leading-snug text-fg">{q.region}</span>
                        {pointInMorocco(q.lon, q.lat) && <span className="mt-1 block"><Pill tone="blue" size="sm" label={a.seis.national} /></span>}
                      </span>
                      <Icon path={UI_ICONS.caretDown} size={16} className={`shrink-0 text-fg-3 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
                    </button>

                    <div className="flex flex-col gap-3 border-t border-line p-3">
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                        <Detail label={f.seis_col_depth} value={`${Math.round(Math.abs(q.depth))} ${f.seis_km}`} mono />
                        <Detail label={f.seis_col_time} value={fmtUTC(q.time)} mono />
                        {open && details(q)}
                      </dl>
                      <button type="button" className="btn-discret min-h-[44px] border border-line text-sm" onClick={() => seeOnMap(q)}>
                        <Icon path={UI_ICONS.map} size={14} /> {f.seis_on_map}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Panel>

      {/* Échelle de magnitude et source : la couleur d'une pastille s'explique ici. */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <ul aria-label={a.seis.legend} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fg-2">
          {MAG_SCALE.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className={`inline-flex h-5 min-w-[2.5rem] items-center justify-center rounded-md px-1.5 text-[11px] font-semibold tabular-nums ${s.cls}`}>{s.range}</span>
              {a.seis[s.key]}
            </li>
          ))}
        </ul>
        <SourceNote>{f.seis_source}</SourceNote>
      </div>
    </div>
  );
}
