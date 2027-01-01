"use client";

// ============================================================================
// IRIS — le briefing d'une opération (ADR 0091)
//
// À gauche, les versions : les données du moment, puis ce qui a été signé. À
// droite, le texte. En haut, ce qu'on en fait : le présenter, le signer,
// l'imprimer, l'emporter, ou le garder ouvert sur la carte.
// ============================================================================

import Link from "next/link";
import { useRouter } from "next/navigation";
import { DeskWindows } from "@/components/briefing/DeskWindows";
import { PartsView } from "@/components/briefing/PartsView";
import { useBriefingDesk, type BriefingDesk } from "@/components/briefing/useBriefingDesk";
import { VersionHead, VersionMarks } from "@/components/briefing/VersionHead";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { typeIcon } from "@/lib/helpers";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { HREF, incidentHref } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useOpens } from "@/lib/useNavContext";

export function OperationBriefing({ incident: i, asked }: { incident: Incident; /** La version que l'adresse demande. */ asked?: string | null }) {
  const b = useModules().briefing;
  const v = b.view;
  const desk = useBriefingDesk(i, asked);
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const openBriefing = useArgos((s) => s.openBriefing);
  const focusIncident = useArgos((s) => s.focusIncident);
  const incidentTypes = useArgos((s) => s.incidentTypes);

  return (
    <div className="flex flex-col gap-4">
      <header className="carte flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${i.sev === "high" ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-surface-3 text-fg-2"}`}>
            <Icon path={typeIcon(i.type, incidentTypes)} size={22} />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fg-2"><span className="font-mono text-fg-3">{i.id}</span> · <bdi>{i.region}</bdi></p>
            <h2 dir="auto" className="break-words text-lg font-semibold leading-tight tracking-tight text-fg [text-align:match-parent]">
              <Link href={incidentHref(i.id)} className="underline-offset-4 hover:underline">{i.titre}</Link>
            </h2>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {mapOpen && (
            <button
              type="button"
              className="btn-discret cible-tactile whitespace-nowrap text-sm"
              onClick={() => {
                openBriefing(i.id);
                focusIncident(i);
                router.push(HREF.map);
              }}
            >
              <Icon path={NAV_ICONS.map} size={15} className="shrink-0" />
              {v.open_window}
            </button>
          )}
          <button type="button" className="btn-discret cible-tactile whitespace-nowrap text-sm" disabled={!desk.ready} onClick={() => void desk.copy()}>
            <Icon path={UI_ICONS.copy} size={15} />
            {v.copy}
          </button>
          <button type="button" className="btn-discret cible-tactile whitespace-nowrap text-sm" disabled={!desk.ready} onClick={() => desk.setOpen({ kind: "print" })}>
            <Icon path={UI_ICONS.file} size={15} />
            {v.print}
          </button>
          <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm" disabled={!desk.ready} onClick={() => desk.setOpen({ kind: "show" })}>
            <Icon path={UI_ICONS.easel} size={15} />
            {v.show}
          </button>
          {desk.writes && (
            <button type="button" className="btn-primaire cible-tactile col-span-2 whitespace-nowrap text-sm" disabled={!desk.live.ready} onClick={() => desk.setOpen({ kind: "sign" })}>
              <Icon path={UI_ICONS.edit} size={15} />
              {v.sign}
            </button>
          )}
        </div>
      </header>

      {i.st === "closed" && <p className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-[13px] text-fg-2">{v.closed}</p>}
      {desk.failed && (
        <p role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-danger-400">
          {v.failed}
          <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={desk.retry}>{v.retry}</button>
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[264px_minmax(0,1fr)]">
        <Versions desk={desk} />
        <article aria-busy={!desk.ready} className="carte overflow-hidden">
          {desk.ready ? (
            <>
              <VersionHead desk={desk} />
              <PartsView parts={desk.parts} />
            </>
          ) : (
            <p role="status" className="py-16 text-center text-sm text-fg-3">{v.loading}</p>
          )}
        </article>
      </div>
      <DeskWindows desk={desk} />
    </div>
  );
}

function Versions({ desk }: { desk: BriefingDesk }) {
  const v = useModules().briefing.view;
  const f = useFormat();
  const row = (on: boolean) => `flex w-full flex-col gap-1 px-3.5 py-3 text-start transition-colors focus-visible:-outline-offset-2 ${on ? "bg-sec/[0.08] shadow-[inset_3px_0_0_rgb(var(--sec))] rtl:shadow-[inset_-3px_0_0_rgb(var(--sec))]" : "hover:bg-surface-2"}`;
  return (
    <nav aria-label={v.versions} className="carte overflow-hidden lg:sticky lg:top-0">
      <ul className="divide-y divide-line">
        <li>
          <button type="button" aria-current={!desk.shown || undefined} className={row(!desk.shown)} onClick={() => desk.pick("live")}>
            <span className="flex items-center gap-2 text-sm font-semibold text-fg">
              <span aria-hidden className="h-2 w-2 rounded-full bg-sec" />
              {v.live}
            </span>
          </button>
        </li>
        {desk.signed.map((x) => {
          const on = desk.shown?.id === x.id;
          return (
            <li key={x.id}>
              <button type="button" aria-current={on || undefined} className={row(on)} onClick={() => desk.pick(x.id)}>
                <span className={`flex items-baseline justify-between gap-2 text-sm font-semibold ${x.withdrawn ? "text-fg-3 line-through" : "text-fg"}`}>
                  {desk.nameOf(x)}
                  <span className="shrink-0 text-xs font-normal tabular-nums text-fg-2">{f.when(x.at)}</span>
                </span>
                <span dir="auto" className="truncate text-xs text-fg-2 [text-align:match-parent]">{x.byName}</span>
                <span className="flex flex-wrap gap-1 empty:hidden"><VersionMarks side={desk.side} briefing={x} size="sm" /></span>
              </button>
            </li>
          );
        })}
      </ul>
      {desk.reads && desk.signed.length === 0 && !desk.failed && <div className="border-t border-line p-3"><EmptyState label={v.versions_none} /></div>}
    </nav>
  );
}
