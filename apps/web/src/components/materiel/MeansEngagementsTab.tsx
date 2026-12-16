"use client";

// ============================================================================
// IRIS — Moyens et équipement, vue « Engagements » (ADR 0032)
//
// Les véhicules et le matériel sortis sur des incidents, les plus anciens
// d'abord : c'est l'ordre du chef de parc qui prépare les relèves. Deux
// drapeaux disent ce qui presse — incident clos (le moyen doit rentrer) et
// relève due (engagé depuis plus que le seuil du serveur). On filtre par
// nature, par incident, par « à traiter », on cherche, et on libère un lot
// d'un geste (état au retour, quantité rentrée : le reste est consommé).
// ============================================================================

import { useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MONO, TD_MUTED } from "@/components/ui/Table";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD } from "@/app/administration/_parts/AdminUI";
import { Champ, Chargement, Compteur, Recherche, useNombre } from "@/components/opsnet/OpsnetParts";
import { SelectBox, SelectionBar, useEngagementRights } from "@/components/registres/RegistresParts";
import { ReleaseModal } from "@/components/registres/ReleaseModal";
import { hoursLabel, releaseTargetOf, type EngagementView, type StockEntry } from "@/lib/registres";
import {
  NO_ENGAGEMENTS_FILTER,
  engagedIncidents,
  engagementFlag,
  openMeansEngagements,
  type EngagementsFilter,
} from "@/lib/materiel";
import { FlagPill, KindPill } from "@/components/materiel/MaterielParts";
import { VehicleProfileModal } from "@/components/materiel/VehicleProfileModal";
import { StockLineModal } from "@/components/materiel/StockLineModal";

type Nature = EngagementsFilter["kind"];

