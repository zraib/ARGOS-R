"use client";

// ============================================================================
// IRIS — préparer un formulaire ICS (ADR 0093)
//
// On n'ouvre jamais une page blanche : la nature choisie, chaque rubrique est
// déjà écrite avec les données de l'opération. L'officier relit, corrige,
// complète, puis enregistre son brouillon. Les textes de chaque nature vivent
// côte à côte : changer de tuile ne perd pas ce qu'on a corrigé.
// ============================================================================

import { useMemo, useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, SelectField, TextField } from "@/components/console";
import { FormFields } from "@/components/ics/FormFields";
import { failureText } from "@/components/ics/failure";
import { useIcsText, type IcsText } from "@/components/ics/useIcsText";
import { namesIn } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { ICS_KINDS, ICS_LIMITS, ICS_SECTIONS, draftOf, draftReady, hasContent, ofKind, subjectOf, type IcsForm, type IcsKind } from "@/lib/ics";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

const NONE: never[] = [];
type Start = "live" | "last";

export interface FormStart {
  /** La nature déjà choisie. */
  kind?: IcsKind;
  /** La version à reprendre. */
  from?: IcsForm;
}

interface Props {
  incident: Incident;
  start?: FormStart;
  onClose: () => void;
  onCreated: (id: string) => void;
}

export function FormComposer(props: Props) {
  const { fiches, fenetres } = useModules();
  const text = useIcsText(props.incident);
  const [opened, setOpened] = useState(false);
  // Une fois écrit, le texte ne bouge plus sous la main de celui qui le reprend.
  if (!opened && text.ready) setOpened(true);
  if (!opened)
    return (
      <ComposerModal title={fiches.compose.title} eyebrow={fenetres.eb.ics} size="2xl" onClose={props.onClose} preview={<ComposerSummary code={props.incident.id} title={props.incident.titre} facts={NONE} />}>
        <ComposerStep index={1} last title={fiches.compose.title} done={false}>
          <p role="status" className="py-6 text-sm text-fg-2">{fiches.compose.loading}</p>
        </ComposerStep>
      </ComposerModal>
    );
  return <Writing {...props} text={text} />;
}

