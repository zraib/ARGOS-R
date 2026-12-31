"use client";

import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useServiceName } from "@/lib/useServiceName";
import { useEffect, useMemo, useRef, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { kindLabel } from "@/lib/hospitals";
import { useHospitalWards } from "@/lib/useHospitalWards";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Table, TD, TD_STRONG, TR } from "@/components/ui/Table";
import { EmptyState } from "@/components/ui/EmptyState";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import {
  aggregateHospitalsFacts,
  generateSummaryFallback,
  summarizeHospinetFacts,
  summaryKey,
  type SummaryWording,
} from "@/lib/ai/llmHospinetSummary";
import { fmtInt, fmtPct, occLabelKey, occLevel, type ExpandedKey, type KpiProps } from "@/components/health/parts/shared";
import { OccupancyRing } from "@/components/health/parts/OccupancyRing";
import { ServicesBars } from "@/components/health/parts/ServicesBars";
import { NetworksBars } from "@/components/health/parts/NetworksBars";
import { KpiCard } from "@/components/health/parts/KpiCard";
import { ExpandBtn } from "@/components/health/parts/ExpandBtn";
import { Row } from "@/components/health/parts/Row";
import { OfflineNote } from "@/components/health/parts/OfflineNote";
import { HealthGlyph } from "@/components/health/HealthGlyph";
import { LOAD_FILL, LOAD_TEXT, LOAD_TONE } from "@/components/responsibility/Shared";

const END = "block text-end";

/**
 * Délai de calme avant de demander la synthèse au modèle. À l'ouverture, les
 * hôpitaux, les hôpitaux de campagne puis les services arrivent l'un après
 * l'autre : chaque arrivée change les faits. Sans ce délai, l'écran envoyait
 * une demande par arrivée, la troisième était refusée (deux demandes en cours
 * par compte) et ce refus s'affichait « hors ligne ».
 */
const SETTLE_MS = 700;

/**
 * Vue d'ensemble du réseau : la synthèse en un paragraphe, ses repères
 * chiffrés, puis trois lectures de l'occupation (globale, par service, par
 * réseau), chacune avec son détail.
 *
 * La synthèse vient du modèle local quand il répond ; sinon du calcul direct
 * sur les mêmes chiffres. Les deux disent la même chose : l'état « hors
 * ligne » est une information, pas une panne de l'écran.
 */
