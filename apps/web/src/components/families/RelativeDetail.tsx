"use client";

// ============================================================================
// IRIS — une demande de famille : qui est cherché, qui rappeler, où on en est
//
// Trois temps : chercher, reconnaître, rappeler. Les pistes se tranchent une à
// une ; reconnue, la personne passe en tête avec ce qu'on peut dire à la famille.
// ============================================================================

import Link from "next/link";
import { useState } from "react";
import { FactList } from "@/components/console";
import { RelativeModal } from "@/components/families/RelativeModal";
import { CloseRequestModal, FamilyAdvice, FamilyCallModal } from "@/components/families/RelativeWindows";
import { TraceBody } from "@/components/families/trace";
import { useFamilyGesture } from "@/components/families/useFamilyGesture";
import { STAGE_TONE } from "@/components/families/stages";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { api } from "@/lib/api";
import { REQUEST_STAGES, soughtName, type RelativeRequest, type RelativesBoard } from "@/lib/families";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";

const PHONE = "M6.6 3.5h3l1.5 4-2 1.5a12 12 0 0 0 5.9 5.9l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z";
const STEP_ICON = { searching: UI_ICONS.search, located: UI_ICONS.check, closed: PHONE } as const;

export function RelativeDetail({ request: r, board, onChanged }: { request: RelativeRequest; board: RelativesBoard; onChanged: (board: RelativesBoard) => void }) {
  const f = useModules().familles;
  const d = f.detail;
  const { n, when } = useFormat();
  const incident = useArgos((s) => s.incidents.find((i) => i.id === r.incidentId));
  const { busy, error, play } = useFamilyGesture();
  const [open, setOpen] = useState<"edit" | "call" | "close" | null>(null);
  const keep = board.canKeep;
  const closed = r.stage === "closed";
  const { match } = r;
  const others = r.hits.filter((h) => h.key !== match?.trace.key);

  const judge = async (key: string, same: boolean) => {
    const data = await play(() => api.judgeTrace(r.id, key, same), same ? d.recognised : d.dismissed);
    if (data) onChanged(data);
  };
  const reopen = async () => {
    const data = await play(() => api.reopenRelative(r.id), d.reopened);
    if (data) onChanged(data);
  };
  const saved = (next: RelativesBoard) => {
    onChanged(next);
    setOpen(null);
  };
  const button = (label: string, icon: string, onClick: () => void, cls = "btn-secondaire") => (
    <button type="button" className={`${cls} cible-tactile text-sm`} disabled={busy} onClick={onClick}>
      <Icon path={icon} size={14} />
      {label}
    </button>
  );

  return (
    <article className="flex min-w-0 flex-col gap-4" aria-labelledby="proche-nom">
      <header className="carte flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-2">
              <span dir="ltr" className="font-mono text-[11px] text-fg-3">{r.id}</span>
              <Pill tone={STAGE_TONE[r.stage]} label={f.search.stages[r.stage]} />
            </div>
            <h2 id="proche-nom" dir="auto" className="mt-1 break-words text-xl font-semibold leading-tight tracking-tight text-fg [text-align:match-parent]">{soughtName(r.sought)}</h2>
            <p className="mt-1 text-xs text-fg-3">{tpl(f.search.taken, { when: when(r.at), name: r.byName })}</p>
          </div>
          {keep && (
            <div className="flex flex-wrap gap-2">
              {closed ? (
                button(d.reopen, UI_ICONS.refresh, () => void reopen())
              ) : (
                <>
                  {button(d.edit, UI_ICONS.edit, () => setOpen("edit"))}
                  {button(d.close, UI_ICONS.archive, () => setOpen("close"), "btn-discret")}
                </>
              )}
            </div>
          )}
        </div>
        <Track stage={r.stage} />
        {error && <p role="alert" className="text-[13px] font-medium text-red-700 dark:text-danger-400">{error}</p>}
      </header>

      {match && (
        <section className="carte flex flex-col gap-3 p-4 sm:p-5" aria-labelledby="proche-reconnu">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="proche-reconnu" className="text-[13px] font-semibold text-fg">{d.found}</h3>
            <p className="text-xs text-fg-3">{tpl(d.found_by, { when: when(match.at), name: match.byName })}</p>
          </div>
          <TraceBody trace={match.trace} />
          {match.lost && <p className="text-xs text-fg-2">{d.lost}</p>}
          {!closed && <FamilyAdvice match={match} />}
          {keep && !closed && (
            <div className="flex flex-wrap gap-2">
              {button(d.note_call, PHONE, () => setOpen("call"), "btn-primaire")}
              {button(f.trace.other, UI_ICONS.close, () => void judge(match.trace.key, false))}
            </div>
          )}
        </section>
      )}

      {r.closed && (
        <section className="carte p-4 sm:p-5">
          <p className="text-sm font-semibold text-fg">{d.closed[r.closed.how]}</p>
          <p className="mt-0.5 text-xs text-fg-3">{tpl(d.closed_by, { when: when(r.closed.at), name: r.closed.byName })}</p>
          {r.closed.note && <p dir="auto" className="mt-2 text-[13px] text-fg-2 [text-align:match-parent]">{r.closed.note}</p>}
        </section>
      )}

      {!closed && (!match || others.length > 0) && (
        <section className="flex flex-col gap-2" aria-labelledby="proche-pistes">
          <h3 id="proche-pistes" className="flex items-center gap-2 px-1 text-[13px] font-semibold text-fg">
            {match ? d.leads_other : d.leads}
            <span className="rounded-full bg-surface-3 px-1.5 text-[11px] tabular-nums text-fg-2">{n(others.length)}</span>
          </h3>
          {others.length === 0 ? (
            <p className="carte p-4 text-[13px] leading-relaxed text-fg-2">{d.leads_none}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {others.map((h) => (
                <li key={h.key} className="carte flex flex-wrap items-start gap-x-4 gap-y-3 p-4">
                  <div className="min-w-0 flex-1 basis-64">
                    <TraceBody trace={h} closeness={h.closeness} fresh={!!h.newSince} />
                  </div>
                  {keep && (
                    <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                      <button type="button" className={`${match ? "btn-secondaire" : "btn-primaire"} cible-tactile justify-center text-sm`} disabled={busy} aria-label={tpl(f.trace.act, { what: f.trace.same, name: `${h.name}, ${h.place.name}` })} onClick={() => void judge(h.key, true)}>
                        {f.trace.same}
                      </button>
                      <button type="button" className="btn-discret cible-tactile justify-center text-sm" disabled={busy} aria-label={tpl(f.trace.act, { what: f.trace.other, name: `${h.name}, ${h.place.name}` })} onClick={() => void judge(h.key, false)}>
                        {f.trace.other}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="carte p-4 sm:p-5" aria-labelledby="proche-qui">
          <h3 id="proche-qui" className="mb-3 text-[13px] font-semibold text-fg">{d.sought}</h3>
          <FactList
            facts={[
              { label: f.request.sex, value: r.sought.sex ? f.request[r.sought.sex] : d.unknown },
              { label: d.age, value: r.sought.age === undefined ? d.unknown : tpl(f.trace.years, { n: n(r.sought.age) }) },
              { label: d.seen, value: <span dir="auto">{r.sought.lastSeen ?? d.unknown}</span> },
              { label: d.marks, value: <span dir="auto">{r.sought.marks ?? d.unknown}</span> },
              {
                label: d.incident,
                value: incident ? (
                  <Link className="text-sec underline-offset-2 hover:underline" href={incidentHref(r.incidentId)}>
                    <bdi>{incident.titre}</bdi>
                  </Link>
                ) : (
                  r.incidentId
                ),
              },
            ]}
          />
        </section>
        <section className="carte flex flex-col p-4 sm:p-5" aria-labelledby="proche-famille">
          <h3 id="proche-famille" className="mb-3 text-[13px] font-semibold text-fg">{d.caller}</h3>
          <FactList
            facts={[
              { label: f.request.caller, value: <span dir="auto">{r.caller.name}</span> },
              { label: f.request.link, value: <span dir="auto">{r.caller.link ?? d.unknown}</span> },
              { label: f.request.phone, value: <a dir="ltr" aria-label={tpl(d.call, { phone: r.caller.phone })} href={`tel:${r.caller.phone.replace(/[^\d+]/g, "")}`} className="font-mono text-sec underline-offset-2 hover:underline">{r.caller.phone}</a> },
            ]}
          />
          {r.calls.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <h4 className="surtitre">{d.calls}</h4>
              <ol className="mt-2 flex flex-col gap-2.5">
                {[...r.calls].reverse().map((c) => (
                  <li key={c.at} className="text-[13px] leading-snug">
                    <span className="font-medium text-fg">{d.call_result[c.result]}</span>
                    <span className="text-xs text-fg-3"> · {when(c.at)} · <bdi>{c.byName}</bdi></span>
                    {c.note && <span dir="auto" className="block text-fg-2 [text-align:match-parent]">{c.note}</span>}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </div>

      {open === "edit" && <RelativeModal request={r} opensFor={board.opensFor} onClose={() => setOpen(null)} onSaved={saved} />}
      {open === "call" && <FamilyCallModal request={r} onClose={() => setOpen(null)} onSaved={saved} />}
      {open === "close" && <CloseRequestModal request={r} onClose={() => setOpen(null)} onSaved={saved} />}
    </article>
  );
}

/** Chercher, reconnaître, rappeler : ce qui est fait est plein, l'étape en cours est cerclée. */
function Track({ stage }: { stage: RelativeRequest["stage"] }) {
  const d = useModules().familles.detail;
  const at = REQUEST_STAGES.indexOf(stage);
  return (
    <ol aria-label={d.track} className="grid grid-cols-3">
      {REQUEST_STAGES.map((s, i) => {
        // L'étape en cours est la suivante : reconnue, il reste à rappeler.
        const now = at + (stage === "closed" ? 1 : stage === "located" ? 1 : 0);
        const state = i < now ? "done" : i === now ? "now" : "todo";
        return (
          <li key={s} className="relative flex min-w-0 flex-col items-center gap-1.5 px-1 text-center" {...(state === "now" ? { "aria-current": "step" as const } : {})}>
            {i > 0 && <span aria-hidden className={`absolute end-1/2 top-[17px] h-0.5 w-full ${state === "todo" ? "bg-line" : "bg-sec/60"}`} />}
            <span
              aria-hidden
              className={`relative z-[1] flex h-9 w-9 items-center justify-center rounded-full border ${
                state === "done" ? "border-sec bg-sec text-surface" : state === "now" ? "border-2 border-sec bg-surface text-sec" : "border-line-strong bg-surface text-fg-3"
              }`}
            >
              <Icon path={state === "done" ? UI_ICONS.check : STEP_ICON[s]} size={16} />
            </span>
            <span className={`text-xs leading-tight ${state === "todo" ? "text-fg-3" : "font-semibold text-fg"}`}>{d.steps[s]}</span>
          </li>
        );
      })}
    </ol>
  );
}