function Writing({ incident, start, onClose, onCreated, text }: Props & { text: IcsText }) {
  const m = useModules();
  const c = m.conduite.ics;
  const w = m.fiches.compose;
  const fmt = useFormat();
  const board = useArgos((s) => s.icsBoard);
  const create = useArgos((s) => s.createIcsForm);
  const showToast = useArgos((s) => s.showToast);
  const [kind, setKind] = useState<IcsKind>(start?.kind ?? "202");
  const subjects = useMemo(() => text.subjects(kind), [text, kind]);
  const [picked, setPicked] = useState<Partial<Record<IcsKind, string>>>(() => {
    const from = start?.from;
    const named = from && text.subjects(from.kind).find((s) => s.label === subjectOf(from));
    return from && named ? { [from.kind]: named.key } : {};
  });
  const subject = subjects.find((s) => s.key === picked[kind]) ?? subjects[0];
  const about = kind === "204" ? w.subject_204 : w.subject_214;
  const last = useMemo(() => {
    if (start?.from?.kind === kind) return start.from;
    return ofKind((board?.forms ?? NONE).filter((f) => f.incidentId === incident.id), kind).find((f) => !subject || subjectOf(f) === subject.label);
  }, [board, incident.id, kind, subject, start]);
  const [wants, setWants] = useState<Start>(start?.from ? "last" : "live");
  const from: Start = last ? wants : "live";
  const [period, setPeriod] = useState(text.periods[0]);

  /** Les textes ouverts, un par choix : la base d'où l'on part, et ce qu'on en a fait. */
  const key = `${kind}/${subject?.key ?? ""}/${from}`;
  const [open, setOpen] = useState<Record<string, { base: Record<string, string>; typed: Record<string, string> }>>({});
  const fresh = useMemo(() => (from === "last" && last ? draftOf(last).sections : text.write(kind, subject?.key)), [from, last, text, kind, subject]);
  const base = open[key]?.base ?? fresh;
  const sections = { ...base, ...open[key]?.typed };
  // Le premier texte montré pour ce choix reste celui dont on part.
  if (!open[key]) setOpen((o) => ({ ...o, [key]: { base: fresh, typed: {} } }));
  const live = useMemo(() => (from === "last" ? text.write(kind, subject?.key) : base), [from, text, kind, subject, base]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keys = ICS_SECTIONS[kind];
  const written = keys.filter((k) => sections[k]?.trim()).length;
  const named = namesIn(Object.values(sections).join("\n"), text.hidden);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await create({ kind, incidentId: incident.id, period: period.trim(), sections });
    setBusy(false);
    if (!r.ok) return setError(r.detail ?? failureText(r.reason, c));
    showToast(tpl(c.created, { id: r.id ?? "" }));
    onClose();
    if (r.id) onCreated(r.id);
  };

  let step = start?.kind ? 0 : 1;
  const next = () => (step += 1);
  return (
    <ComposerModal
      title={start?.kind ? `${tpl(c.code, { kind })} · ${m.ics[`f${kind}`]}` : w.title}
      eyebrow={tpl(w.eyebrow, { id: incident.id })}
      size="2xl"
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={w.submit}
      busy={busy}
      error={error}
      blocked={!draftReady({ period, sections })}
      checks={[{ key: "written", label: w.check, ok: hasContent(kind, sections) }]}
      previewHint={named.length > 0 ? tpl(w.civil, { list: named.slice(0, 3).join(m.briefing.line.sep) }) : w.intro}
      preview={
        <ComposerSummary
          code={tpl(c.code, { kind })}
          title={m.ics[`f${kind}`]}
          facts={[
            { label: c.incident_label, value: <span dir="auto">{incident.titre}</span> },
            ...(subject ? [{ label: about, value: <span dir="auto">{subject.label}</span> }] : []),
            { label: c.period_label, value: <span dir="auto">{period.trim() || c.no_period}</span> },
            { label: c.col_filled, value: `${fmt.n(written)} / ${fmt.n(keys.length)}` },
          ]}
        />
      }
    >
      {!start?.kind && (
        <ComposerStep index={1} title={c.kind_label} done>
          <ChoiceTiles<IcsKind>
            label={c.kind_label}
            hideLabel
            columns="grid-cols-1 sm:grid-cols-2"
            tiles={ICS_KINDS.map((k) => ({ value: k, code: tpl(c.code, { kind: k }), title: m.ics[`f${k}`], sub: c.kinds_hint[k] }))}
            value={kind}
            onChange={setKind}
          />
        </ComposerStep>
      )}
      {subject && subjects.length > 1 && (
        <ComposerStep index={next()} title={about} done>
          <SelectField hideLabel label={about} value={subject.key} onChange={(k) => setPicked((p) => ({ ...p, [kind]: k }))} options={subjects.map((s) => ({ value: s.key, label: s.label }))} />
        </ComposerStep>
      )}
      {last && (
        <ComposerStep index={next()} title={w.start} done>
          <ChoiceTiles<Start>
            label={w.start}
            hideLabel
            columns="grid-cols-1 sm:grid-cols-2"
            value={from}
            onChange={setWants}
            tiles={[
              { value: "live", title: w.from_live, sub: w.from_live_hint, icon: UI_ICONS.refresh },
              { value: "last", title: last.period ? tpl(w.from_last, { id: last.id, period: last.period }) : last.id, sub: w.from_last_hint, icon: UI_ICONS.file },
            ]}
          />
        </ComposerStep>
      )}
      <ComposerStep index={next()} title={c.period_label} done={!!period.trim()}>
        <PeriodField value={period} periods={text.periods} onChange={setPeriod} />
      </ComposerStep>
      <FormFields
        key={key}
        kind={kind}
        first={next()}
        sections={sections}
        live={live}
        back={from === "last" ? w.refresh : w.restore}
        onChange={(k, v) => setOpen((o) => ({ ...o, [key]: { base, typed: { ...o[key]?.typed, [k]: v } } }))}
      />
    </ComposerModal>
  );
}

/** La période, en un geste : celle qui court, ou la suivante ; on la réécrit au besoin. */
export function PeriodField({ value, periods, onChange }: { value: string; periods: readonly [string, string]; onChange: (v: string) => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const w = m.fiches.compose;
  return (
    <div className="flex flex-col gap-2">
      <ChoiceTiles<string>
        label={c.period_label}
        hideLabel
        compact
        columns="grid-cols-1 sm:grid-cols-2"
        value={value}
        onChange={onChange}
        tiles={[
          { value: periods[0], title: periods[0], sub: w.period_now },
          { value: periods[1], title: periods[1], sub: w.period_next },
        ]}
      />
      <TextField hideLabel label={c.period_label} value={value} maxLength={ICS_LIMITS.period} placeholder={c.period_ph} onChange={onChange} />
    </div>
  );
}
