"use client";

// ============================================================================
// IRIS — le mode exercice (réponse 83, ADR 0060)
//
// En tête, l'exercice ouvert et la porte pour y entrer ; dessous, ce qu'est un
// exercice, puis ceux qui sont fermés, avec leur bilan. La fiche ouverte est
// dans l'adresse (`?ex=EX-2`) : la cloche y mène. Depuis la fiche d'un
// scénario, `?scenario=SIM-3` ouvre la fenêtre d'ouverture sur ce scénario
// (ADR 0108).
// ============================================================================

import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ConsoleBand } from "@/components/console";
import { CloseExerciseWindow, EraseExerciseWindow, ExerciseRecord, OpenExerciseWindow, ParticipantList, PlayedScenario } from "@/components/exercises/ExerciseWindows";
import { useEnterExercise } from "@/components/exercises/useEnterExercise";
import { useLength } from "@/components/exercises/useLength";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import type { ExerciseView } from "@/lib/exercises";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";

export default function ExercisesPage() {
  return (
    <Suspense fallback={null}>
      <Exercises />
    </Suspense>
  );
}

function Exercises() {
  const m = useModules();
  const x = m.exercice;
  const { n, when } = useFormat();
  const path = usePathname();
  const params = useSearchParams();
  const asked = params.get("ex");
  const toPlay = params.get("scenario");
  const board = useArgos((s) => s.exercisesBoard);
  const failed = useArgos((s) => s.exercisesFailed);
  const load = useArgos((s) => s.loadExercises);
  const loadScenarios = useArgos((s) => s.loadScenarios);
  // Le registre des scénarios est lu, ou ne le sera pas pour ce compte : la fenêtre peut s'ouvrir.
  const scenariosSettled = useArgos((s) => s.scenariosStatus === "ready" || s.scenariosStatus === "denied" || s.scenariosStatus === "error");
  const known = useArgos((s) => s.permissions !== null);
  /** `null` : fermée. Une chaîne : le scénario d'où l'on vient, vide s'il n'y en a pas. */
  const [opening, setOpening] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ what: "close" | "erase"; id: string } | null>(null);
  useEffect(() => {
    if (!known) return;
    void load();
    void loadScenarios();
  }, [known, load, loadScenarios]);

  const show = useCallback(
    (id: string | null) => window.history.replaceState(null, "", id ? `${path}?ex=${encodeURIComponent(id)}` : path),
    [path],
  );

  // On arrive de la fiche d'un scénario : la fenêtre s'ouvre sur lui, une fois, et l'adresse redevient celle de l'écran.
  const mayOpen = board !== null && board.canRun && board.open === null;
  useEffect(() => {
    if (!toPlay || board === null || !scenariosSettled) return;
    if (mayOpen) setOpening(toPlay);
    show(null);
  }, [toPlay, board, mayOpen, scenariosSettled, show]);

  if (!board) {
    if (!failed) return <EmptyState carte label={m.conduite.triage.loading} />;
    return (
      <EmptyState carte label={x.failed}>
        <button type="button" className="btn-secondaire mx-auto mt-3 text-sm" onClick={() => void load()}>
          <Icon path={UI_ICONS.refresh} size={14} />
          {m.conduite.retry}
        </button>
      </EmptyState>
    );
  }

  const { open, canRun, exercises } = board;
  const past = exercises.filter((e) => e.status === "closed");
  const last = open ?? past[0];
  const record = exercises.find((e) => e.id === asked);
  const target = ask && exercises.find((e) => e.id === ask.id);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4">
      <ConsoleBand
        eyebrow={x.eyebrow}
        caption={open ? tpl(x.caption_open, { name: open.name, at: when(open.openedAt) }) : x.caption_none}
        metrics={[
          { key: "open", label: x.metric.open, value: n(open ? 1 : 0), signal: open ? "warn" : undefined },
          { key: "closed", label: x.metric.closed, value: n(past.length) },
          { key: "people", label: x.metric.people, value: last ? n(last.participants.length) : "—" },
        ]}
        actions={
          canRun &&
          !open && (
            <button type="button" className="btn-primaire cible-tactile justify-center text-sm" onClick={() => setOpening("")}>
              <Icon path={UI_ICONS.plus} size={14} />
              {x.open_one}
            </button>
          )
        }
      />

      {open ? <Running exercise={open} canRun={canRun} onShow={() => show(open.id)} onCloseIt={() => setAsk({ what: "close", id: open.id })} /> : <EmptyState carte label={canRun ? x.none_run : x.none_read} />}

      <section aria-label={x.promise.title} className="grid gap-3 md:grid-cols-3">
        {([
          ["same", UI_ICONS.users],
          ["apart", UI_ICONS.shield],
          ["watch", UI_ICONS.bell],
        ] as const).map(([k, icon]) => (
          <div key={k} className="carte flex items-start gap-3 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sec/10 text-sec">
              <Icon path={icon} size={17} />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-fg">{x.promise[k]}</h2>
              <p className="mt-0.5 text-[13px] leading-relaxed text-fg-2">{x.promise[`${k}_body`]}</p>
            </div>
          </div>
        ))}
      </section>

      {past.length > 0 && (
        <section aria-labelledby="ex-fermes" className="flex flex-col gap-2">
          <h2 id="ex-fermes" className="surtitre">{x.past}</h2>
          <ul className="carte divide-y divide-line overflow-hidden">
            {past.map((e) => (
              <li key={e.id}>
                <PastRow exercise={e} onOpen={() => show(e.id)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {opening !== null && <OpenExerciseWindow scenarioId={opening || null} onClose={() => setOpening(null)} onOpened={() => show(null)} />}
      {/* Une fenêtre à la fois : le geste remplace la fiche, et y revient. */}
      {record && !ask && <ExerciseRecord key={record.id} exercise={record} canRun={canRun} running={open && open.id !== record.id ? open : null} onClose={() => show(null)} onAsk={(what) => setAsk({ what, id: record.id })} />}
      {target && ask?.what === "close" && <CloseExerciseWindow exercise={target} onClose={() => setAsk(null)} />}
      {target && ask?.what === "erase" && (
        <EraseExerciseWindow
          exercise={target}
          onClose={() => setAsk(null)}
          onErased={() => {
            setAsk(null);
            show(null);
          }}
        />
      )}
    </div>
  );
}

/** L'exercice ouvert : de quoi il s'agit, qui y est, et la porte. */
function Running({ exercise: e, canRun, onShow, onCloseIt }: { exercise: ExerciseView; canRun: boolean; onShow: () => void; onCloseIt: () => void }) {
  const x = useModules().exercice;
  const { when } = useFormat();
  const { enter, entering } = useEnterExercise();
  return (
    <section aria-label={e.name} className="carte overflow-hidden border-amber-500/50">
      <div className="grid gap-x-8 gap-y-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex min-w-0 flex-col items-start gap-3">
          <Pill tone="amber" label={x.status.open} />
          <h2 dir="auto" className="text-xl font-semibold leading-snug tracking-tight text-fg">{e.name}</h2>
          {e.goal && <p dir="auto" className="max-w-prose whitespace-pre-wrap text-sm leading-relaxed text-fg-2">{e.goal}</p>}
          {e.scenario && (
            <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
              <span className="text-fg-3">{x.fact.scenario}</span>
              <PlayedScenario scenario={e.scenario} />
            </p>
          )}
          <p className="text-xs text-fg-3">
            {x.start[e.start]} · {when(e.openedAt)} · <bdi>{e.openedByName}</bdi>
          </p>
          <div className="mt-1 flex flex-wrap gap-2 max-sm:w-full max-sm:flex-col">
            <button type="button" className="btn-primaire cible-tactile justify-center text-sm" disabled={entering} aria-busy={entering} onClick={() => void enter(e.id)}>
              <Icon path={UI_ICONS.flag} size={15} />
              {entering ? x.entering : x.enter}
            </button>
            {canRun && (
              <button type="button" className="btn-secondaire cible-tactile justify-center text-sm" onClick={onCloseIt}>
                {x.close.act}
              </button>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="surtitre">{x.fact.people}</h3>
            <button type="button" className="text-xs font-medium text-sec hover:underline" onClick={onShow}>{x.see}</button>
          </div>
          <div className="max-h-56 overflow-y-auto overscroll-contain">
            <ParticipantList exercise={e} />
          </div>
        </div>
      </div>
    </section>
  );
}

function PastRow({ exercise: e, onOpen }: { exercise: ExerciseView; onOpen: () => void }) {
  const x = useModules().exercice;
  const { n, when } = useFormat();
  const length = useLength();
  const people = e.participants.length;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-1 px-4 py-3 text-start transition-colors hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--focus))]"
    >
      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span dir="auto" className="min-w-0 text-sm font-semibold text-fg">{e.name}</span>
        <span className="text-xs text-fg-3">
          {when(e.openedAt)} · {length(e)}
          {people > 0 && ` · ${people === 1 ? x.people_one : tpl(x.people_many, { n: n(people) })}`}
          {e.scenario && (
            <>
              {" · "}
              <bdi>{tpl(x.played, { id: e.scenario.id })}</bdi>
            </>
          )}
        </span>
      </span>
      <span dir="auto" className="line-clamp-2 text-[13px] leading-relaxed text-fg-2 [text-align:match-parent]">{e.lesson || x.no_lesson}</span>
    </button>
  );
}
