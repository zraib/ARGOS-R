"use client";

// ============================================================================
// Relevé des dommages (ADR 0019, 0092)
//
// Ce qui est touché, sur la carte ; ce que ça appelle, à côté ; la liste
// dessous. Chaque constat mène quelque part : des familles vers un abri, un
// périmètre ou un barrage sur la carte, un nouveau passage. L'écran suit
// l'opération choisie dans le bandeau ; la fiche ouverte est dans l'adresse
// (`?fiche=EV-8802`).
// ============================================================================

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { DamageComposer } from "@/components/damage/DamageComposer";
import { DamageRecord } from "@/components/damage/DamageRecord";
import { FollowUps } from "@/components/damage/FollowUps";
import { useDamage, type DamageWindow } from "@/components/damage/useDamage";
import { GRADE_TONE, STATE_TONE, useDamageWords } from "@/components/damage/words";
import { PinIcon } from "@/components/map/PinIcon";
import { MapFragment } from "@/components/operations/MapFragment";
import { ScopeEmpty } from "@/components/operations/ScopeEmpty";
import { useScope } from "@/components/operations/useFollowed";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { SearchBox } from "@/components/ui/SearchBox";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { TD, TD_MUTED, TR, Table } from "@/components/ui/Table";
import { HAB_ORDER, filterAssessments, placesServing, summarise, trendOf, type DamageAssessment, type Habitability } from "@/lib/damage";
import { isActiveIncident } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { damagePin } from "@/lib/map/markers";
import type { LngLat } from "@/lib/map/vue";
import { HREF } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import { useOpens } from "@/lib/useNavContext";

/** Les constats et ce qui les tient déjà à distance : rien d'autre ne les recouvre. */
const LAYERS = ["damage", "tracings"] as const;
const SHOWS = ["trace"] as const;
type Filter = "all" | Habitability;

export default function DamagePage() {
  return (
    <Suspense fallback={null}>
      <Damage />
    </Suspense>
  );
}

