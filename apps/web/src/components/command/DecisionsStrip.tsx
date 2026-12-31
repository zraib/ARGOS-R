"use client";

// ============================================================================
// IRIS — « Attend votre décision » : ce que ce compte, et lui seul ou ses pairs,
// peut faire avancer (ADR 0042)
//
// Un PC FAR demandé pour le COIA, une clôture proposée pour ceux qui la
// valident, un signalement à trancher. Rien à décider : la bande ne se montre pas.
// ============================================================================

import { useEffect, useMemo } from "react";
import { Icon } from "@/components/ui/Icon";
import { awaitingFar, commandGestures, type CommandWindow } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { hasPermission } from "@/lib/permissions";
import { toDecide } from "@/lib/signals";
import { useArgos, useModules } from "@/lib/store";
import { useMyPermissions } from "@/lib/usePermissions";

interface Decision {
  key: string;
  at: string;
  what: string;
  title: string;
  ref: string;
  icon: string;
  action: string;
  window: CommandWindow;
}

export function useDecisions(): Decision[] {
  const d = useModules().dispositif;
  const incidents = useArgos((s) => s.incidents);
  const board = useArgos((s) => s.signalsBoard);
  const role = useArgos((s) => s.role);
  const matricule = useArgos((s) => s.sessionUser?.matricule ?? "");
  const permissions = useMyPermissions();
  return useMemo(() => {
    const me = { role, matricule, can: (p: string) => hasPermission(permissions, p) };
    const out: Decision[] = [];
    for (const i of incidents) {
      const may = commandGestures(i, me);
      const add = (kind: "activate" | "closure" | "end", act: { at: string; byName: string }, text: string, action: string, icon: string) =>
        out.push({ key: `${i.id}-${kind}`, at: act.at, what: tpl(text, { name: act.byName }), title: i.titre, ref: i.id, icon, action, window: { kind, incidentId: i.id } });
      if (awaitingFar(i) && i.command?.requested && may.includes("activate")) add("activate", i.command.requested, d.decisions.activate, d.acts.activate, UI_ICONS.shield);
      if (i.closure?.proposed && may.includes("closure")) add("closure", i.closure.proposed, d.decisions.closure, d.acts.closure.validate, UI_ICONS.check);
      if (i.command?.far?.endProposed && may.includes("end")) add("end", i.command.far.endProposed, d.decisions.end, d.acts.end.button, UI_ICONS.flag);
    }
    for (const s of toDecide(board, matricule)) {
      out.push({ key: s.id, at: s.at, what: tpl(d.decisions.signal, { name: s.byName }), title: s.title, ref: s.id, icon: UI_ICONS.flag, action: d.signals.decide, window: { kind: "decide", signalId: s.id } });
    }
    return out.sort((a, b) => a.at.localeCompare(b.at));
  }, [d, incidents, board, role, matricule, permissions]);
}

export function DecisionsStrip() {
  const d = useModules().dispositif;
  const f = useFormat();
  const open = useArgos((s) => s.openCommand);
  const loadSignals = useArgos((s) => s.loadSignals);
  const known = useMyPermissions() !== null;
  const decisions = useDecisions();
  useEffect(() => {
    if (known) void loadSignals();
  }, [known, loadSignals]);
  if (decisions.length === 0) return null;
  return (
    <section aria-label={d.decisions.title} className="carte overflow-hidden">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span aria-hidden className="h-2 w-2 rounded-full bg-amber-500" />
        <h2 className="text-sm font-semibold text-fg">{d.decisions.title}</h2>
        <span className="rounded-md bg-surface-3 px-1.5 font-mono text-[11px] font-semibold leading-5 tabular-nums text-fg-2">{f.n(decisions.length)}</span>
      </header>
      <ul className="divide-y divide-line">
        {decisions.map((x) => (
          <li key={x.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
            <Icon path={x.icon} size={16} className="shrink-0 text-amber-800 dark:text-amber-400" />
            <div className="min-w-0 flex-1 basis-56">
              <p dir="auto" className="truncate text-sm font-medium text-fg [text-align:match-parent]">{x.title}</p>
              <p className="truncate text-xs text-fg-2">
                {x.what}
                <span className="text-fg-3"> · <span className="font-mono">{x.ref}</span> · {f.when(x.at)}</span>
              </p>
            </div>
            <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm max-sm:w-full" onClick={() => open(x.window)}>
              {x.action}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