export function HospinetIAPanel() {
  const t = useDict();
  const m = useModules();
  const s = m.sante;
  const hospitals = useArgos((st) => st.hospitals);
  const fieldHosps = useArgos((st) => st.fieldHosps);
  // Lits par service : services déclarés des établissements (`/hospitals/:id/wards`).
  const wardsByHosp = useHospitalWards();

  const { n: nombre, pct: pourcent } = useFormat();
  const serviceName = useServiceName();

  const facts = useMemo(() => aggregateHospitalsFacts(hospitals, fieldHosps, wardsByHosp), [hospitals, fieldHosps, wardsByHosp]);
  // Formulation de la synthèse calculée : gabarits, paliers et formateurs de
  // la langue de l'écran. Les paliers portent le mot des pastilles d'occupation.
  const wording = useMemo<SummaryWording>(
    () => ({
      t: s.ia_sum,
      etat: { ok: m.hospinet.occ_comfortable, tight: m.hospinet.occ_tight, critical: m.hospinet.occ_saturated },
      n: (v) => nombre(v),
      pct: (points) => pourcent(points),
      service: serviceName,
    }),
    [s, m, nombre, pourcent, serviceName],
  );
  const fallback = useMemo(() => generateSummaryFallback(facts, wording), [facts, wording]);

  const [busy, setBusy] = useState(false);
  const [text, setText] = useState<string>(fallback);
  const [isFallback, setIsFallback] = useState<boolean>(true);
  const [error, setError] = useState<string | undefined>(undefined);
  const [expanded, setExpanded] = useState<ExpandedKey>(null);

  // Le calcul direct s'affiche tout de suite ; le modèle local le remplace s'il
  // répond. Une seule demande à la fois : quand les faits changent, la demande
  // en cours est annulée (le serveur libère la place du compte) et la suivante
  // part une fois les données posées.
  const factsKey = useMemo(() => summaryKey(facts), [facts]);
  const latest = useRef({ facts, wording });
  useEffect(() => {
    latest.current = { facts, wording };
  }, [facts, wording]);
  const pending = useRef<AbortController | null>(null);

  async function ask(signal: AbortSignal) {
    const res = await summarizeHospinetFacts(latest.current.facts, latest.current.wording, { signal });
    if (signal.aborted || res.aborted) return;
    setText(res.text);
    setIsFallback(res.fallback);
    setError(res.error);
    setBusy(false);
  }

  useEffect(() => {
    pending.current?.abort();
    const ctrl = new AbortController();
    pending.current = ctrl;
    setIsFallback(true);
    setError(undefined);
    setBusy(true);
    const timer = setTimeout(() => void ask(ctrl.signal), SETTLE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // `ask` lit les faits du moment par `latest` : seule la clé des faits relance.
  }, [factsKey]);
  // Page quittée : la demande lancée par « Régénérer » s'arrête aussi.
  useEffect(() => () => pending.current?.abort(), []);

  function refresh() {
    if (busy) return;
    pending.current?.abort();
    const ctrl = new AbortController();
    pending.current = ctrl;
    setBusy(true);
    void ask(ctrl.signal);
  }

  const freePct = facts.lits > 0 ? Math.round((facts.free / facts.lits) * 100) : 0;
  // Tant qu'aucun établissement n'a déclaré son occupation, il n'y a rien à
  // sommer : des zéros se liraient « aucun lit », un tiret dit « pas encore su ».
  const reported = facts.reportedHospitals > 0;
  const DASH = "—";
  const kpiFreeTint: KpiProps["tint"] = freePct >= 25 ? "green" : freePct >= 15 ? "orange" : "red";
  const kpiSatTint: KpiProps["tint"] = facts.saturated === 0 ? "green" : facts.saturated <= 2 ? "orange" : "red";
  const offline = isFallback && !busy;
  // En calcul direct, le texte se dérive des chiffres COURANTS : une copie
  // d'état aurait un rendu de retard sur les repères affichés à côté.
  const shown = isFallback ? fallback : text;
  const devError = error && typeof process !== "undefined" && process.env?.NODE_ENV !== "production" ? error : null;
  const netName = (r: "militaire" | "civil") => (r === "militaire" ? m.hospinet.network_mil : m.hospinet.network_civ);
  const detail = (k: Exclude<ExpandedKey, null>) => <ExpandBtn onClick={() => setExpanded(k)} title={s.hn_details} />;
  const note = <p className="text-xs text-fg-3">{s.hn_data_note}</p>;

  return (
    <div className="flex flex-col gap-4">
      {/* ---------------- synthèse + repères ---------------- */}
      <Panel
        title={t.hn_ia_title}
        actions={
          <>
            {!busy && <Pill tone={isFallback ? "gray" : "blue"} label={isFallback ? s.ia_source_local : s.ia_source_ai} />}
            <button type="button" onClick={refresh} disabled={busy} className="btn-secondaire cible-tactile px-3 py-1.5 text-[13px]">
              <Icon path={UI_ICONS.refresh} size={14} className={busy ? "animate-spin motion-reduce:animate-none" : ""} />
              <span className="max-sm:sr-only">{busy ? t.hn_ia_loading : t.hn_ia_regenerate}</span>
            </button>
          </>
        }
      >
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Icon path={UI_ICONS.scale} size={14} className="text-sec" />
              <h3 className="surtitre">{isFallback ? m.hospinet.summary_det : m.hospinet.summary_ai}</h3>
              {busy && <span className="text-xs text-fg-3">{m.hospinet.updating}</span>}
            </div>
            {/* Le modèle local peut répondre dans une autre langue que l'écran : la direction suit le texte. */}
            <p dir="auto" aria-live="polite" aria-busy={busy} className="max-w-[80ch] whitespace-pre-line text-sm leading-relaxed text-fg">
              {shown}
            </p>
            {offline && <OfflineNote title={s.ia_offline_title} text={s.ia_offline_text} detail={devError} />}
          </div>

          <dl aria-label={s.ia_facts} className="grid grid-cols-1 content-start gap-2 sm:grid-cols-2">
            <KpiCard
              icon={NAV_ICONS.hospitals}
              label={t.hn_kpi_capacity}
              primary={reported ? tpl(m.hospinet.beds_n, { n: fmtInt(facts.lits) }) : DASH}
              secondary={tpl(m.hospinet.facilities_camps, { h: fmtInt(facts.totalHospitals), c: fmtInt(facts.totalFieldHospitals) })}
            />
            <KpiCard
              icon={UI_ICONS.beds}
              label={t.hn_kpi_free}
              primary={reported ? fmtInt(facts.free) : DASH}
              secondary={reported ? tpl(m.hospinet.free_icu_line, { p: fmtPct(freePct), n: fmtInt(facts.reaFree) }) : t.hosp_not_reported}
              tint={reported ? kpiFreeTint : "neutral"}
            />
            <KpiCard
              icon={UI_ICONS.alert}
              label={t.hn_kpi_saturated}
              primary={reported ? tpl(s.ratio, { n: fmtInt(facts.saturated), total: fmtInt(facts.reportedHospitals) }) : DASH}
              secondary={reported ? tpl(s.hn_tense_line, { t: fmtInt(facts.tense), c: fmtInt(facts.relaxed) }) : t.hosp_not_reported}
              tint={reported ? kpiSatTint : "neutral"}
            />
            <KpiCard
              icon={UI_ICONS.ambulance}
              label={t.hn_kpi_fleet}
              primary={reported ? fmtInt(facts.amb) : DASH}
              unit={reported ? m.hospinet.ambulances.toLowerCase() : undefined}
              secondary={reported ? `${fmtInt(facts.heli)} ${m.hospinet.helicopters.toLowerCase()} · ${tpl(m.hospinet.medical_people, { n: fmtInt(facts.staff) })}` : t.hosp_not_reported}
            />
          </dl>
        </div>
      </Panel>

      {/* ---------------- graphiques ---------------- */}
      {!reported ? (
        <EmptyState carte label={m.analytics.note_no_reports} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Panel title={t.hn_chart_occ} subtitle={m.hospinet.all_facilities} actions={detail("occ")}>
            <OccupancyRing pct={facts.pct} freePct={100 - facts.pct} totalLits={facts.lits} freeLits={facts.free} />
          </Panel>
          <Panel title={t.hn_chart_services} subtitle={m.hospinet.occ_by_ward} actions={detail("svc")}>
            <ServicesBars services={facts.services} />
          </Panel>
          <Panel title={t.hn_chart_networks} subtitle={m.hospinet.mil_civ_cat} actions={detail("net")}>
            <NetworksBars networks={facts.networks} kinds={facts.kinds} />
          </Panel>
        </div>
      )}

      {/* ---------------- détail : occupation globale ---------------- */}
      <Modal open={expanded === "occ"} onClose={() => setExpanded(null)} title={m.hospinet.occ_global_title} size="xl">
        <div className="flex flex-col gap-4">
          <p className="text-[13px] text-fg-2">
            {tpl(m.hospinet.permanent_field_line, { h: fmtInt(facts.totalHospitals), f: fmtInt(facts.totalFieldHospitals) })}
          </p>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <div className="rounded-xl border border-line bg-surface-2 p-4 lg:col-span-2">
              <OccupancyRing pct={facts.pct} freePct={100 - facts.pct} totalLits={facts.lits} freeLits={facts.free} size={180} stroke={18} big />
            </div>
            <div className="flex flex-col gap-3 lg:col-span-3">
              <dl className="grid grid-cols-3 gap-2">
                {(
                  [
                    { label: s.hn_comfortable_pl, val: facts.relaxed, level: "ok" },
                    { label: s.hn_tense_pl, val: facts.tense, level: "tight" },
                    { label: m.hospinet.saturated_pl, val: facts.saturated, level: "critical" },
                  ] as const
                ).map((x) => (
                  <div key={x.label} className="rounded-xl border border-line bg-surface-2 p-3">
                    <dt className={`truncate text-xs font-semibold ${LOAD_TEXT[x.level]}`}>{x.label}</dt>
                    <dd className="mt-0.5 text-xl font-semibold tabular-nums text-fg">
                      {fmtInt(x.val)}
                      <span className="text-xs font-normal text-fg-3"> {tpl(s.hn_free_of, { t: fmtInt(facts.totalHospitals) })}</span>
                    </dd>
                    <dd className="mt-2">
                      <ProgressBar value={facts.totalHospitals > 0 ? (x.val / facts.totalHospitals) * 100 : 0} fill={LOAD_FILL[x.level]} />
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="rounded-xl border border-line bg-surface-2 p-3">
                <h3 className="surtitre mb-1">{m.hospinet.occ_global_split}</h3>
                <div className="divide-y divide-line">
                  <dl>
                    <Row label={m.hospinet.beds_total} val={fmtInt(facts.lits)} />
                    <Row label={tpl(m.hospinet.beds_occupied_pct, { p: fmtPct(facts.pct) })} val={fmtInt(facts.occ)} tint={LOAD_TEXT[occLevel(facts.pct)]} />
                    <Row label={tpl(s.hn_beds_free_pct, { p: fmtPct(100 - facts.pct) })} val={fmtInt(facts.free)} />
                  </dl>
                  <dl>
                    <Row label={s.hn_icu_total} val={fmtInt(facts.rea)} />
                    <Row label={tpl(m.hospinet.icu_occupied_pct, { p: fmtPct(facts.reaPct) })} val={fmtInt(facts.reaOcc)} tint={LOAD_TEXT[occLevel(facts.reaPct)]} />
                    <Row label={s.hn_icu_free} val={fmtInt(facts.reaFree)} />
                  </dl>
                  <dl>
                    <Row label={m.hospinet.field_hospitals} val={tpl(m.hospinet.field_stats, { n: fmtInt(facts.fieldHosps.count), f: fmtInt(facts.fieldHosps.free) })} />
                  </dl>
                </div>
              </div>
            </div>
          </div>
          {note}
        </div>
      </Modal>

      {/* ---------------- détail : par service ---------------- */}
      <Modal open={expanded === "svc"} onClose={() => setExpanded(null)} title={m.hospinet.occ_detail_title} size="xl">
        <div className="flex flex-col gap-4">
          <p className="text-[13px] text-fg-2">{s.hn_chart_alt_services}</p>
          <div className="rounded-xl border border-line bg-surface-2 p-4">
            <ServicesBars services={facts.services} big />
          </div>
          {facts.services.length > 0 && (
            <Table
              caption={s.hn_chart_alt_services}
              headers={[
                m.hospinet.col_service,
                <span key="t" className={END}>{m.hospinet.col_tot}</span>,
                <span key="o" className={END}>{m.hospinet.col_occ}</span>,
                <span key="f" className={END}>{m.hospinet.col_free}</span>,
                <span key="p" className={END}>{m.hospinet.col_occupation}</span>,
                m.hospinet.col_state,
              ]}
            >
              {[...facts.services]
                .sort((a, b) => b.pct - a.pct)
                .map((sv) => {
                  const level = occLevel(sv.pct);
                  return (
                    <tr key={sv.name} className={TR}>
                      <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{serviceName(sv.name)}</td>
                      <td className={`${TD} text-end tabular-nums text-fg-2`}>{fmtInt(sv.total)}</td>
                      <td className={`${TD} text-end tabular-nums text-fg-2`}>{fmtInt(sv.occ)}</td>
                      <td className={`${TD} text-end font-semibold tabular-nums text-fg`}>{fmtInt(sv.free)}</td>
                      <td className={`${TD} text-end font-semibold tabular-nums ${LOAD_TEXT[level]}`}>{fmtPct(sv.pct)}</td>
                      <td className={TD}>
                        <Pill tone={LOAD_TONE[level]} label={m.hospinet[occLabelKey(sv.pct)]} />
                      </td>
                    </tr>
                  );
                })}
            </Table>
          )}
          {note}
        </div>
      </Modal>

      {/* ---------------- détail : par réseau ---------------- */}
      <Modal open={expanded === "net"} onClose={() => setExpanded(null)} title={m.hospinet.networks_title} size="xl">
        <div className="flex flex-col gap-4">
          <p className="text-[13px] text-fg-2">{m.hospinet.networks_sub}</p>
          <div className="rounded-xl border border-line bg-surface-2 p-4">
            <NetworksBars networks={facts.networks} kinds={facts.kinds} big />
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {facts.networks.map((n) => {
              const level = occLevel(n.pct);
              return (
                <section key={n.reseau} className="rounded-xl border border-line bg-surface-2 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <HealthGlyph kind={n.reseau === "militaire" ? "mil" : "civ_reg"} size={28} />
                      <div className="min-w-0">
                        <p className="surtitre">{m.hospinet.col_network}</p>
                        <h3 className="truncate text-base font-semibold text-fg">{netName(n.reseau)}</h3>
                      </div>
                    </div>
                    {n.lits > 0 ? <Pill tone={LOAD_TONE[level]} label={m.hospinet[occLabelKey(n.pct)]} /> : <Pill tone="gray" label={t.hosp_not_reported} />}
                  </div>
                  <div className="mt-3 divide-y divide-line">
                    <dl>
                      <Row label={m.hospinet.facilities} val={fmtInt(n.hospitals)} />
                      <Row label={m.hospinet.beds_total} val={fmtInt(n.lits)} />
                      <Row label={m.hospinet.beds_occupied} val={fmtInt(n.occ)} />
                      <Row label={m.hospinet.occ_rate} val={fmtPct(n.pct)} tint={LOAD_TEXT[level]} />
                    </dl>
                    <dl>
                      <Row label={m.hospinet.icu_free} val={tpl(s.ratio, { n: fmtInt(n.reaFree), total: fmtInt(n.rea) })} />
                      <Row label={m.hospinet.icu_occ} val={fmtPct(n.reaPct)} tint={LOAD_TEXT[occLevel(n.reaPct)]} />
                    </dl>
                    <dl>
                      <Row label={m.hospinet.ambulances} val={fmtInt(n.amb)} />
                      <Row label={m.hospinet.helicopters} val={fmtInt(n.heli)} />
                      <Row label={m.hospinet.medical_staff} val={tpl(s.hn_people, { n: fmtInt(n.staff) })} />
                    </dl>
                  </div>
                </section>
              );
            })}
          </div>

          <section className="overflow-hidden rounded-xl border border-line bg-surface-2">
            <h3 className="surtitre border-b border-line px-4 py-2.5">{m.hospinet.permanent_cats}</h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2">
              {facts.kinds.slice(0, 4).map((k) => (
                <li key={k.kind ?? k.label} className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 last:border-b-0 sm:[&:nth-last-child(-n+2)]:border-b-0">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {k.kind && <HealthGlyph kind={k.kind} size={20} />}
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-fg">{kindLabel(k.kind, s)}</div>
                      <div className="text-xs text-fg-2">{tpl(m.hospinet.beds_occ_line, { n: fmtInt(k.lits), p: fmtPct(k.pct) })}</div>
                    </div>
                  </div>
                  <div className="shrink-0 text-end">
                    <div className="text-base font-semibold tabular-nums text-fg">{fmtInt(k.count)}</div>
                    <div className="text-xs text-fg-3">{m.hospinet.facilities_abbr}</div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          {note}
        </div>
      </Modal>
    </div>
  );
}
