"use client";

// ============================================================================
// IRIS — les lignes du journal d'une opération, jour par jour (ADR 0090)
//
// Comme un cahier de quart : l'heure, l'événement, l'action entreprise, d'où on
// le tient et qui l'écrit. Ce que la plateforme a noté d'elle-même court sur la
// largeur, plus discret, pour ne pas se lire comme une ligne écrite.
// ============================================================================

import { Icon } from "@/components/ui/Icon";
import { feedDot } from "@/lib/feed";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { byDay, writtenLate, type JournalLine, type LogEntryView } from "@/lib/logbook";
import type { Role } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";
import { SideMark } from "@/components/console";

const GRID = "lg:grid lg:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)_15rem] lg:gap-x-5";
const HEAD = "text-[11px] font-semibold uppercase tracking-wider text-fg-3";

export function JournalLines({ lines, bothSides }: { lines: readonly JournalLine[]; /** Les deux côtés y écrivent : chaque ligne dit le sien. */ bothSides: boolean }) {
  const l = useModules().journal.log;
  const f = useFormat();
  return (
    <div>
      <div aria-hidden className={`hidden border-b border-line px-4 pb-2 pt-3 ${GRID}`}>
        {(["time", "event", "action", "source"] as const).map((k) => <span key={k} className={HEAD}>{l.col[k]}</span>)}
      </div>
      {byDay(lines).map(({ day, lines: rows }) => (
        <section key={day ?? "sans-date"} aria-label={day ? f.dateLong(`${day}T12:00`) : l.undated}>
          <h3 className="sticky top-0 z-[1] border-b border-line bg-surface-2 px-4 py-1.5 text-xs font-semibold text-fg-2">{day ? f.weekdayLong(`${day}T12:00`) : l.undated}</h3>
          <ol>
            {rows.map((line) => (
              <li key={line.key} className="border-b border-line last:border-b-0">
                {line.kind === "log" ? <Written entry={line.entry} bothSides={bothSides} /> : (
                  <div className={`flex gap-3 px-4 py-2 ${GRID}`}>
                    <time dateTime={line.at ?? undefined} className="w-12 shrink-0 pt-px font-mono text-xs tabular-nums text-fg-3">{line.at ? f.time(line.at) : line.item.time}</time>
                    <span className="flex min-w-0 items-start gap-2 lg:col-span-3">
                      <span title={l.auto_hint} className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${feedDot(line.item.c)}`} />
                      <span className="sr-only">{l.auto}</span>
                      <span dir="auto" className="min-w-0 break-words text-[13px] leading-relaxed text-fg-2 [text-align:match-parent]">{line.item.txt}</span>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function Written({ entry: e, bothSides }: { entry: LogEntryView; bothSides: boolean }) {
  const m = useModules();
  const l = m.journal.log;
  const f = useFormat();
  const open = useArgos((s) => s.openCommand);
  const n = f.n(e.n);
  const role = m.roles[e.byRole as Role] ?? e.byRole;
  const revised = e.revisions?.length ?? 0;
  const off = e.struck ? "text-fg-3 line-through decoration-1" : "text-fg";
  const said = (text: string | undefined, label: string) =>
    text && (
      <div className="min-w-0">
        <span className={`${HEAD} mb-0.5 block lg:sr-only`}>{label}</span>
        <p dir="auto" className={`whitespace-pre-line break-words text-sm leading-relaxed [text-align:match-parent] ${off}`}>{text}</p>
      </div>
    );
  return (
    <article id={e.id} aria-label={tpl(l.number, { n })} className={`flex gap-3 border-s-2 border-sec/60 px-4 py-3 ps-[14px] ${GRID}`}>
      <div className="w-12 shrink-0">
        <time dateTime={e.at} className="block font-mono text-[13px] font-semibold tabular-nums text-fg">{f.time(e.at)}</time>
        <span className="mt-0.5 block whitespace-nowrap text-[11px] text-fg-3">{tpl(l.number, { n })}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 lg:contents">
        <div className="flex min-w-0 flex-col gap-2">
          {said(e.event, l.col.event) || <span aria-hidden className="hidden text-fg-3 lg:block">—</span>}
          {e.struck && (
            <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-xs leading-snug text-fg-2">
              <Icon path={UI_ICONS.close} size={13} className="mt-0.5 shrink-0" />
              <span dir="auto" className="min-w-0 break-words">{tpl(l.struck, { name: e.struck.byName, when: f.when(e.struck.at), reason: e.struck.reason })}</span>
            </p>
          )}
          {revised > 0 && (
            <details className="group text-xs text-fg-2">
              <summary className="cible-tactile inline-flex cursor-pointer list-none items-center gap-1.5 font-medium hover:text-fg [&::-webkit-details-marker]:hidden">
                <Icon path={UI_ICONS.chevronRight} size={12} className="transition-transform group-open:rotate-90 rtl:rotate-180 rtl:group-open:rotate-90" />
                {revised === 1 ? l.amended_one : tpl(l.amended_many, { n: f.n(revised) })}
              </summary>
              <ul className="mt-1.5 flex flex-col gap-2 border-s border-line ps-3">
                {[...(e.revisions ?? [])].reverse().map((r) => (
                  <li key={r.revisedAt} className="min-w-0 leading-relaxed">
                    <span className="text-fg-3">{tpl(l.before, { when: f.when(r.revisedAt), name: r.revisedByName })}</span>
                    <span dir="auto" className="block break-words text-fg-2 [text-align:match-parent]">
                      <span className="font-mono tabular-nums">{f.time(r.at)}</span> · {[r.event, r.action, r.source].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <div className="min-w-0">{said(e.action, l.col.action) || <span aria-hidden className="hidden text-fg-3 lg:block">—</span>}</div>
        <div className="flex min-w-0 items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1 text-xs leading-snug text-fg-2">
            {e.source && <span dir="auto" className="break-words font-medium text-fg [text-align:match-parent]">{e.source}</span>}
            <span dir="auto" className="break-words [text-align:match-parent]">{e.byName}</span>
            <span title={role} className="truncate text-fg-3">{role}</span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-fg-3">
              {bothSides && <SideMark side={e.side} size="xs" />}
              {e.audience === "all" && (
                <span className="inline-flex items-center gap-1 text-fg-2">
                  <Icon path={UI_ICONS.eye} size={12} />
                  {l.shared[e.side]}
                </span>
              )}
              {writtenLate(e) && <span>{tpl(l.late, { when: f.when(e.recordedAt) })}</span>}
            </span>
          </div>
          {e.mayAmend && (
            <span className="-me-2 flex shrink-0">
              <LineButton icon={UI_ICONS.edit} label={tpl(l.amend_named, { n })} onClick={() => open({ kind: "log", incidentId: e.incidentId, entry: e })} />
              <LineButton icon={UI_ICONS.close} label={tpl(l.strike_named, { n })} onClick={() => open({ kind: "strike", incidentId: e.incidentId, entry: e })} />
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

function LineButton({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg max-lg:h-11 max-lg:w-11">
      <Icon path={icon} size={14} />
    </button>
  );
}
