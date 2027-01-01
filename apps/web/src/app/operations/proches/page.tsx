"use client";

// ============================================================================
// IRIS — la recherche d'un proche (réponse 74, ADR 0051)
//
// Une famille appelle, l'équipe chargée des Actions sociales inscrit la
// demande. À gauche les demandes, à droite celle qu'on traite. La demande
// ouverte est dans l'adresse (`?demande=RP-0003`) : une alerte y mène.
// ============================================================================

import { Suspense, useCallback, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { RelativeDetail } from "@/components/families/RelativeDetail";
import { RelativeModal } from "@/components/families/RelativeModal";
import { STAGE_TONE } from "@/components/families/stages";
import { ScopeEmpty } from "@/components/operations/ScopeEmpty";
import { useScope } from "@/components/operations/useFollowed";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { api } from "@/lib/api";
import { REQUEST_STAGES, soughtName, withLeads, type RelativeRequest, type RelativesBoard, type RequestStage } from "@/lib/families";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { FLUX_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { useReading } from "@/lib/useReading";

export default function RelativesPage() {
  return (
    <Suspense fallback={null}>
      <Relatives />
    </Suspense>
  );
}

function Relatives() {
  const m = useModules();
  const s = m.familles.search;
  const { n } = useFormat();
  const path = usePathname();
  const asked = useSearchParams().get("demande");
  // Une famille d'abri, une victime, un corps : chacun peut être la personne cherchée.
  const { data: board, status, retry, put } = useReading<RelativesBoard>("board", () => api.getRelatives(), useArgos((x) => x.familiesTurn + x.careTurn));
  const [stage, setStage] = useState<RequestStage | null>(null);
  const [adding, setAdding] = useState(false);
  const scope = useScope(board?.requests.find((r) => r.id === asked)?.incidentId);

  const open = useCallback(
    (id: string | null) => {
      const q = new URLSearchParams(window.location.search);
      if (id) q.set("demande", id);
      else q.delete("demande");
      const tail = q.toString();
      window.history.replaceState(null, "", tail ? `${path}?${tail}` : path);
    },
    [path],
  );

  if (!board) {
    if (status === "loading") return <EmptyState carte label={m.conduite.triage.loading} />;
    if (status === "denied") return <EmptyState carte label={s.denied} />;
    return (
      <EmptyState carte label={s.load_error}>
        <button type="button" className="btn-secondaire mx-auto mt-3 text-sm" onClick={retry}>
          <Icon path={UI_ICONS.refresh} size={14} />
          {m.conduite.retry}
        </button>
      </EmptyState>
    );
  }

  const requests = scope ? board.requests.filter((r) => r.incidentId === scope) : board.requests;
  const count = (k: RequestStage) => requests.filter((r) => r.stage === k).length;
  const rows = stage ? requests.filter((r) => r.stage === stage) : requests;
  const asking = board.requests.find((r) => r.id === asked);
  // Sur grand écran, le volet de droite n'est jamais vide : à défaut d'un choix, la première de la liste.
  const current = asking ?? rows[0];
  const leads = withLeads(requests);
  const mayAsk = board.canKeep && board.opensFor.length > 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Au téléphone, une demande ouverte prend l'écran : on vient la traiter, pas compter. */}
      <div className={`flex flex-col gap-4 ${asking ? "max-lg:hidden" : ""}`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={s.m_open} value={n(count("searching"))} icon={UI_ICONS.search} tint="gray" />
          <StatTile label={s.m_leads} value={n(leads)} icon={KPI_ICONS.personnel} tint={leads > 0 ? "blue" : "gray"} />
          <StatTile label={s.m_call} value={n(count("located"))} icon={FLUX_ICONS.clock} tint={count("located") > 0 ? "amber" : "gray"} />
          <StatTile label={s.m_closed} value={n(count("closed"))} icon={UI_ICONS.check} tint="green" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<RequestStage | "all">
            label={s.rail}
            value={stage ?? "all"}
            onChange={(k) => setStage(k === "all" ? null : k)}
            options={[{ value: "all", label: s.all, count: requests.length }, ...REQUEST_STAGES.map((k) => ({ value: k, label: s.stages[k], count: count(k) }))]}
          />
          {mayAsk && (
            <button type="button" className="btn-primaire cible-tactile ms-auto justify-center whitespace-nowrap text-sm max-sm:w-full" onClick={() => setAdding(true)}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {s.ask}
            </button>
          )}
        </div>
      </div>

      {requests.length === 0 && board.requests.length > 0 ? (
        <ScopeEmpty />
      ) : requests.length === 0 ? (
        <EmptyState carte label={mayAsk ? s.none : s.none_read} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
          <div className={asking ? "max-lg:hidden" : ""}>
            {rows.length === 0 ? (
              <EmptyState carte label={s.none_here} />
            ) : (
              <ul className="carte divide-y divide-line overflow-hidden">
                {rows.map((r) => (
                  <li key={r.id}>
                    <Row request={r} on={r.id === current?.id && (asking ? true : "wide")} onOpen={() => open(r.id)} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className={`min-w-0 ${asking ? "" : "max-lg:hidden"}`}>
            {current && (
              <>
                <button type="button" className="btn-discret cible-tactile mb-2 text-sm lg:hidden" onClick={() => open(null)}>
                  <Icon path={UI_ICONS.arrowLeft} size={14} className="rtl:-scale-x-100" />
                  {s.back}
                </button>
                <RelativeDetail key={current.id} request={current} board={board} onChanged={put} />
              </>
            )}
          </div>
        </div>
      )}

      {adding && (
        <RelativeModal
          opensFor={board.opensFor}
          proposed={scope ?? undefined}
          onClose={() => setAdding(false)}
          onSaved={(next) => {
            const before = new Set(board.requests.map((r) => r.id));
            put(next);
            setAdding(false);
            setStage(null);
            const mine = next.requests.find((r) => !before.has(r.id));
            if (mine) open(mine.id);
          }}
        />
      )}
    </div>
  );
}

function Row({ request: r, on, onOpen }: { request: RelativeRequest; /** `wide` : ouverte à côté de la liste, donc sur grand écran seulement. */ on: boolean | "wide"; onOpen: () => void }) {
  const s = useModules().familles.search;
  const { n, when } = useFormat();
  const fresh = r.stage === "searching" && r.hits.some((h) => h.newSince);
  const leads = r.hits.length === 0 ? s.leads.none : r.hits.length === 1 ? s.leads.one : tpl(s.leads.many, { n: n(r.hits.length) });
  return (
    <button
      type="button"
      aria-current={on ? true : undefined}
      onClick={onOpen}
      className={`relative flex w-full flex-col gap-1 px-4 py-3 text-start transition-colors hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--focus))] ${on === "wide" ? "lg:bg-sec/[0.07]" : on ? "bg-sec/[0.07]" : ""}`}
    >
      {on && <span aria-hidden className={`absolute inset-y-0 start-0 w-0.5 bg-sec ${on === "wide" ? "max-lg:hidden" : ""}`} />}
      <span className="flex w-full items-center justify-between gap-2">
        <span dir="auto" className="min-w-0 truncate text-sm font-semibold text-fg">{soughtName(r.sought)}</span>
        <Pill tone={STAGE_TONE[r.stage]} label={s.stages[r.stage]} size="sm" />
      </span>
      <span className="truncate text-xs text-fg-2">
        {tpl(s.asked_by, { name: r.caller.name })}
        {r.caller.link && (
          <>
            {" · "}
            <bdi>{r.caller.link}</bdi>
          </>
        )}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 text-xs text-fg-3">
        <span dir="ltr" className="font-mono text-[11px]">{r.id}</span>
        <span>{when(r.at)}</span>
        {r.stage === "searching" && <span className={r.hits.length > 0 ? "font-medium text-blue-700 dark:text-blue-400" : ""}>{leads}</span>}
        {fresh && <Pill tone="gold" label={s.fresh} size="sm" />}
      </span>
    </button>
  );
}