export function MeansEngagementsTab({ onMovements }: { onMovements?: (itemId: string) => void }) {
  const m = useModules();
  const d = m.materiel;
  const reg = m.registres;
  const n = useNombre();
  const fmt = useFormat();
  const rights = useEngagementRights();
  const dir = useArgos((s) => s.meansDir);
  const status = useArgos((s) => s.meansStatus);
  const [f, setF] = useState<EngagementsFilter>(NO_ENGAGEMENTS_FILTER);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [releasing, setReleasing] = useState<EngagementView[] | null>(null);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [line, setLine] = useState<StockEntry | null>(null);

  const all = useMemo(() => (dir ? openMeansEngagements(dir.open, NO_ENGAGEMENTS_FILTER) : []), [dir]);
  const rows = useMemo(() => (dir ? openMeansEngagements(dir.open, f) : []), [dir, f]);

  if (status === "denied") return <EmptyState carte label={d.eng_denied} />;
  if (status === "error" && !dir) return <EmptyState carte label={d.error} />;
  if (!dir) return <Chargement />;

  const canRelease = dir.canRelease && rights.canRelease;
  const incidents = engagedIncidents(dir.open);
  const relief = all.filter((e) => engagementFlag(e) === "relief").length;
  const closed = all.filter((e) => engagementFlag(e) === "closed").length;
  const set = (patch: Partial<EngagementsFilter>) => setF((cur) => ({ ...cur, ...patch }));
  const natures: SegmentedOption<Nature>[] = (["all", "vehicle", "stock"] as const).map((k) => ({
    value: k,
    label: d.eng_kind[k],
    count: k === "all" ? all.length : all.filter((e) => e.kind === k).length,
  }));
  const chosen = rows.filter((e) => sel.has(e.id));
  const allShown = rows.length > 0 && rows.every((e) => sel.has(e.id));
  const toggle = (id: string, on: boolean) =>
    setSel((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const setAll = (on: boolean) =>
    setSel((cur) => {
      const next = new Set(cur);
      for (const e of rows) {
        if (on) next.add(e.id);
        else next.delete(e.id);
      }
      return next;
    });
  const open = (e: EngagementView) => {
    if (e.kind === "vehicle") setVehicleId(e.resourceId);
    else {
      const s = dir.stock.find((x) => x.id === e.resourceId);
      if (s) setLine(s);
    }
  };
  const duree = (e: EngagementView) => hoursLabel(e.hours, reg.hours);
  const headers = [d.col_resource, d.col_incident, d.col_mission, d.col_since, d.col_duration, d.col_qty_short, d.col_flag];
  const lineNow = line ? dir.stock.find((s) => s.id === line.id) ?? line : null;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-2">
        {tpl(d.eng_summary, { n: n(all.length), r: n(relief), c: n(closed) })}
        <span className="block text-xs text-fg-3">{d.eng_hint}</span>
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={natures} value={f.kind} onChange={(kind) => set({ kind })} label={d.eng_kind_label} />
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-fg-2 md:min-h-0">
          <input type="checkbox" className="h-4 w-4 accent-accent-fill" checked={f.only === "attention"} onChange={(e) => set({ only: e.target.checked ? "attention" : "all" })} />
          {d.eng_only}
        </label>
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
          <label className="sr-only" htmlFor="moyens-eng-incident">{d.eng_incident}</label>
          <select id="moyens-eng-incident" className={`${FIELD} max-w-full sm:w-60`} value={f.incidentId} onChange={(e) => set({ incidentId: e.target.value })}>
            <option value="all">{d.eng_incident_all}</option>
            {incidents.map((i) => (
              <option key={i.id} value={i.id}>{`${i.label} (${n(i.n)})`}</option>
            ))}
          </select>
          <Recherche value={f.q} onChange={(q) => set({ q })} label={d.eng_search} className="min-w-0 flex-1 sm:w-64 sm:flex-none" />
          <Compteur n={rows.length} total={all.length} />
        </div>
      </div>

      {rows.length === 0 && <EmptyState carte label={all.length === 0 ? d.eng_empty : d.eng_none_match} />}

      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table
            caption={d.eng_caption}
            headers={canRelease ? [<SelectBox key="all" checked={allShown} onChange={setAll} label={reg.select_all} />, ...headers] : headers}
          >
            {rows.map((e) => (
              <tr key={e.id} className={TR}>
                {canRelease && (
                  <td className="w-10 px-4 py-2.5">
                    <SelectBox checked={sel.has(e.id)} onChange={(on) => toggle(e.id, on)} label={tpl(reg.select_row, { label: e.label })} />
                  </td>
                )}
                <td className={TD}>
                  <span className="flex items-start gap-2">
                    <KindPill kind={e.kind} />
                    <span className="min-w-0">
                      <button
                        type="button"
                        className={`text-start font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline ${e.kind === "vehicle" ? "font-mono tabular-nums" : ""}`}
                        aria-label={tpl(d.open_engagement, { label: e.label })}
                        onClick={() => open(e)}
                      >
                        <bdi>{e.label}</bdi>
                      </button>
                      <span dir="auto" className="block max-w-[14rem] truncate text-[11px] text-fg-3 [text-align:match-parent]">
                        <bdi>{[e.detail, e.holderName].filter(Boolean).join(" · ")}</bdi>
                      </span>
                    </span>
                  </span>
                </td>
                <td dir="auto" className={`${TD_MUTED} max-w-[14rem] [text-align:match-parent]`}>
                  <span className="line-clamp-2"><bdi>{e.incidentLabel}</bdi></span>
                </td>
                <td dir="auto" className={`${TD_MUTED} max-w-[14rem] [text-align:match-parent]`}>
                  <span className="line-clamp-2"><bdi>{e.mission || "—"}</bdi></span>
                </td>
                <td className={`${TD_MONO} whitespace-nowrap`}>
                  {fmt.dayTime(e.assignedAt)}
                  <span dir="auto" className="block font-sans text-[11px] text-fg-3"><bdi>{tpl(d.by, { name: e.assignedByName || e.assignedBy })}</bdi></span>
                </td>
                <td className={`${TD_MONO} whitespace-nowrap`}>{duree(e)}</td>
                <td className={TD_MONO}>{n(e.qty)}</td>
                <td className={TD}><FlagPill engagement={e} /></td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2 md:hidden">
          {rows.map((e) => (
            <li key={e.id} className="carte flex flex-col gap-2.5 p-3">
              <div className="flex items-start justify-between gap-2">
                {canRelease && (
                  <span className="-ms-2 -mt-2 shrink-0">
                    <SelectBox checked={sel.has(e.id)} onChange={(on) => toggle(e.id, on)} label={tpl(reg.select_row, { label: e.label })} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <button type="button" className="text-start font-semibold text-fg underline-offset-2 hover:underline" aria-label={tpl(d.open_engagement, { label: e.label })} onClick={() => open(e)}>
                    <bdi>{e.label}</bdi>
                  </button>
                  <div dir="auto" className="mt-0.5 text-xs text-fg-2 [text-align:match-parent]"><bdi>{[e.detail, e.holderName].filter(Boolean).join(" · ")}</bdi></div>
                </div>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <KindPill kind={e.kind} />
                  <FlagPill engagement={e} />
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                <Champ label={d.col_incident} className="col-span-2"><bdi>{e.incidentLabel}</bdi></Champ>
                {e.mission && <Champ label={d.col_mission} className="col-span-2"><bdi>{e.mission}</bdi></Champ>}
                <Champ label={d.col_since} mono>{fmt.dayTime(e.assignedAt)}</Champ>
                <Champ label={d.col_duration} mono>{duree(e)}</Champ>
                {e.kind === "stock" && <Champ label={d.col_qty_short} mono>{n(e.qty)}</Champ>}
              </dl>
            </li>
          ))}
        </ul>
      )}

      {canRelease && (
        <SelectionBar
          count={chosen.length}
          onClear={() => setSel(new Set())}
          extra={
            chosen.length > 0 ? (
              <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => setReleasing(chosen)}>
                <Icon path={UI_ICONS.check} size={14} />
                {chosen.length === 1 ? reg.release.title : tpl(reg.release.title_n, { n: String(chosen.length) })}
              </button>
            ) : undefined
          }
        />
      )}

      {releasing && <ReleaseModal targets={releasing.map(releaseTargetOf)} onClose={() => setReleasing(null)} onDone={() => setSel(new Set())} />}
      {vehicleId && <VehicleProfileModal vehicleId={vehicleId} onClose={() => setVehicleId(null)} />}
      {lineNow && (
        <StockLineModal
          entry={lineNow}
          canAssign={dir.canAssign}
          onClose={() => setLine(null)}
          onMovements={
            onMovements
              ? (id) => {
                  setLine(null);
                  onMovements(id);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
