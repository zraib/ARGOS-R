"use client";

import { PrintSheet } from "@/components/ui/PrintSheet";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { byDay, type JournalLine } from "@/lib/logbook";
import type { Role } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** Le journal sur papier : dans l'ordre des faits, du premier au dernier, comme un cahier se lit. */
export function JournalSheet({ incident, lines, onDone }: { incident: Incident; lines: readonly JournalLine[]; onDone: () => void }) {
  const m = useModules();
  const l = m.journal.log;
  const f = useFormat();
  const me = useArgos((s) => s.sessionUser?.nom ?? "");
  const ordered = [...lines].reverse();
  return (
    <PrintSheet title={`${l.title} ${incident.id}`} onDone={onDone}>
      <header>
        <p>IRIS · {incident.id}</p>
        <h1>{l.title}</h1>
        <p dir="auto"><strong>{incident.titre}</strong> · {incident.region}</p>
        <p>{tpl(m.journal.sheet.edited, { when: f.dateTime(Date.now()), name: me })} · {tpl(m.journal.sheet.lines, { n: f.n(lines.length) })}</p>
      </header>
      <table>
        <thead>
          <tr>{(["time", "event", "action", "source"] as const).map((k) => <th key={k} scope="col">{l.col[k]}</th>)}</tr>
        </thead>
        {byDay(ordered).map(({ day, lines: rows }) => (
          <tbody key={day ?? "sans-date"}>
            <tr><th colSpan={4} scope="rowgroup">{day ? f.dateLong(`${day}T12:00`) : l.undated}</th></tr>
            {rows.map((line) =>
              line.kind === "auto" ? (
                <tr key={line.key}>
                  <td>{line.at ? f.time(line.at) : line.item.time}</td>
                  <td colSpan={2} dir="auto">{line.item.txt}</td>
                  <td>{l.auto_hint}</td>
                </tr>
              ) : (
                <tr key={line.key} className={line.entry.struck ? "raye" : undefined}>
                  <td>{f.time(line.entry.at)}<br /><small>{tpl(l.number, { n: f.n(line.entry.n) })}</small></td>
                  <td dir="auto">{line.entry.event}</td>
                  <td dir="auto">{line.entry.action}</td>
                  <td>
                    {line.entry.source && <span dir="auto">{line.entry.source}<br /></span>}
                    <small>{tpl(l.by, { name: line.entry.byName, role: m.roles[line.entry.byRole as Role] ?? line.entry.byRole })}</small>
                    {line.entry.struck && <small className="motif"><br />{tpl(l.struck, { name: line.entry.struck.byName, when: f.when(line.entry.struck.at), reason: line.entry.struck.reason })}</small>}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        ))}
      </table>
    </PrintSheet>
  );
}
