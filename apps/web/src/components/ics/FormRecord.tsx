"use client";

// ============================================================================
// IRIS — la fiche d'un formulaire ICS : rubriques, état, historique
//
// Le formulaire est relu dans le magasin à chaque rendu : un geste fait sur un
// autre poste s'y voit aussitôt. Un formulaire retiré ailleurs (ou sorti de la
// portée du compte) ferme la fenêtre. Les passages proposés sont ceux que le
// serveur donne (`next`) : on n'approuve pas ce qu'on a soumis, et renvoyer à
// un autre ce qu'il a soumis demande une phrase (ADR 0093).
// ============================================================================

import { useEffect, useState } from "react";
import { AreaField, ComposerModal, ComposerStep, ComposerSummary, RecordAction, RecordModal, RecordNote, RecordSection } from "@/components/console";
import { PeriodField } from "@/components/ics/FormComposer";
import { FormFields, useSectionLabel } from "@/components/ics/FormFields";
import { FormsSheet } from "@/components/ics/FormsSheet";
import { failureText } from "@/components/ics/failure";
import { STATUS } from "@/components/ics/tones";
import { useIcsText } from "@/components/ics/useIcsText";
import { Pill } from "@/components/ui/Pill";
import { namesIn } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ICS_LIMITS, ICS_SECTIONS, changesOf, contentEditable, draftOf, draftReady, hasContent, historyRows, linesIn, returnedBy, submittedBy, type IcsDraft, type IcsForm, type IcsHistoryRow, type IcsStatus } from "@/lib/ics";
import { subjectIn } from "@/lib/ics-draft";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import type { IcsResult } from "@/lib/store/slices/ics";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

type Mode = "view" | "edit" | "return" | "remove";

