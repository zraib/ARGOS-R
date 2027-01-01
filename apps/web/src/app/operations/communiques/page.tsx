"use client";

// ============================================================================
// IRIS — les communiqués de presse (réponse 80, ADR 0055)
//
// À gauche les communiqués des opérations que le compte voit, ceux qui
// l'attendent en tête ; à droite le texte ouvert, avec son circuit et les gestes
// du moment. Le communiqué ouvert est dans l'adresse (`?cp=CP-0002`) : une
// alerte et la bande « Attend votre décision » y mènent.
// ============================================================================

import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ConsoleBand } from "@/components/console";
import { ScopeEmpty } from "@/components/operations/ScopeEmpty";
import { useScope } from "@/components/operations/useFollowed";
import { ReleaseComposer } from "@/components/releases/ReleaseComposer";
import { ReleaseRecord } from "@/components/releases/ReleaseRecord";
import { ReleaseRow } from "@/components/releases/ReleaseRow";
import { STAGE_SIGNAL } from "@/components/releases/stages";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { hasPermission } from "@/lib/permissions";
import { awaitingMe, RELEASE_STAGES, type ReleaseStage } from "@/lib/releases";
import { useArgos, useModules } from "@/lib/store";

export default function ReleasesPage() {
  return (
    <Suspense fallback={null}>
      <Releases />
    </Suspense>
  );
}

function Releases() {
  const m = useModules();
  const c = m.communiques;
  const { n } = useFormat();
  const path = usePathname();
  const asked = useSearchParams().get("cp");
  const board = useArgos((s) => s.releasesBoard);
  const failed = useArgos((s) => s.releasesFailed);
  const load = useArgos((s) => s.loadReleases);
  const permissions = useArgos((s) => s.permissions);
  const [stage, setStage] = useState<ReleaseStage | null>(null);
  const [writing, setWriting] = useState(false);
  const scope = useScope(board?.releases.find((r) => r.id === asked)?.incidentId);
  const known = permissions !== null;
  useEffect(() => {
    if (known) void load();
  }, [known, load]);

  const open = useCallback(
    (id: string | null) => {
      const q = new URLSearchParams(window.location.search);
      if (id) q.set("cp", id);
      else q.delete("cp");
      const tail = q.toString();
      window.history.replaceState(null, "", tail ? `${path}?${tail}` : path);
    },
    [path],
  );

  if (!board) {
    if (known && !hasPermission(permissions, "releases:view")) return <EmptyState carte label={c.denied} />;
    if (!failed) return <EmptyState carte label={m.conduite.triage.loading} />;
    return (
      <EmptyState carte label={c.load_error}>
        <button type="button" className="btn-secondaire mx-auto mt-3 text-sm" onClick={() => void load()}>
          <Icon path={UI_ICONS.refresh} size={14} />
          {m.conduite.retry}
        </button>
      </EmptyState>
    );
  }

  const { writesFor } = board;
  const releases = scope ? board.releases.filter((r) => r.incidentId === scope) : board.releases;
  const count = (k: ReleaseStage) => releases.filter((r) => r.stage === k).length;
  const mine = awaitingMe({ ...board, releases });
  // Ce qui attend ce compte d'abord, le plus ancien en tête ; le reste du plus récent au plus ancien.
  const ordered = [...mine, ...releases.filter((r) => !r.awaitsMe)];
  const rows = stage ? ordered.filter((r) => r.stage === stage) : ordered;
  const asking = board.releases.find((r) => r.id === asked);
  // Sur grand écran, le volet de droite n'est jamais vide : à défaut d'un choix, le premier de la liste.
  const current = asking ?? rows[0];
  const mayWrite = writesFor.length > 0;
  const stages = RELEASE_STAGES.filter((k) => (k !== "draft" && k !== "dropped") || count(k) > 0);

  return (
    <div className="flex flex-col gap-4">
      {/* Au téléphone, un communiqué ouvert prend l'écran : on vient le lire, pas compter. */}
      <div className={asking ? "max-lg:hidden" : ""}>
        <ConsoleBand
          eyebrow={c.eyebrow}
          caption={mine.length === 0 ? c.waits.none : mine.length === 1 ? c.waits.one : tpl(c.waits.many, { n: n(mine.length) })}
          metrics={[
            { key: "check", label: c.metric.check, value: n(count("check")) },
            { key: "approval", label: c.metric.approval, value: n(count("approval")) },
            { key: "approved", label: c.metric.approved, value: n(count("approved")), signal: count("approved") > 0 ? "high" : undefined },
            { key: "out", label: c.metric.out, value: n(count("out")) },
          ]}
          rail={stages.map((k) => ({ key: k, label: c.stages[k], value: count(k), signal: STAGE_SIGNAL[k] }))}
          railLabel={c.rail}
          activeSegment={stage}
          onSegment={(k) => setStage(k as ReleaseStage | null)}
          format={n}
          actions={
            mayWrite && (
              <button type="button" className="btn-primaire cible-tactile justify-center text-sm" onClick={() => setWriting(true)}>
                <Icon path={UI_ICONS.plus} size={14} />
                {c.write}
              </button>
            )
          }
        />
      </div>

      {releases.length === 0 && board.releases.length > 0 ? (
        <ScopeEmpty />
      ) : releases.length === 0 ? (
        <EmptyState carte label={mayWrite ? c.none_write : c.none} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,330px)_minmax(0,1fr)]">
          <div className={asking ? "max-lg:hidden" : ""}>
            {rows.length === 0 ? (
              <EmptyState carte label={c.none_here} />
            ) : (
              <ul className="carte divide-y divide-line overflow-hidden">
                {rows.map((r) => (
                  <li key={r.id}>
                    <ReleaseRow release={r} on={r.id === current?.id && (asking ? true : "wide")} onOpen={() => open(r.id)} />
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
                  {c.back}
                </button>
                <ReleaseRecord key={current.id} release={current} onOpen={open} />
              </>
            )}
          </div>
        </div>
      )}

      {writing && (
        <ReleaseComposer
          proposed={scope ?? undefined}
          onClose={() => setWriting(false)}
          onSaved={(r) => {
            setStage(null);
            open(r.id);
          }}
        />
      )}
    </div>
  );
}
