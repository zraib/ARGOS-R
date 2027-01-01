"use client";

// ============================================================================
// IRIS — les opérations en cours : la carte, la liste, et ce que chacune attend
// (ADR 0089)
//
// La carte d'abord, la liste à côté, sur la hauteur de l'écran. Ce qui attend ce
// compte passe devant : les signalements et communiqués à trancher, puis ses
// opérations, puis les critiques. Une étape choisie filtre la liste.
// ============================================================================

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DecisionRow, useDecisions, useLoadDecisions } from "@/components/command/DecisionsStrip";
import { FilterChips } from "@/components/console";
import { fold, mosaicOrder } from "@/components/incidents/incidentView";
import { useNow } from "@/components/incidents/useNow";
import { OperationRow } from "@/components/operations/OperationRow";
import { OperationsMap } from "@/components/operations/OperationsMap";
import { useOperationReader } from "@/components/operations/useOperation";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchBox } from "@/components/ui/SearchBox";
import { isActiveIncident } from "@/lib/derive";
import { SEVERITIES, sevBadge, typeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { HREF, incidentHref } from "@/lib/nav";
import { STAGES, type Stage } from "@/lib/operations/stages";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Severity } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";
import { useOpens } from "@/lib/useNavContext";

export function OperationsBoard() {
  const t = useDict();
  const m = useModules();
  const p = m.pilotage;
  const mo = m.operations.mosaic;
  const { n } = useFormat();
  const router = useRouter();
  const lang = useArgos((s) => s.lang);
  const incidents = useArgos((s) => s.incidents);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const domainLoaded = useArgos((s) => s.domainLoaded);
  const select = useArgos((s) => s.select);
  const selected = useArgos((s) => (s.selMarker?.kind === "inc" ? s.selMarker.id : null));
  const mapOpen = useOpens()(HREF.map);
  const civil = useAccountSide() === "civil";
  const now = useNow(60_000);
  const read = useOperationReader();
  useLoadDecisions();
  // Ce qui n'est l'étape d'aucune opération : un signalement, un communiqué.
  const decisions = useDecisions().filter((d) => !d.incidentId);
  const [stage, setStage] = useState<Stage | null>(null);
  const [sev, setSev] = useState<"" | Severity>("");
  const [q, setQ] = useState("");

  const all = useMemo(
    () =>
      incidents
        .filter((i) => !i.archived)
        .sort(mosaicOrder)
        .map(read)
        // Close, une opération ne se montre plus qu'à celui dont elle attend encore un geste.
        .filter((x) => isActiveIncident(x.incident) || x.mine)
        .sort((a, b) => Number(b.mine) - Number(a.mine)),
    [incidents, read],
  );
  const needle = fold(q.trim());
  const shown = all.filter(
    ({ incident: i, stage: at }) =>
      (!stage || at === stage) &&
      (!sev || i.sev === sev) &&
      (!needle || fold(`${i.titre} ${i.region} ${i.adresse ?? ""} ${i.id} ${typeLabel(i.type, incidentTypes, lang)}`).includes(needle)),
  );
  const filtered = stage !== null || sev !== "" || needle !== "";
  const clear = () => {
    setStage(null);
    setSev("");
    setQ("");
  };
  const operations = useMemo(() => all.map((x) => x.incident), [all]);
  const mine = all.filter((x) => x.mine).length + decisions.length;
  const critical = all.filter((x) => x.incident.sev === "high").length;
  const engaged = all.reduce((a, x) => a + x.units.total, 0);
  const onSite = all.reduce((a, x) => a + x.units.onSite, 0);

  if (all.length === 0) {
    return (
      <EmptyState carte label={domainLoaded ? mo.empty_title : mo.loading}>
        {domainLoaded && (
          <>
            <span className="mx-auto mt-1 block max-w-md text-fg-3">{mo.empty_hint}</span>
            <Link href={HREF.incidents} className="mt-3 inline-flex min-h-[32px] items-center font-medium text-accent hover:underline max-lg:min-h-[44px]">{mo.empty_register}</Link>
          </>
        )}
      </EmptyState>
    );
  }
  const tall = "lg:h-[calc(100dvh-12.5rem)] lg:min-h-[460px]";
  return (
    <div className={`grid gap-4 ${mapOpen ? "lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]" : ""}`}>
      {mapOpen && (
        <OperationsMap
          operations={operations}
          className={`h-[320px] ${tall}`}
          figures={[
            { key: "open", label: p.band.open, value: n(all.length) },
            { key: "critical", label: p.band.critical, value: n(critical), alert: critical > 0 },
            { key: "units", label: civil ? p.band.engaged_seen : p.band.engaged, value: n(engaged) },
            { key: "site", label: p.band.on_site, value: n(onSite) },
          ]}
        />
      )}
      <section aria-label={p.list.label} className={`carte flex min-w-0 flex-col overflow-hidden ${mapOpen ? tall : ""}`}>
        <div className="flex flex-col gap-2.5 border-b border-line p-3">
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox className="min-w-[10rem] flex-1" value={q} onChange={setQ} onPick={(x) => router.push(incidentHref(x.id))} suggestions={needle ? shown.slice(0, 6).map(({ incident: i }) => ({ id: i.id, label: i.titre, sub: `${i.id} · ${i.region}` })) : []} placeholder={t.search} hint={mo.search_hint} emptyLabel={mo.search_empty} />
            <select aria-label={mo.filter_sev} className="input-champ cible-tactile w-auto text-base md:text-sm" value={sev} onChange={(e) => setSev(e.target.value as "" | Severity)}>
              <option value="">{mo.sev_all}</option>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>{sevBadge(s, t).label}</option>
              ))}
            </select>
          </div>
          <FilterChips<Stage | "all">
            label={p.band.rail}
            value={stage ?? "all"}
            onChange={(v) => setStage(v === "all" ? null : v)}
            format={n}
            options={[{ value: "all", label: mo.sev_all, count: all.length }, ...STAGES.map((s) => ({ value: s, label: p.stages[s], count: all.filter((x) => x.stage === s).length })).filter((o) => o.count > 0 || o.value === stage)]}
          />
        </div>
        <p role="status" className="flex items-center gap-3 border-b border-line bg-surface-2/50 px-4 py-2 text-xs text-fg-2">
          {filtered ? (
            <>
              <span className="tabular-nums">{tpl(mo.shown, { n: n(shown.length), total: n(all.length) })}</span>
              <button type="button" className="cible-tactile -my-3 inline-flex items-center font-medium text-accent hover:underline" onClick={clear}>{mo.clear_filters}</button>
            </>
          ) : (
            <>
              {mine > 0 && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />}
              {mine === 0 ? p.band.mine_none : mine === 1 ? p.band.mine_one : tpl(p.band.mine_many, { n: n(mine) })}
            </>
          )}
        </p>
        <div data-liste className="min-h-0 flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pb-16">
          {!filtered && decisions.length > 0 && <ul className="divide-y divide-line border-b border-line">{decisions.map((d) => <DecisionRow key={d.key} decision={d} />)}</ul>}
          {shown.length === 0 ? (
            <EmptyState label={mo.no_match} />
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((x) => (
                <OperationRow key={x.incident.id} state={x} now={now} on={selected === x.incident.id} onShow={mapOpen ? () => select("inc", x.incident.id) : undefined} />
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