export function FormRecord({ id, onClose, onRenew }: { id: string; onClose: () => void; /** Préparer la version suivante à partir de celle-ci. */ onRenew?: (form: IcsForm) => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const w = m.fiches.record;
  const fmt = useFormat();
  const board = useArgos((s) => s.icsBoard);
  const incident = useArgos((s) => s.incidents.find((i) => i.id === board?.forms.find((x) => x.id === id)?.incidentId));
  const setIcsStatus = useArgos((s) => s.setIcsStatus);
  const deleteIcsForm = useArgos((s) => s.deleteIcsForm);
  const showToast = useArgos((s) => s.showToast);
  const me = useArgos((s) => s.sessionUser?.matricule ?? "");
  const f = board?.forms.find((x) => x.id === id) ?? null;
  const [mode, setMode] = useState<Mode>("view");
  const [note, setNote] = useState("");
  const [printing, setPrinting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Retiré sur un autre poste, ou hors de portée : plus rien à montrer.
  useEffect(() => {
    if (board && !f && !busy) onClose();
  }, [board, f, busy, onClose]);

  // Approuvé sur un autre poste pendant la rédaction : la rédaction s'arrête.
  useEffect(() => {
    if (f && mode === "edit" && !contentEditable(f)) setMode("view");
  }, [f, mode]);

  if (!f || !board) return null;
  const sent = submittedBy(f);
  const mine = !!sent && sent.by.toLowerCase() === me.toLowerCase();
  const back = returnedBy(f);

  /** Joue un geste ; en cas d'échec, la raison s'affiche dans la fenêtre. */
  const play = async (act: () => Promise<IcsResult>, toast: string) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    const r = await act();
    setBusy(false);
    if (!r.ok) {
      setError(r.detail ?? failureText(r.reason, c));
      return false;
    }
    showToast(toast);
    return true;
  };
  const go = (to: Mode) => {
    setError(null);
    setMode(to);
  };
  const pass = (to: IcsStatus) => {
    if (to === "draft" && !mine) return go("return");
    void play(() => setIcsStatus(f.id, to), f.status === "approved" ? c.reopened : c.done[to]);
  };
  const label = (to: IcsStatus) => (f.status === "approved" ? c.reopen : to === "draft" && mine ? w.take_back : c.go[to]);
  const cancel = () => go("view");

  if (mode === "edit" && incident) return <Editing form={f} incident={incident} onDone={cancel} />;

  if (mode === "return")
    return (
      <ComposerModal
        size="lg"
        title={tpl(w.return_title, { id: f.id })}
        eyebrow={m.fenetres.eb.ics}
        onClose={cancel}
        onSubmit={() => void play(() => setIcsStatus(f.id, "draft", note.trim()), c.done.draft).then((ok) => ok && (setNote(""), go("view")))}
        submitLabel={w.return_submit}
        submitIcon={UI_ICONS.send}
        cancelLabel={c.cancel}
        busy={busy}
        error={error}
        checks={[{ key: "note", label: w.return_why, ok: note.trim() !== "" }]}
        previewHint={w.return_hint}
        preview={<Summary form={f} incident={incident} />}
      >
        <ComposerStep index={1} last title={w.return_why} done={note.trim() !== ""}>
          <AreaField hideLabel label={w.return_why} rows={4} value={note} maxLength={ICS_LIMITS.note} placeholder={w.return_ph} onChange={setNote} />
        </ComposerStep>
      </ComposerModal>
    );

  if (mode === "remove")
    return (
      <ComposerModal
        danger
        size="lg"
        title={`${c.remove} — ${f.id}`}
        eyebrow={m.fenetres.eb.ics}
        onClose={cancel}
        onSubmit={() => void play(() => deleteIcsForm(f.id), c.removed).then((ok) => ok && onClose())}
        submitLabel={c.remove_yes}
        submitIcon={UI_ICONS.trash}
        cancelLabel={c.cancel}
        busy={busy}
        error={error}
        preview={<Summary form={f} incident={incident} />}
      >
        <ComposerStep index={1} last title={c.remove} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{tpl(c.remove_confirm, { id: f.id })}</p>
        </ComposerStep>
      </ComposerModal>
    );

  return (
    <>
      <RecordModal
        size="2xl"
        title={`${tpl(c.code, { kind: f.kind })} · ${m.ics[`f${f.kind}`]}`}
        eyebrow={`${m.fenetres.eb.ics} · ${f.id}`}
        onClose={onClose}
        error={error}
        summary={<Summary form={f} incident={incident} />}
        actions={
          <>
            {f.next.map((to) => (
              // Le geste attendu (soumettre, approuver) en premier plan ; les retours en arrière en second.
              <RecordAction key={to} tone={to !== "draft" && f.status !== "approved" ? "main" : "other"} icon={to === "approved" ? UI_ICONS.check : to === "draft" ? UI_ICONS.refresh : f.status === "approved" ? UI_ICONS.edit : UI_ICONS.send} label={label(to)} disabled={busy} onClick={() => pass(to)} />
            ))}
            {board.canEdit && contentEditable(f) && incident && <RecordAction icon={UI_ICONS.edit} label={c.edit} disabled={busy} onClick={() => go("edit")} />}
            {board.canCreate && f.status === "approved" && onRenew && <RecordAction tone="main" icon={UI_ICONS.plus} label={w.renew} onClick={() => onRenew(f)} />}
            {incident && <RecordAction icon={UI_ICONS.file} label={w.print} onClick={() => setPrinting(true)} />}
            <RecordAction icon={NAV_ICONS.dashboard} label={tpl(c.open_incident, { id: f.incidentId })} href={incidentHref(f.incidentId)} />
            {board.canDelete && <RecordAction tone="danger" icon={UI_ICONS.trash} label={c.remove} disabled={busy} onClick={() => go("remove")} />}
          </>
        }
      >
        {back && <RecordNote warn>{tpl(w.returned, { name: back.byName || back.by, when: fmt.when(back.at), note: back.note ?? "" })}</RecordNote>}
        {board.canEdit && f.status === "draft" && !hasContent(f.kind, f.sections) && <RecordNote>{w.blank}</RecordNote>}
        {mine && board.canEdit && <RecordNote>{w.yours}</RecordNote>}
        {board.canEdit && f.status === "approved" && <RecordNote>{c.locked_approved}</RecordNote>}
        <Sections form={f} />
        <RecordSection title={c.history}>
          <ol className="flex flex-col">
            {historyRows(f.history).map((row, i) => (
              <li key={`${row.event.at}-${row.event.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
                <Event row={row} kind={f.kind} />
              </li>
            ))}
          </ol>
        </RecordSection>
      </RecordModal>
      {printing && incident && <FormsSheet incident={incident} title={`${tpl(c.code, { kind: f.kind })} ${m.ics[`f${f.kind}`]}`} forms={[f]} onDone={() => setPrinting(false)} />}
    </>
  );
}

/** L'essentiel d'un formulaire, à droite de toutes ses fenêtres. */
function Summary({ form, incident, draft }: { form: IcsForm; incident?: Incident; draft?: IcsDraft }) {
  const m = useModules();
  const c = m.conduite.ics;
  const fmt = useFormat();
  const keys = ICS_SECTIONS[form.kind];
  const { period, sections } = draft ?? form;
  return (
    <ComposerSummary
      code={form.id}
      title={m.ics[`f${form.kind}`]}
      marks={<Pill tone={STATUS[form.status].tone} label={m.ics[STATUS[form.status].key]} size="sm" />}
      facts={[
        { label: c.incident_label, value: <span dir="auto">{incident?.titre ?? form.incidentId}</span> },
        { label: c.period_label, value: <span dir="auto">{period.trim() || c.no_period}</span> },
        { label: c.col_filled, value: `${fmt.n(keys.filter((k) => sections[k]?.trim()).length)} / ${fmt.n(keys.length)}` },
      ]}
    />
  );
}

/** Corriger un formulaire : ses rubriques, chacune à un geste des données du moment. */
function Editing({ form: f, incident, onDone }: { form: IcsForm; incident: Incident; onDone: () => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const w = m.fiches.compose;
  const text = useIcsText(incident);
  const edit = useArgos((s) => s.editIcsForm);
  const showToast = useArgos((s) => s.showToast);
  const [draft, setDraft] = useState<IcsDraft>(() => draftOf(f));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Une zone ou un poste que la plateforme ne reconnaît plus : on ne lui écrit rien.
  const subjects = text.subjects(f.kind);
  const about = subjectIn(f, subjects);
  const live = text.ready && (subjects.length === 0 || about) ? text.write(f.kind, about?.key) : {};
  const named = namesIn(Object.values(draft.sections).join("\n"), text.hidden);

  const save = async () => {
    const changes = changesOf(draft, f);
    if (!changes) {
      showToast(c.unchanged);
      return onDone();
    }
    setBusy(true);
    setError(null);
    const r = await edit(f.id, changes);
    setBusy(false);
    if (!r.ok) return setError(r.detail ?? failureText(r.reason, c));
    showToast(c.saved);
    onDone();
  };

  return (
    <ComposerModal
      size="2xl"
      title={`${tpl(c.code, { kind: f.kind })} · ${m.ics[`f${f.kind}`]}`}
      eyebrow={`${m.fenetres.eb.ics} · ${f.id}`}
      onClose={onDone}
      onSubmit={() => void save()}
      submitLabel={c.save}
      cancelLabel={c.cancel}
      busy={busy}
      error={error}
      blocked={!draftReady(draft)}
      checks={[{ key: "written", label: w.check, ok: hasContent(f.kind, draft.sections) }]}
      previewHint={named.length > 0 ? tpl(w.civil, { list: named.slice(0, 3).join(m.briefing.line.sep) }) : undefined}
      preview={<Summary form={f} incident={incident} draft={draft} />}
    >
      <ComposerStep index={1} title={c.period_label} done={!!draft.period.trim()}>
        <PeriodField value={draft.period} periods={text.periods} onChange={(period) => setDraft((d) => ({ ...d, period }))} />
      </ComposerStep>
      <FormFields kind={f.kind} first={2} sections={draft.sections} live={live} back={w.refresh} onChange={(k, v) => setDraft((d) => ({ ...d, sections: { ...d.sections, [k]: v } }))} />
    </ComposerModal>
  );
}

/** Les rubriques, dans l'ordre du formulaire papier : une ligne par fait. */
function Sections({ form }: { form: IcsForm }) {
  const c = useModules().conduite.ics;
  const label = useSectionLabel();
  return (
    <div className="divide-y divide-line">
      {ICS_SECTIONS[form.kind].map((k) => {
        const lines = linesIn(form.sections[k]);
        return (
          <section key={k} aria-label={label(form.kind, k)} className="grid gap-x-6 gap-y-1.5 py-4 first:pt-0 md:grid-cols-[170px_minmax(0,1fr)]">
            <h3 className="text-sm font-semibold text-fg">{label(form.kind, k)}</h3>
            {lines.length === 0 ? (
              <p className="text-sm text-fg-3">{c.empty_section}</p>
            ) : (
              <ul className="flex max-w-[85ch] flex-col gap-1.5 text-sm leading-relaxed text-fg">
                {lines.map((x, i) => (
                  <li key={i}><span dir="auto" className="block break-words [text-align:match-parent]">{x}</span></li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Un geste de l'historique : ce qui s'est passé, qui, quand. */
function Event({ row, kind }: { row: IcsHistoryRow; kind: IcsForm["kind"] }) {
  const c = useModules().conduite.ics;
  const label = useSectionLabel();
  const fmt = useFormat();
  const e = row.event;
  const fields = (e.fields ?? []).map((k) => (k === "period" ? c.f_period : label(kind, k).toLocaleLowerCase())).join(c.list_sep);
  const what =
    row.what === "created" ? c.ev_created : row.what === "edited" ? tpl(c.ev_edited, { fields }) : row.what === "reopened" ? c.ev_reopened : c.ev_status[row.what];
  return (
    <div className="flex flex-col gap-0.5">
      <p dir="auto" className={`text-sm leading-snug text-fg [text-align:match-parent] ${row.what === "approved" ? "font-semibold" : ""}`}>{what}</p>
      {e.note && <p dir="auto" className="text-[13px] leading-snug text-fg-2 [text-align:match-parent]">{e.note}</p>}
      <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{tpl(c.by_at, { name: e.byName || e.by, when: fmt.dayTime(e.at) })}</p>
    </div>
  );
}
