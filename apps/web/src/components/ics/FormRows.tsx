"use client";

import { useState } from "react";
import { STATUS } from "@/components/ics/tones";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { inForce, ofKind, subjectOf, type IcsForm, type IcsKind } from "@/lib/ics";
import { UI_ICONS } from "@/lib/icons";
import { COLLABORATEURS_CIVILS } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";

/**
 * Le dossier, nature par nature : ce qui fait foi et ce qui se prépare ; les
 * versions remplacées se déplient. Une nature sans formulaire le dit, et
 * propose de le préparer.
 */
export function FormRows({ kinds, forms, onOpen, onPrepare }: { kinds: readonly IcsKind[]; forms: readonly IcsForm[]; onOpen: (id: string) => void; /** Absent : ce compte ne prépare pas de formulaire. */ onPrepare?: (kind: IcsKind) => void }) {
  return (
    <ul className="divide-y divide-line">
      {kinds.map((k) => (
        <KindRow key={k} kind={k} forms={ofKind(forms, k)} onOpen={onOpen} onPrepare={onPrepare} />
      ))}
    </ul>
  );
}

function KindRow({ kind, forms, onOpen, onPrepare }: { kind: IcsKind; forms: IcsForm[]; onOpen: (id: string) => void; onPrepare?: (kind: IcsKind) => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const b = m.fiches.board;
  const { n } = useFormat();
  const civil = useArgos((s) => COLLABORATEURS_CIVILS.includes(s.role));
  const [all, setAll] = useState(false);
  const standing = new Set(inForce(forms, [kind]).map((f) => f.id));
  const live = forms.filter((f) => f.status !== "approved" || standing.has(f.id));
  const older = forms.length - live.length;
  return (
    <li className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        <span aria-hidden className={`flex h-9 w-11 shrink-0 items-center justify-center rounded-lg font-mono text-[13px] font-semibold tabular-nums ${standing.size > 0 ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" : "bg-surface-3 text-fg-2"}`}>{kind}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold leading-tight text-fg">{m.ics[`f${kind}`]}</h3>
          <p className="mt-0.5 text-xs leading-snug text-fg-2">{forms.length === 0 ? <><span className="font-medium text-fg">{civil ? b.none_open : b.none}.</span> {c.kinds_hint[kind]}</> : c.kinds_hint[kind]}</p>
        </div>
        {onPrepare && (
          <button type="button" className={`${forms.length === 0 ? "btn-secondaire" : "btn-discret"} cible-tactile shrink-0 whitespace-nowrap text-xs`} aria-label={`${forms.length === 0 ? b.prepare : b.renew}, ${m.ics[`f${kind}`]}`} onClick={() => onPrepare(kind)}>
            {forms.length === 0 ? b.prepare : b.renew}
          </button>
        )}
      </div>
      {forms.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 sm:ps-14">
          {(all ? forms : live).map((f) => (
            <li key={f.id}>
              <FormRow form={f} replaced={f.status === "approved" && !standing.has(f.id)} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      )}
      {older > 0 && (
        <button type="button" aria-expanded={all} className="btn-discret cible-tactile mt-1 text-xs sm:ms-14" onClick={() => setAll((v) => !v)}>
          {all ? b.less : tpl(b.more, { n: n(older) })}
        </button>
      )}
    </li>
  );
}

/** Un formulaire en une ligne : sa zone ou sa période, qui l'a touché en dernier, où il en est. */
export function FormRow({ form: f, named = false, replaced = false, onOpen }: { form: IcsForm; /** Dire sa nature : hors de sa rubrique, elle ne se devine pas. */ named?: boolean; replaced?: boolean; onOpen: (id: string) => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const fmt = useFormat();
  const last = f.history[f.history.length - 1];
  const about = subjectOf(f);
  return (
    <button type="button" onClick={() => onOpen(f.id)} className="group flex min-h-11 w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-start transition-colors hover:border-line-strong hover:bg-surface-2">
      <span className="min-w-0 flex-1">
        <span dir="auto" className={`block break-words text-[13px] font-semibold leading-snug [text-align:match-parent] ${replaced ? "text-fg-2" : "text-fg"}`}>
          {named ? `${tpl(c.code, { kind: f.kind })} · ${m.ics[`f${f.kind}`]}` : about || f.period || c.no_period}
        </span>
        <span className="mt-0.5 block text-xs leading-snug text-fg-2">
          <span className="font-mono text-fg-3">{f.id}</span>
          {(named || about) && f.period && <> · <bdi>{f.period}</bdi></>}
          {last && <> · <bdi>{tpl(m.fiches.board.written_by, { name: last.byName || last.by, when: fmt.when(last.at) })}</bdi></>}
        </span>
      </span>
      <Pill tone={replaced ? "gray" : STATUS[f.status].tone} label={m.ics[STATUS[f.status].key]} size="sm" />
      <Icon path={UI_ICONS.chevronRight} size={14} className="shrink-0 text-fg-3 rtl:rotate-180 max-sm:hidden" />
    </button>
  );
}
