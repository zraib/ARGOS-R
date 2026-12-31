"use client";

// ============================================================================
// IRIS — un communiqué : le texte tel qu'il sera lu, et son circuit à côté
//
// On vérifie et on approuve ici, le texte sous les yeux. Les gestes montrés sont
// ceux que le serveur accorde à ce compte, à cette étape.
// ============================================================================

import Link from "next/link";
import { useState } from "react";
import { ReleaseComposer } from "@/components/releases/ReleaseComposer";
import { DropModal, IssueModal, ReturnModal } from "@/components/releases/ReleaseWindows";
import { STAGE_TONE } from "@/components/releases/stages";
import { useCopyRelease } from "@/components/releases/useCopyRelease";
import { useReleaseGesture } from "@/components/releases/useReleaseGesture";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import { circuitOf, returnedFor, type CircuitKey, type ReleaseAct, type ReleaseView } from "@/lib/releases";
import { useArgos, useModules } from "@/lib/store";

const STEP_ICON: Record<CircuitKey, string> = { written: UI_ICONS.edit, check: UI_ICONS.shield, approval: UI_ICONS.eye, out: UI_ICONS.megaphone };

export function ReleaseRecord({ release: r, onOpen }: { release: ReleaseView; onOpen: (id: string) => void }) {
  const c = useModules().communiques;
  const { when } = useFormat();
  const incident = useArgos((s) => s.incidents.find((i) => i.id === r.incidentId));
  const { busy, error, play, gone } = useReleaseGesture();
  const { copy } = useCopyRelease(r);
  const [open, setOpen] = useState<"edit" | "return" | "issue" | "drop" | "correct" | null>(null);
  const returned = returnedFor(r);
  const may = (act: ReleaseAct) => r.may.includes(act);
  const close = () => setOpen(null);

  const recall = async () => {
    // On reprend un texte pour le changer : la fenêtre s'ouvre aussitôt.
    if (await play(() => api.recallRelease(r.id), c.done_toast.recalled)) setOpen("edit");
  };
  const button = (label: string, icon: string, onClick: () => void, cls = "btn-secondaire") => (
    <button type="button" className={`${cls} cible-tactile text-sm`} disabled={busy} onClick={onClick}>
      <Icon path={icon} size={14} />
      {label}
    </button>
  );

  return (
    <article className="carte flex min-w-0 flex-col overflow-hidden" aria-labelledby="communique-titre">
      <header className="flex flex-col gap-3 border-b border-line p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span dir="ltr" className="font-mono text-[11px] text-fg-3">{r.id}</span>
          <Pill tone={returned ? "amber" : STAGE_TONE[r.stage]} label={returned ? c.back_to_write : c.stages[r.stage]} />
          {r.corrects && (
            <button type="button" className="cible-tactile text-xs font-medium text-sec underline-offset-2 hover:underline" onClick={() => onOpen(r.corrects ?? "")}>
              {tpl(c.corrects, { id: r.corrects })}
            </button>
          )}
        </div>
        <div>
          <h2 id="communique-titre" dir="auto" className="break-words text-xl font-semibold leading-tight tracking-tight text-fg [text-align:match-parent]">{r.title}</h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs text-fg-3">
            <span>{tpl(c.written_by, { name: r.byName, when: when(r.at) })}</span>
            <span aria-hidden>·</span>
            <Link href={incidentHref(r.incidentId)} aria-label={tpl(c.open_incident, { id: r.incidentId })} className="text-fg-2 underline-offset-2 hover:underline">
              <bdi>{incident?.titre ?? r.incidentId}</bdi>
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {may("check") && button(c.acts.check, UI_ICONS.send, () => void play(() => api.checkRelease(r.id, r.version), c.done_toast.checked), "btn-primaire")}
          {may("approve") && button(c.acts.approve, UI_ICONS.check, () => void play(() => api.approveRelease(r.id, r.version), c.done_toast.approved), "btn-primaire")}
          {may("issue") && button(c.acts.issue, UI_ICONS.megaphone, () => setOpen("issue"), "btn-primaire")}
          {may("send") && (returned
            ? button(c.acts.edit, UI_ICONS.edit, () => setOpen("edit"), "btn-primaire")
            : button(c.acts.send, UI_ICONS.send, () => void play(() => api.sendRelease(r.id), gone), "btn-primaire"))}
          {may("edit") && !returned && button(c.acts.edit, UI_ICONS.edit, () => setOpen("edit"))}
          {may("return") && button(c.acts.return, UI_ICONS.arrowLeft, () => setOpen("return"))}
          {may("recall") && button(c.acts.recall, UI_ICONS.refresh, () => void recall())}
          {may("correct") && button(c.acts.correct, UI_ICONS.edit, () => setOpen("correct"))}
          {(r.stage === "approved" || r.stage === "out") && button(c.acts.copy, UI_ICONS.copy, () => void copy(), "btn-discret")}
          {may("drop") && button(c.acts.drop, UI_ICONS.archive, () => setOpen("drop"), "btn-discret")}
        </div>
        {error && <p role="alert" className="text-[13px] font-medium text-red-700 dark:text-danger-400">{error}</p>}
      </header>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_260px]">
        <div className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
          {returned && <Alert title={tpl(c.returned, { name: returned.byName })} text={returned.note} />}
          {r.hiddenName && r.stage === "check" && <Alert title={tpl(c.hidden, { name: r.hiddenName })} />}
          <p dir="auto" aria-label={c.text} className="max-w-[68ch] whitespace-pre-line break-words text-[15px] leading-[1.7] text-fg [text-align:match-parent]">{r.text}</p>
        </div>
        <aside className="border-t border-line bg-surface-2/60 p-4 sm:p-5 xl:border-s xl:border-t-0" aria-labelledby="communique-circuit">
          <h3 id="communique-circuit" className="surtitre">{c.track}</h3>
          <Track release={r} />
          {r.steps.length > 1 && <History release={r} />}
        </aside>
      </div>

      {open === "edit" && <ReleaseComposer release={r} onClose={close} />}
      {open === "correct" && <ReleaseComposer corrects={r} onClose={close} onSaved={(x) => onOpen(x.id)} />}
      {open === "return" && <ReturnModal release={r} onClose={close} />}
      {open === "issue" && <IssueModal release={r} onClose={close} />}
      {open === "drop" && <DropModal release={r} onClose={close} />}
    </article>
  );
}