function Damage() {
  const m = useModules();
  const w = useDamageWords();
  const { c } = w;
  const fmt = useFormat();
  const { n } = fmt;
  const path = usePathname();
  const asked = useSearchParams().get("fiche");
  const mapOpen = useOpens()(HREF.map);
  const status = useArgos((s) => s.damageStatus);
  const loadDamage = useArgos((s) => s.loadDamage);
  const incidents = useArgos((s) => s.incidents);
  const shelters = useArgos((s) => s.shelters);
  const scope = useScope(useArgos((s) => s.damageBoard?.assessments.find((d) => d.id === asked)?.incidentId));
  const { board, list, arrivals, todo, left } = useDamage(scope);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  /** Une fenêtre ouverte tout droit depuis ce qui est à faire. */
  const [acting, setActing] = useState<DamageWindow | null>(null);

  const open = useCallback(
    (id: string | null) => {
      const q = new URLSearchParams(window.location.search);
      if (id) q.set("fiche", id);
      else q.delete("fiche");
      const tail = q.toString();
      window.history.replaceState(null, "", tail ? `${path}?${tail}` : path);
    },
    [path],
  );
  const closeRecord = useCallback(() => open(null), [open]);

  // Un constat choisi sur la carte ouvre sa fiche.
  const picked = useArgos((s) => (s.selMarker?.kind === "damage" ? s.selMarker.id : null));
  const clearSelection = useArgos((s) => s.clearSelection);
  useEffect(() => {
    if (!picked) return;
    clearSelection();
    open(picked);
  }, [picked, clearSelection, open]);

  const matched = useMemo(() => filterAssessments(list, filter, query, (k) => c.kinds[k]), [list, filter, query, c]);
  const frame = useMemo<LngLat[] | undefined>(() => (board ? list.flatMap((d) => (d.ll ? [[d.ll[0], d.ll[1]] as LngLat] : [])) : undefined), [board, list]);

  if (!board) {
    if (status === "denied") return <EmptyState carte label={c.err_denied} />;
    if (status !== "error") return <EmptyState carte label={m.conduite.loading} />;
    return (
      <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
        <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
        <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{m.conduite.load_failed}</p>
        <button type="button" className="btn-secondaire text-sm" onClick={() => void loadDamage()}>
          <Icon path={UI_ICONS.refresh} size={14} />
          {m.conduite.retry}
        </button>
      </div>
    );
  }

  const records = board.canRecord && incidents.some((i) => isActiveIncident(i) && (!scope || i.id === scope));
  const windows = (
    <>
      {creating && <DamageComposer incidentId={scope ?? undefined} onClose={() => setCreating(false)} />}
      {acting && <DamageRecord id={acting.id} start={acting.mode} onClose={() => setActing(null)} />}
      {asked && <DamageRecord key={asked} id={asked} onClose={closeRecord} />}
    </>
  );
  const add = records && (
    <button type="button" className="btn-primaire cible-tactile shrink-0 whitespace-nowrap text-sm" onClick={() => setCreating(true)}>
      <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
      {c.new_assessment}
    </button>
  );

  if (list.length === 0)
    return (
      <>
        {records ? <EmptyState carte label={tpl(c.empty_create, { action: c.new_assessment })}><div className="mt-3 flex justify-center">{add}</div></EmptyState> : scope ? <ScopeEmpty /> : <EmptyState carte label={m.damage.empty} />}
        {windows}
      </>
    );

  const sum = summarise(list);
  const homeless = list.reduce((a, d) => a + left(d), 0);
  const displaced = list.reduce((a, d) => a + d.displaced, 0);
  const places = placesServing(shelters, arrivals, [...new Set(list.flatMap((d) => d.incidentId ?? []))]);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={c.kpi_records} value={n(sum.total)} icon={NAV_ICONS.damage} tint="gray" />
        <StatTile label={c.kpi_out} value={n(sum.out)} icon={KPI_ICONS.incidents} tint={sum.out > 0 ? "danger" : "gray"} sub={sum.cutRoads === 0 ? undefined : sum.cutRoads === 1 ? c.kpi_road : tpl(c.kpi_roads, { n: n(sum.cutRoads) })} />
        <StatTile label={c.kpi_homeless} value={n(homeless)} icon={UI_ICONS.users} tint={homeless > 0 ? "danger" : "gray"} sub={displaced > 0 ? tpl(c.kpi_homeless_sub, { n: n(displaced) }) : undefined} />
        <StatTile label={c.kpi_places} value={n(places.free)} icon={NAV_ICONS.shelters} tint={homeless > places.free ? "amber" : "gray"} sub={places.shelters === 1 ? c.kpi_places_sub_one : tpl(c.kpi_places_sub, { n: n(places.shelters) })} />
      </div>

      <div className={`grid gap-4 ${mapOpen ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:grid-cols-[minmax(0,8fr)_minmax(0,5fr)]" : ""}`}>
        {mapOpen && <MapFragment label={c.map_label} frame={frame} closest={12.5} layers={LAYERS} shows={SHOWS} className="h-[320px] lg:h-full lg:min-h-[440px]" />}
        <Panel title={c.todo.title} flush className="max-lg:order-first">
          <FollowUps todo={todo} onOpen={open} onWindow={setActing} />
        </Panel>
      </div>

      <Panel
        title={c.list_title}
        flush
        actions={add || undefined}
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <Segmented<Filter>
            label={c.filter}
            value={filter}
            onChange={setFilter}
            options={[{ value: "all", label: m.conduite.all, count: sum.total }, ...HAB_ORDER.map((h) => ({ value: h as Filter, label: c.states.any[h], count: list.filter((d) => d.habitability === h).length }))]}
          />
          <SearchBox
            className="min-w-0 flex-1 basis-64 sm:ms-auto sm:max-w-sm"
            value={query}
            onChange={setQuery}
            onPick={(s) => open(s.id)}
            suggestions={matched.slice(0, 6).map((d) => ({ id: d.id, label: d.building, sub: `${d.id} · ${d.zone}` }))}
            placeholder={c.search_ph}
            emptyLabel={m.common.none}
          />
        </div>
        {matched.length === 0 ? (
          <div className="p-4">
            <EmptyState label={m.conduite.no_match}>
              <button type="button" className="btn-discret cible-tactile mx-auto mt-2 text-xs" onClick={() => { setFilter("all"); setQuery(""); }}>
                {m.conduite.clear_filters}
              </button>
            </EmptyState>
          </div>
        ) : (
          <>
            {/* Tableau : à partir de `md`, la densité redevient lisible. */}
            <div className="hidden md:block">
              <Table caption={c.list_title} headers={[c.building_label, c.state_label, c.grade_label, c.col_people, c.col_when]}>
                {matched.map((d) => (
                  <tr key={d.id} className={TR}>
                    <td className={TD}>
                      <span className="flex items-center gap-3">
                        <PinIcon spec={damagePin(d)} size={24} />
                        <span className="min-w-0">
                          <button type="button" className="text-start font-medium text-fg underline-offset-2 hover:underline focus-visible:underline" onClick={() => open(d.id)}><bdi>{d.building}</bdi></button>
                          <span className="block text-xs text-fg-3"><bdi>{d.zone}</bdi> · <span dir="ltr" className="font-mono">{d.id}</span>{!scope && ` · ${d.incidentId ?? c.no_operation}`}</span>
                        </span>
                      </span>
                    </td>
                    <td className={TD}>
                      <Pill tone={STATE_TONE[d.habitability]} label={w.state(d.kind, d.habitability)} />
                      {d.repair && <span className="mt-1 block text-xs text-fg-2">{tpl(c.work.said, { status: m.bons.status[d.repair.status].toLocaleLowerCase() })}</span>}
                    </td>
                    <td className={TD}>
                      <span className="inline-flex items-center gap-1.5">
                        <Pill tone={GRADE_TONE[d.grade]} label={w.grade(d.grade)} />
                        <Trend d={d} />
                      </span>
                    </td>
                    <td className={`${TD} tabular-nums`}><Homeless d={d} left={left(d)} /></td>
                    <td className={TD_MUTED}>
                      <span className="block text-fg"><bdi>{d.assessorName || d.assessor}</bdi></span>
                      <time dateTime={d.at} className="block whitespace-nowrap tabular-nums">{fmt.dayTime(d.at)}</time>
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
            {/* Sous `md` : une ligne par fiche, qui s'ouvre d'un geste. */}
            <ul className="divide-y divide-line md:hidden">
              {matched.map((d) => (
                <li key={d.id}>
                  <button type="button" className="flex w-full items-start gap-3 px-4 py-3 text-start" onClick={() => open(d.id)}>
                    <PinIcon spec={damagePin(d)} size={26} />
                    <span className="min-w-0 flex-1">
                      <bdi className="block break-words text-sm font-semibold text-fg">{d.building}</bdi>
                      <bdi className="block text-xs text-fg-2">{`${d.zone} · ${fmt.dayTime(d.at)}`}</bdi>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Pill tone={STATE_TONE[d.habitability]} label={w.state(d.kind, d.habitability)} />
                        <Pill tone={GRADE_TONE[d.grade]} label={w.grade(d.grade)} />
                        <Trend d={d} />
                      </span>
                      {d.repair && <span className="mt-1 block text-xs text-fg-2">{tpl(c.work.said, { status: m.bons.status[d.repair.status].toLocaleLowerCase() })}</span>}
                      {d.displaced > 0 && <span className="mt-1 block text-xs text-fg-2"><Homeless d={d} left={left(d)} named /></span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
      {windows}
    </div>
  );
}

/** Ceux qui attendent encore un abri, sur ceux qu'il fallait reloger. */
function Homeless({ d, left, named = false }: { d: DamageAssessment; left: number; named?: boolean }) {
  const h = useModules().conduite.damage.housing;
  const { n } = useFormat();
  if (d.displaced === 0) return <span className="text-fg-3">—</span>;
  if (left === 0) return <span className="text-xs text-fg-2">{h.none_left}</span>;
  return <span className="font-semibold text-red-700 dark:text-danger-400">{named ? (left === 1 ? h.left_one : tpl(h.left, { n: n(left) })) : n(left)}</span>;
}

/** Flèche discrète quand le dernier constat a aggravé ou amélioré la fiche. */
function Trend({ d }: { d: DamageAssessment }) {
  const { c } = useDamageWords();
  const trend = trendOf(d);
  if (trend !== "worse" && trend !== "better") return null;
  const label = trend === "worse" ? c.trend_worse : c.trend_better;
  return (
    <span title={label} className={`text-xs font-semibold ${trend === "worse" ? "text-red-700 dark:text-danger-400" : "text-emerald-700 dark:text-emerald-400"}`}>
      <span aria-hidden="true">{trend === "worse" ? "▲" : "▼"}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
