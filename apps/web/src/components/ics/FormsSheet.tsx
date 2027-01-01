"use client";

import { useSectionLabel } from "@/components/ics/FormFields";
import { STATUS } from "@/components/ics/tones";
import { PrintSheet } from "@/components/ui/PrintSheet";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ICS_SECTIONS, linesIn, type IcsForm } from "@/lib/ics";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** Un formulaire, ou tout le plan d'action, sur papier : chacun dit sa période et qui l'a approuvé. */
export function FormsSheet({ incident: i, title, forms, onDone }: { incident: Incident; title: string; forms: readonly IcsForm[]; onDone: () => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const f = useFormat();
  const label = useSectionLabel();
  const me = useArgos((s) => s.sessionUser?.nom ?? "");
  const exercise = useArgos((s) => s.exercise !== null);
  const seal = (x: IcsForm) => (x.approved ? tpl(c.approved_by, { name: x.approved.byName || x.approved.by, when: f.dateTime(x.approved.at) }) : tpl(m.fiches.record.unsigned, { state: m.ics[STATUS[x.status].key].toLocaleLowerCase() }));
  return (
    <PrintSheet title={`${title} ${i.id}`} onDone={onDone}>
      <header>
        <p>{exercise ? `${m.exercice.word.toLocaleUpperCase()} · ` : ""}IRIS · {i.id}</p>
        <h1>{title}</h1>
        <p dir="auto"><strong>{i.titre}</strong> · {i.region}</p>
        <p><small>{tpl(m.journal.sheet.edited, { when: f.dateTime(Date.now()), name: me })}</small></p>
      </header>
      {forms.map((x) => (
        <section key={x.id} className="feuillet">
          <h2>{tpl(c.code, { kind: x.kind })} · {m.ics[`f${x.kind}`]}</h2>
          <p><small>{x.id} · <bdi>{x.period || c.no_period}</bdi> · {seal(x)}</small></p>
          {ICS_SECTIONS[x.kind].map((k) => {
            const lines = linesIn(x.sections[k]);
            return (
              <div key={k}>
                <h3>{label(x.kind, k)}</h3>
                {lines.length === 0 ? <p>{c.empty_section}</p> : lines.map((line, n) => <p key={n} dir="auto">{line}</p>)}
              </div>
            );
          })}
        </section>
      ))}
    </PrintSheet>
  );
}
