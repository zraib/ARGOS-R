"use client";

// ============================================================================
// IRIS — main courante ORSEC
//
// Les décisions s'y ajoutent et ne s'y modifient pas : l'auteur et l'heure sont
// ceux du serveur. Le plan ORSEC et les plans du registre s'y inscrivent
// d'eux-mêmes : déclenchés, levés, chaque action faite. Un rail par jour, la
// plus récente en haut ; on peut ne relire que les décisions.
// ============================================================================

import { useState, type FormEvent } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { AreaField, FilterChips } from "@/components/console";
import { DashPanel } from "@/components/dashboards/DashPanel";
import { usePlans } from "@/components/plans/usePlans";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { UI_ICONS } from "@/lib/icons";
import { planHref } from "@/lib/nav";
import { JOURNAL_FILTERS, ORSEC_LIMITS, byDay, entryPlan, inFilter, type JournalFilter, type OrsecBoardView, type OrsecEntry } from "@/lib/orsec";
import type { Plan } from "@/lib/plans";
import { failureText } from "./failure";

/** Entrées montrées d'emblée ; le reste se déplie. */
const SHOWN = 12;

const MARK: Record<OrsecEntry["kind"], { icon: string; dot: string }> = {
  decision: { icon: UI_ICONS.edit, dot: "border-sec/50 bg-sec/10 text-sec" },
  activation: { icon: UI_ICONS.alert, dot: "border-danger-500 bg-danger-500/15 text-red-700 dark:text-danger-400" },
  stand_down: { icon: UI_ICONS.power, dot: "border-line-strong bg-surface-2 text-fg-2" },
  plan_activation: { icon: UI_ICONS.alert, dot: "border-danger-500 bg-danger-500/15 text-red-700 dark:text-danger-400" },
  plan_stand_down: { icon: UI_ICONS.power, dot: "border-line-strong bg-surface-2 text-fg-2" },
  plan_action: { icon: UI_ICONS.check, dot: "border-emerald-600 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  plan_action_undone: { icon: UI_ICONS.close, dot: "border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-400" },
};

export function JournalPanel({ board, className }: { board: OrsecBoardView; className?: string }) {
  const j = useModules().anticipation.orsec.log;
  const f = useFormat();
  const { plans } = usePlans();
  const [filter, setFilter] = useState<JournalFilter>("all");
  const [all, setAll] = useState(false);
  const list = board.journal.filter((e) => inFilter(e, filter));
  const shown = all ? list : list.slice(0, SHOWN);
  const last = board.journal.find((e) => e.kind === "decision");

  return (
    <DashPanel title={j.title} className={className} insight={last ? tpl(j.insight, { t: f.when(last.at), name: last.authorName || last.author }) : undefined}>
      <div className="flex flex-col gap-4">
        {board.canRecord && <Record />}
        {board.journal.length === 0 ? (
          <p className="text-[13px] text-fg-2">{j.none}</p>
        ) : (
          <>
            <FilterChips<JournalFilter>
              label={j.filter}
              value={filter}
              onChange={setFilter}
              format={f.n}
              options={JOURNAL_FILTERS.map((k) => ({ value: k, label: j.show[k], count: board.journal.filter((e) => inFilter(e, k)).length }))}
            />
            {byDay(shown).map((d) => (
              <section key={d.day} aria-label={f.dateLong(d.at)}>
                <h3 className="surtitre mb-2">{f.dateLong(d.at)}</h3>
                <ol className="relative flex flex-col">
                  <span aria-hidden className="absolute inset-y-4 start-[13px] w-px bg-line" />
                  {d.entries.map((e) => <Entry key={e.id} e={e} plans={plans} />)}
                </ol>
              </section>
            ))}
            {!all && list.length > shown.length && (
              <button type="button" className="btn-discret cible-tactile self-start text-[13px]" onClick={() => setAll(true)}>{tpl(j.more, { n: f.n(list.length) })}</button>
            )}
            {board.journalTotal > board.journal.length && <p className="text-xs text-fg-3">{tpl(j.partial, { n: f.n(board.journal.length), total: f.n(board.journalTotal) })}</p>}
          </>
        )}
      </div>
    </DashPanel>
  );
}

function Entry({ e, plans }: { e: OrsecEntry; plans: readonly Plan[] }) {
  const j = useModules().anticipation.orsec.log;
  const f = useFormat();
  const mark = MARK[e.kind];
  const p = e.text && e.kind !== "decision" ? entryPlan(e, plans) : null;
  const main = "whitespace-pre-line break-words text-sm leading-snug text-fg [text-align:match-parent]";
  return (
    <li className="flex items-start gap-3 py-1.5">
      <span aria-hidden className={`relative z-[1] flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded-full border bg-clip-padding ${mark.dot}`}>
        <Icon path={mark.icon} size={13} strokeWidth={2.2} />
      </span>
      <div className="min-w-0 flex-1">
        {e.kind !== "decision" && <p className="text-xs font-semibold leading-snug text-fg-2">{j.kind[e.kind]}</p>}
        {!p ? e.text && <p dir="auto" className={main}>{e.text}</p> : <p dir="auto" className={main}>{p.action || p.name}</p>}
        <p className="mt-0.5 text-xs leading-snug text-fg-3">
          <time dateTime={e.at} className="tabular-nums">{f.time(e.at)}</time> · <bdi>{e.authorName || e.author}</bdi>
          {p?.id && (
            <>
              {" · "}
              <ScreenLink href={planHref(p.id)} className="underline underline-offset-2 hover:text-fg" text="">{p.action ? p.name : p.id}</ScreenLink>
            </>
          )}
        </p>
      </div>
    </li>
  );
}

/** Consigner une décision, sur place : en crise, on n'ouvre pas une fenêtre pour écrire une ligne. */
function Record() {
  const a = useModules().anticipation.orsec;
  const j = a.log;
  const { n } = useFormat();
  const record = useArgos((s) => s.recordOrsecDecision);
  const showToast = useArgos((s) => s.showToast);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const size = text.trim().length;

  const submit = async (ev: Pick<FormEvent, "preventDefault">) => {
    ev.preventDefault();
    if (busy || size === 0) return;
    if (size < ORSEC_LIMITS.decisionMin) return setError(j.short);
    setBusy(true);
    setError(null);
    const r = await record(text.trim());
    setBusy(false);
    if (!r.ok) return setError(failureText(r.reason, a));
    setText("");
    showToast(j.recorded);
  };

  return (
    <form
      noValidate
      onSubmit={(ev) => void submit(ev)}
      // Ctrl ou ⌘ + Entrée consigne sans quitter le clavier.
      onKeyDown={(ev) => { if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) void submit(ev); }}
      className="flex flex-col gap-2 border-b border-line pb-4"
    >
      <AreaField
        label={j.field}
        rows={2}
        value={text}
        maxLength={ORSEC_LIMITS.decision}
        placeholder={j.placeholder}
        error={error}
        hint={size > ORSEC_LIMITS.decision * 0.8 ? tpl(j.chars, { n: n(size), max: n(ORSEC_LIMITS.decision) }) : j.hint}
        onChange={(v) => {
          setText(v);
          setError(null);
        }}
      />
      <button type="submit" className="btn-primaire cible-tactile self-end text-[13px]" disabled={busy || size === 0} aria-busy={busy}>
        <Icon path={UI_ICONS.check} size={14} />
        {j.record}
      </button>
    </form>
  );
}
