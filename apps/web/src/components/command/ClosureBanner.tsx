"use client";

import { Icon } from "@/components/ui/Icon";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";

/** Où en est la clôture : proposée et qui tranche, renvoyée et pourquoi, ou validée. Rien à dire sinon. */
export function ClosureBanner({ incident }: { incident: Incident }) {
  const c = useModules().dispositif.closure;
  const f = useFormat();
  const me = useArgos((s) => s.sessionUser?.matricule ?? "").toLowerCase();
  const validates = useCan("closure:update");
  const { proposed, refused, validated } = incident.closure ?? {};
  const closed = incident.st === "closed";
  const act = closed ? validated : (proposed ?? refused);
  if (!act) return null;
  const waiting = !closed && !!proposed;
  const text = tpl(closed ? c.closed : waiting ? c.proposed : c.refused, { name: act.byName });
  const next = waiting ? (proposed.by.toLowerCase() === me ? c.proposed_mine : validates ? null : c.proposed_wait) : closed && proposed ? tpl(c.closed_proposed, { name: proposed.byName }) : null;
  return (
    <div role="status" className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${waiting ? "border-amber-500/40 bg-amber-500/10" : "border-line bg-surface-2/60"}`}>
      <Icon path={closed ? UI_ICONS.check : waiting ? UI_ICONS.clock : UI_ICONS.alert} size={17} className={`mt-0.5 shrink-0 ${waiting ? "text-amber-800 dark:text-amber-400" : "text-fg-2"}`} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-fg">
          {text}
          <span className="font-normal text-fg-3"> · {f.when(act.at)}</span>
        </p>
        {act.note && <p dir="auto" className="mt-0.5 leading-relaxed text-fg-2 [text-align:match-parent]">« {act.note} »</p>}
        {next && <p className="mt-0.5 text-fg-2">{next}</p>}
      </div>
    </div>
  );
}