function Alert({ title, text }: { title: string; text?: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2.5 text-[13px] leading-relaxed text-fg">
      <Icon path={UI_ICONS.alert} size={16} className="mt-0.5 shrink-0 text-amber-800 dark:text-amber-400" />
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        {text && <p dir="auto" className="mt-0.5 break-words [text-align:match-parent]">{text}</p>}
      </div>
    </div>
  );
}

/** Les quatre temps, de haut en bas : ce qui est fait est plein, ce qui attend est cerclé. */
function Track({ release: r }: { release: ReleaseView }) {
  const c = useModules().communiques;
  const { when } = useFormat();
  return (
    <ol className="mt-3 flex flex-col">
      {circuitOf(r).map((s, i, all) => {
        const said = s.state === "skip" ? c.skip : s.by ? tpl(c.done[s.key], { name: s.by.byName }) : s.state === "now" ? c.now[s.key] : c.todo[s.key];
        const past = s.state === "done" || s.state === "skip";
        const name = s.key === "check" && s.state !== "skip" && r.stage !== "draft" ? (s.by ? (s.by.byRole === "coia" ? c.desk.coia : c.desk.far) : c.desk[r.desk]) : c.circuit[s.key];
        return (
          <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0" {...(s.state === "now" ? { "aria-current": "step" as const } : {})}>
            {i < all.length - 1 && <span aria-hidden className={`absolute bottom-0 start-[13px] top-7 w-0.5 ${past ? "bg-sec/60" : "bg-line"}`} />}
            <span
              aria-hidden
              className={`relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                s.state === "done" ? "border-sec bg-sec text-surface" : s.state === "now" ? "border-2 border-sec bg-surface text-sec" : `border-line-strong bg-surface text-fg-3 ${s.state === "skip" ? "border-dashed" : ""}`
              }`}
            >
              <Icon path={s.state === "done" ? UI_ICONS.check : STEP_ICON[s.key]} size={13} />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={`text-[13px] leading-tight ${s.state === "now" || s.state === "done" ? "font-semibold text-fg" : "text-fg-2"}`}>{name}</p>
              <p className="mt-0.5 break-words text-xs leading-snug text-fg-3">{said}</p>
              {s.by && <p className="text-xs text-fg-3">{when(s.by.at)}</p>}
              {s.key === "out" && r.outlets && <p className="mt-1 text-xs leading-snug text-fg-2">{r.outlets.map((o) => c.outlets[o]).join(" · ")}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function History({ release: r }: { release: ReleaseView }) {
  const c = useModules().communiques;
  const { when } = useFormat();
  return (
    <details className="group mt-5 border-t border-line pt-3">
      <summary className="cible-tactile flex cursor-pointer list-none items-center justify-between text-xs font-medium text-fg-2 hover:text-fg">
        {c.history}
        <Icon path={UI_ICONS.chevronDown} size={14} className="transition-transform group-open:rotate-180" />
      </summary>
      <ol className="mt-2 flex flex-col gap-2.5">
        {[...r.steps].reverse().map((s) => (
          <li key={`${s.step}-${s.at}`} className="text-xs leading-snug">
            <span className="font-medium text-fg">{c.steps[s.step]}</span>
            <span className="text-fg-3"> · {when(s.at)} · <bdi>{s.byName}</bdi></span>
            {s.note && <span dir="auto" className="block text-fg-2 [text-align:match-parent]">{s.note}</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}
