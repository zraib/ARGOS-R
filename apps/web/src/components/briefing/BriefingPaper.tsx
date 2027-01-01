"use client";

import type { BriefingDesk } from "@/components/briefing/useBriefingDesk";
import { PrintSheet } from "@/components/ui/PrintSheet";
import { linesOf, PARTS } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useArgos, useModules } from "@/lib/store";

/** Le briefing sur papier : ce qu'on a sous les yeux, signé ou non, et qui l'a tiré. */
export function BriefingPaper({ desk, onDone }: { desk: BriefingDesk; onDone: () => void }) {
  const m = useModules();
  const b = m.briefing;
  const f = useFormat();
  const me = useArgos((s) => s.sessionUser?.nom ?? "");
  const { incident: i, parts } = desk;
  return (
    <PrintSheet title={`${desk.title} ${i.id}`} onDone={onDone}>
      <header>
        <p>{desk.banner ? `${desk.banner} · ` : ""}IRIS · {i.id}</p>
        <h1>{desk.title}</h1>
        <p dir="auto"><strong>{i.titre}</strong> · {i.region}</p>
        <p>{desk.signature}</p>
        <p><small>{tpl(m.journal.sheet.edited, { when: f.dateTime(Date.now()), name: me })}</small></p>
      </header>
      {PARTS.map((k, n) => {
        const lines = linesOf(parts[k]);
        const List = k === "next" ? "ol" : "ul";
        return (
          <section key={k}>
            <h2>{f.n(n + 1)}. {b.parts[k]}</h2>
            {lines.length === 0 ? <p>{b.view.empty_part}</p> : <List>{lines.map((x, j) => <li key={j}><bdi>{x}</bdi></li>)}</List>}
          </section>
        );
      })}
    </PrintSheet>
  );
}
