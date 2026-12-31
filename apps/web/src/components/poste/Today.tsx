"use client";

// ============================================================================
// IRIS — « Aujourd'hui » : ce qui attend le responsable d'une entité
//
// Trois questions, dans l'ordre où elles se posent : quels ordres ai-je
// reçus, qu'est-ce qui demande un geste sur mon entité, et à qui dire ce qui
// se passe (compte rendu, demande, signalement). Chaque ligne se fait d'ici :
// elle ouvre son volet ou sa fenêtre.
// ============================================================================

import Link from "next/link";
import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import type { MissingSitrep } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { incidentHref } from "@/lib/nav";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { SIGNAL_FILL, SIGNAL_HALO, SIGNAL_TEXT } from "@/components/console";
import { OrdersInbox } from "@/components/ordres/OrdersInbox";
import { SignalButton } from "@/components/command/SignalButton";
import { usePoste } from "@/components/poste/PosteContext";
import { POSTE_TABS, closedTodos, receivedTodos, refusedTodos, sitrepTodos, sortTodos, type PosteAct, type Todo } from "@/lib/poste";
import type { Sitrep } from "@/lib/sitreps";

export function Today({
  todos,
  served,
  reportable,
  last,
  onOpen,
  onAct,
}: {
  todos: readonly Todo[];
  served: readonly string[];
  reportable: boolean;
  last?: Sitrep;
  onOpen: (tab: string) => void;
  onAct: (act: PosteAct) => void;
}) {
  const poste = usePoste();
  const p = useModules().poste;
  const { n, pct } = useFormat();
  const missing = useArgos((s) => s.sitrepMissing);
  const requests = useArgos((s) => s.myRequests);
  const late = reportable ? missing.find((x) => x.entityKind === poste?.kind && x.entityId === poste.entityId) : undefined;
  const incidents = useArgos((s) => s.incidents);
  const all = useMemo(
    () => sortTodos([...sitrepTodos(late), ...todos, ...closedTodos(poste?.kind, served, incidents), ...refusedTodos(requests?.requests ?? [], Date.now()), ...receivedTodos(requests?.received ?? [])]),
    [late, todos, requests, poste?.kind, served, incidents],
  );

  const phrase = (t: Todo) =>
    tpl(p.todo[t.key], Object.fromEntries(Object.entries(t.vars ?? {}).map(([k, v]) => [k, typeof v === "string" ? v : k === "pct" ? pct(v) : n(v)])));

  return (
    <>
      <OrdersInbox />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="carte overflow-hidden" aria-labelledby="poste-a-faire">
            <header className="flex items-center gap-2 border-b border-line px-4 py-3">
              <h3 id="poste-a-faire" className="text-[13px] font-semibold text-fg">{p.todo_title}</h3>
              {all.length > 0 && <span className="rounded-full bg-surface-3 px-1.5 text-[11px] tabular-nums text-fg-2">{n(all.length)}</span>}
            </header>
            {all.length === 0 ? (
              <div className="flex items-start gap-3 px-4 py-5">
                <span aria-hidden className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                  <Icon path={UI_ICONS.check} size={13} strokeWidth={2.5} />
                </span>
                <div>
                  <p className="text-[13px] font-medium text-fg">{p.todo_none}</p>
                  <p className="mt-0.5 text-xs text-fg-3">{p.todo_none_hint}</p>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {all.map((t, i) => (
                  <li key={`${t.key}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                    <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${SIGNAL_FILL[t.signal]} ${SIGNAL_HALO[t.signal]}`} />
                    <p className="min-w-0 flex-1 basis-52">
                      {/* Pas de <bdi> : une phrase qui s'ouvre sur un pourcentage y prendrait le sens latin. */}
                      <span className="block text-[13px] font-medium leading-snug text-fg">{phrase(t)}</span>
                      <span className={`text-[11px] font-semibold ${SIGNAL_TEXT[t.signal]}`}>{p.signal[t.signal]}</span>
                    </p>
                    {t.act ? (
                      <button type="button" className={`${t.signal === "crit" ? "btn-primaire" : "btn-secondaire"} cible-tactile shrink-0 px-3 py-1.5 text-xs`} onClick={() => onAct(t.act!)}>
                        {p.act[t.act]}
                      </button>
                    ) : t.tab ? (
                      <button type="button" className="btn-secondaire cible-tactile shrink-0 px-3 py-1.5 text-xs" onClick={() => onOpen(t.tab!)}>
                        {p.open_tab}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Operations served={served} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
          {reportable && <Pulse late={late} last={last} onPublish={() => onAct("sitrep")} />}
          <Ask onAsk={() => onAct("request")} onOpen={() => onOpen(POSTE_TABS.requests)} />
          <SignalCard />
        </div>
      </div>
    </>
  );
}

/** Un geste vers les centres : son titre, où il en est, son bouton. */
function Tile({ title, children, action }: { title: string; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <section className="carte flex flex-col gap-3 p-4">
      <div>
        <h3 className="text-[13px] font-semibold text-fg">{title}</h3>
        <div className="mt-1 text-xs leading-relaxed text-fg-2">{children}</div>
      </div>
      <div className="mt-auto">{action}</div>
    </section>
  );
}

function Pulse({ late, last, onPublish }: { late?: MissingSitrep; last?: Sitrep; onPublish: () => void }) {
  const p = useModules().poste;
  const { n, dayTime, when } = useFormat();
  const cadence = useArgos((s) => s.sitrepCadenceMin);
  const never = late && (late.lastAt === null || late.overdueMin < 0);
  const state = !late ? p.pulse_ok : never ? p.pulse_never : tpl(p.pulse_late, { h: n(Math.max(1, Math.round(late.overdueMin / 60))) });
  return (
    <Tile
      title={p.pulse_title}
      action={
        <button type="button" className={`${late ? "btn-primaire" : "btn-secondaire"} cible-tactile w-full justify-center text-sm`} onClick={onPublish}>
          <Icon path={UI_ICONS.legend} size={14} />
          {p.sr_publish}
        </button>
      }
    >
      <p className={`font-semibold ${SIGNAL_TEXT[!late ? "ok" : never ? "warn" : "crit"]}`}>{state}</p>
      {late?.reminder && <p className="font-medium text-fg">{tpl(p.pulse_reminded, { name: late.reminder.byName, when: when(late.reminder.at) })}</p>}
      {last && <p>{tpl(p.pulse_last, { when: dayTime(last.publishedAt) })}</p>}
      <p className="text-fg-3">{tpl(p.pulse_due, { h: n(Math.max(1, Math.round(cadence / 60))) })}</p>
    </Tile>
  );
}

function Ask({ onAsk, onOpen }: { onAsk: () => void; onOpen: () => void }) {
  const p = useModules().poste;
  const { n } = useFormat();
  const mine = useArgos((s) => s.myRequests);
  const pending = mine?.requests.filter((r) => r.status === "open").length ?? 0;
  return (
    <Tile
      title={p.ask_title}
      action={
        <button type="button" className="btn-secondaire cible-tactile w-full justify-center text-sm" onClick={onAsk}>
          <Icon path={UI_ICONS.send} size={14} />
          {p.act.request}
        </button>
      }
    >
      {mine && <p>{mine.hospital ? tpl(p.ask_hint_hospital, { name: mine.hospital.name }) : p.ask_hint[mine.to]}</p>}
      {pending > 0 ? (
        <button type="button" className="cible-tactile font-semibold text-accent hover:underline" onClick={onOpen}>
          {tpl(p.ask_pending, { n: n(pending) })}
        </button>
      ) : (
        <p className="text-fg-3">{p.ask_empty}</p>
      )}
    </Tile>
  );
}

function SignalCard() {
  const p = useModules().poste;
  const can = useCan("signals:create");
  if (!can) return null;
  return (
    <Tile title={p.signal_title} action={<SignalButton className="w-full justify-center" quiet />}>
      <p>{p.signal_hint}</p>
    </Tile>
  );
}

/** Les opérations en cours que le compte voit, celles que l'entité sert d'abord. */
function Operations({ served }: { served: readonly string[] }) {
  const p = useModules().poste;
  const incidents = useArgos((s) => s.incidents);
  const rows = useMemo(
    () =>
      incidents
        .filter((i) => !i.archived && i.st !== "closed")
        .map((i) => ({ i, sert: served.includes(i.id) }))
        .sort((a, b) => Number(b.sert) - Number(a.sert)),
    [incidents, served],
  );
  return (
    <section className="carte overflow-hidden" aria-labelledby="poste-operations">
      <h3 id="poste-operations" className="border-b border-line px-4 py-3 text-[13px] font-semibold text-fg">{p.ops_title}</h3>
      {rows.length === 0 ? (
        <p className="px-4 py-4 text-[13px] text-fg-3">{p.ops_none}</p>
      ) : (
        <ul className="max-h-[22rem] divide-y divide-line overflow-y-auto">
          {rows.map(({ i, sert }) => (
            <li key={i.id}>
              <Link href={incidentHref(i.id)} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2">
                <span dir="ltr" className="shrink-0 font-mono text-[11px] text-fg-3">{i.id}</span>
                <span dir="auto" className="min-w-0 flex-1 truncate text-[13px] text-fg [text-align:match-parent]">{i.titre}</span>
                {sert && <span className="shrink-0 rounded-md bg-sec/10 px-1.5 py-0.5 text-[11px] font-semibold text-sec">{p.ops_served}</span>}
                <Icon path={UI_ICONS.chevronRight} size={14} className="shrink-0 text-fg-3 rtl:rotate-180" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
