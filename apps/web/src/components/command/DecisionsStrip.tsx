"use client";

// ============================================================================
// IRIS — « Attend votre décision » : ce que ce compte, et lui seul ou ses pairs,
// peut faire avancer (ADR 0042)
//
// Un PC FAR demandé pour le COIA, une clôture proposée pour ceux qui la
// valident, un signalement à trancher, un communiqué dont c'est le tour. Rien à décider : la bande ne se montre pas.
// ============================================================================

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { Icon } from "@/components/ui/Icon";
import { awaitingFar, commandGestures, type CommandWindow } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { releaseHref } from "@/lib/nav";
import { hasPermission } from "@/lib/permissions";
import { awaitingMe, since } from "@/lib/releases";
import { toDecide } from "@/lib/signals";
import { useArgos, useModules } from "@/lib/store";

export interface Decision {
  key: string;
  at: string;
  what: string;
  title: string;
  ref: string;
  icon: string;
  action: string;
  /** L'opération dont c'est l'étape suivante ; un signalement ou un communiqué n'en a pas. */
  incidentId?: string;
  /** La fenêtre où l'on tranche, ou l'écran où l'on lit d'abord. */
  window?: CommandWindow;
  href?: string;
}

export function useDecisions(): Decision[] {
  const { dispositif: d, communiques: c } = useModules();
  const releases = useArgos((s) => s.releasesBoard);
  const incidents = useArgos((s) => s.incidents);
  const board = useArgos((s) => s.signalsBoard);
  const role = useArgos((s) => s.role);
  const matricule = useArgos((s) => s.sessionUser?.matricule ?? "");
  const permissions = useArgos((s) => s.permissions);
  return useMemo(() => {
    const me = { role, matricule, can: (p: string) => hasPermission(permissions, p) };
    const out: Decision[] = [];
    for (const i of incidents) {
      const may = commandGestures(i, me);
      const add = (kind: "activate" | "closure" | "end", act: { at: string; byName: string }, text: string, action: string, icon: string) =>
        out.push({ key: `${i.id}-${kind}`, at: act.at, what: tpl(text, { name: act.byName }), title: i.titre, ref: i.id, incidentId: i.id, icon, action, window: { kind, incidentId: i.id } });
      if (awaitingFar(i) && i.command?.requested && may.includes("activate")) add("activate", i.command.requested, d.decisions.activate, d.acts.activate, UI_ICONS.shield);
      if (i.closure?.proposed && may.includes("closure")) add("closure", i.closure.proposed, d.decisions.closure, d.acts.closure.button, UI_ICONS.check);
      if (i.command?.far?.endProposed && may.includes("end")) add("end", i.command.far.endProposed, d.decisions.end, d.acts.end.button, UI_ICONS.flag);
    }
    for (const s of toDecide(board, matricule)) {
      out.push({ key: s.id, at: s.at, what: tpl(d.decisions.signal, { name: s.byName }), title: s.title, ref: s.id, icon: UI_ICONS.flag, action: d.signals.decide, window: { kind: "decide", signalId: s.id } });
    }
    for (const r of awaitingMe(releases)) {
      const kind = r.stage === "check" ? "check" : r.stage === "approval" ? "approve" : r.stage === "approved" ? "issue" : "edit";
      out.push({ key: r.id, at: since(r), what: tpl(c.decision[kind], { name: r.steps.at(-1)?.byName ?? r.byName }), title: r.title, ref: r.id, icon: UI_ICONS.megaphone, action: c.read, href: releaseHref(r.id) });
    }
    return out.sort((a, b) => a.at.localeCompare(b.at));
  }, [d, c, incidents, board, releases, role, matricule, permissions]);
}

/** Lit ce qu'il faut pour savoir ce qui attend ce compte. */
export function useLoadDecisions(): void {
  const loadSignals = useArgos((s) => s.loadSignals);
  const loadReleases = useArgos((s) => s.loadReleases);
  const known = useArgos((s) => s.permissions !== null);
  useEffect(() => {
    if (!known) return;
    void loadSignals();
    void loadReleases();
  }, [known, loadSignals, loadReleases]);
}

export function DecisionsStrip() {
  const d = useModules().dispositif;
  const f = useFormat();
  const decisions = useDecisions();
  useLoadDecisions();
  if (decisions.length === 0) return null;
  return (
    <section aria-label={d.decisions.title} className="carte overflow-hidden">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span aria-hidden className="h-2 w-2 rounded-full bg-amber-500" />
        <h2 className="text-sm font-semibold text-fg">{d.decisions.title}</h2>
        <span className="rounded-md bg-surface-3 px-1.5 font-mono text-[11px] font-semibold leading-5 tabular-nums text-fg-2">{f.n(decisions.length)}</span>
      </header>
      <ul className="divide-y divide-line">
        {decisions.map((x) => <DecisionRow key={x.key} decision={x} />)}
      </ul>
    </section>
  );
}

/** Une décision : ce qui est demandé, sur quoi, depuis quand, et le geste. */
export function DecisionRow({ decision: x }: { decision: Decision }) {
  const f = useFormat();
  const open = useArgos((s) => s.openCommand);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
      <Icon path={x.icon} size={16} className="shrink-0 text-amber-800 dark:text-amber-400" />
      <div className="min-w-0 flex-1 basis-56">
        <p dir="auto" className="truncate text-sm font-medium text-fg [text-align:match-parent]">{x.title}</p>
        <p className="truncate text-xs text-fg-2">
          {x.what}
          <span className="text-fg-3"> · <span className="font-mono">{x.ref}</span> · {f.when(x.at)}</span>
        </p>
      </div>
      {x.href ? (
        <Link href={x.href} aria-label={`${x.action} · ${x.title}`} className="btn-secondaire cible-tactile justify-center whitespace-nowrap text-xs max-sm:w-full">
          {x.action}
        </Link>
      ) : (
        <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-xs max-sm:w-full" onClick={() => x.window && open(x.window)}>
          {x.action}
        </button>
      )}
    </li>
  );
}
