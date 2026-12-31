"use client";

// ============================================================================
// IRIS — la fiche d'un formulaire ICS : rubriques, état, historique
//
// Le formulaire est relu dans le magasin à chaque rendu : un geste fait sur un
// autre poste s'y voit aussitôt. Un formulaire retiré ailleurs (ou sorti de la
// portée du compte) ferme la fenêtre. Les boutons sont ceux que le serveur
// acceptera : passages permis, rédaction en brouillon et en révision
// seulement.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Pill } from "@/components/ui/Pill";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import {
  ICS_LIMITS,
  ICS_SECTIONS,
  NEXT_STATUSES,
  changesOf,
  contentEditable,
  draftOf,
  draftReady,
  historyRows,
  type IcsDraft,
  type IcsForm,
  type IcsHistoryRow,
  type IcsStatus,
} from "@/lib/ics";
import { AreaField, ComposerModal, ComposerStep, ComposerSummary, RecordAction, RecordModal, RecordNote, RecordSection, TextField } from "@/components/console";
import { failureText } from "./failure";
import { STATUS } from "./tones";

type Mode = "view" | "edit" | "remove";

/** Lignes d'une zone de texte : de quoi voir le texte, sans envahir la fiche. */
const rowsOf = (v: string) => Math.min(12, Math.max(3, v.split("\n").length + 1));

export function FormModal({ id, onClose, startEditing = false }: { id: string; onClose: () => void; startEditing?: boolean }) {
  const m = useModules();
  const c = m.conduite.ics;
  const fmt = useFormat();
  const board = useArgos((s) => s.icsBoard);
  const incidents = useArgos((s) => s.incidents);
  const editIcsForm = useArgos((s) => s.editIcsForm);
  const setIcsStatus = useArgos((s) => s.setIcsStatus);
  const deleteIcsForm = useArgos((s) => s.deleteIcsForm);
  const showToast = useArgos((s) => s.showToast);
  const f = board?.forms.find((x) => x.id === id) ?? null;
  const [mode, setMode] = useState<Mode>(() => (startEditing && f && board?.canEdit && contentEditable(f) ? "edit" : "view"));
  const [draft, setDraft] = useState<IcsDraft | null>(() => (f ? draftOf(f) : null));
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // Retiré sur un autre poste, ou hors de portée : plus rien à montrer.
  useEffect(() => {
    if (board && !f && !busy) onClose();
  }, [board, f, busy, onClose]);

  // Approuvé sur un autre poste pendant la rédaction : la rédaction s'arrête.
  useEffect(() => {
    if (f && mode === "edit" && !contentEditable(f)) setMode("view");
  }, [f, mode]);

  if (!f || !board) return null;
  const st = STATUS[f.status];
  const editable = contentEditable(f);
  const incident = incidents.find((i) => i.id === f.incidentId);
  const lignes = historyRows(f.history);

  /** Joue un geste ; en cas d'échec, la raison s'affiche dans la fenêtre. */
  const jouer = async (geste: () => Promise<{ ok: true } | { ok: false; reason: Parameters<typeof failureText>[0] }>, toast: string) => {
    if (busy) return false;
    setBusy(true);
    setErreur(null);
    const r = await geste();
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return false;
    }
    showToast(toast);
    return true;
  };

  const rediger = () => {
    setDraft(draftOf(f));
    setErreur(null);
    setMode("edit");
  };

  const enregistrer = async () => {
    if (!draft || !draftReady(draft)) return;
    const changes = changesOf(draft, f);
    if (!changes) {
      showToast(c.unchanged);
      setMode("view");
      return;
    }
    if (await jouer(() => editIcsForm(f.id, changes), c.saved)) setMode("view");
  };

  const passer = (to: IcsStatus) =>
    void jouer(() => setIcsStatus(f.id, to), f.status === "approved" && to === "review" ? c.reopened : c.done[to]);

  const retirer = async () => {
    if (await jouer(() => deleteIcsForm(f.id), c.removed)) onClose();
  };

  const annuler = () => {
    setErreur(null);
    setMode("view");
  };

  const label = (to: IcsStatus) => (f.status === "approved" && to === "review" ? c.reopen : c.go[to]);

  const title = `${f.id} · ${tpl(c.code, { kind: f.kind })} ${m.ics[`f${f.kind}`]}`;
  const keys = ICS_SECTIONS[f.kind];
  const written = (sections: Partial<Record<string, string>>) => keys.filter((k) => sections[k]?.trim()).length;
  const sheet = (period: string, sections: Partial<Record<string, string>>) => (
    <ComposerSummary
      code={f.id}
      title={`${tpl(c.code, { kind: f.kind })} ${m.ics[`f${f.kind}`]}`}
      marks={<Pill tone={st.tone} label={m.ics[st.key]} size="sm" />}
      facts={[
        { label: c.incident_label, value: <span dir="auto">{incident?.titre ?? f.incidentId}</span> },
        { label: c.period_label, value: <span dir="auto">{period || c.no_period}</span> },
        { label: c.col_filled, value: `${fmt.n(written(sections))} / ${fmt.n(keys.length)}` },
      ]}
    />
  );

  if (mode === "edit" && draft)
    return (
      <ComposerModal
        size="2xl"
        title={title}
        eyebrow={m.fenetres.eb.ics}
        onClose={annuler}
        onSubmit={() => void enregistrer()}
        submitLabel={c.save}
        cancelLabel={c.cancel}
        busy={busy}
        error={erreur}
        blocked={!draftReady(draft)}
        checks={keys.map((k) => ({ key: k, label: sectionLabel(c, f.kind, k), ok: !!draft.sections[k]?.trim(), optional: true }))}
        preview={sheet(draft.period.trim(), draft.sections)}
      >
        <ComposerStep index={1} title={c.period_label} optional={m.console.compose.optional} done={!!draft.period.trim()}>
          <TextField hideLabel label={c.period_label} value={draft.period} maxLength={ICS_LIMITS.period} placeholder={c.period_ph} onChange={(period) => setDraft({ ...draft, period })} />
        </ComposerStep>
        {keys.map((k, i) => {
          const v = draft.sections[k] ?? "";
          return (
            <ComposerStep key={k} index={i + 2} last={i === keys.length - 1} title={sectionLabel(c, f.kind, k)} done={!!v.trim()}>
              <AreaField
                hideLabel
                label={sectionLabel(c, f.kind, k)}
                rows={rowsOf(v)}
                value={v}
                maxLength={ICS_LIMITS.section}
                onChange={(text) => setDraft({ ...draft, sections: { ...draft.sections, [k]: text } })}
                hint={v.length > ICS_LIMITS.section * 0.8 ? tpl(c.chars, { n: fmt.n(v.length), max: fmt.n(ICS_LIMITS.section) }) : undefined}
              />
            </ComposerStep>
          );
        })}
      </ComposerModal>
    );

  if (mode === "remove")
    return (
      <ComposerModal
        danger
        size="lg"
        title={`${c.remove} — ${f.id}`}
        eyebrow={m.fenetres.eb.ics}
        onClose={annuler}
        onSubmit={() => void retirer()}
        submitLabel={c.remove_yes}
        submitIcon={UI_ICONS.trash}
        cancelLabel={c.cancel}
        busy={busy}
        error={erreur}
        preview={sheet(f.period ?? "", f.sections)}
      >
        <ComposerStep index={1} last title={c.remove} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{tpl(c.remove_confirm, { id: f.id })}</p>
        </ComposerStep>
      </ComposerModal>
    );

  return (
    <RecordModal
      size="2xl"
      title={title}
      eyebrow={m.fenetres.eb.ics}
      onClose={onClose}
      error={erreur}
      summary={sheet(f.period ?? "", f.sections)}
      actions={
        <>
          {board.canEdit &&
            NEXT_STATUSES[f.status].map((to, i) => (
              // Le geste attendu (soumettre, approuver) en premier plan ; les retours en arrière en second.
              <RecordAction key={to} tone={i === 0 && f.status !== "approved" ? "main" : "other"} icon={to === "approved" ? UI_ICONS.check : undefined} label={label(to)} disabled={busy} onClick={() => passer(to)} />
            ))}
          {board.canEdit && editable && <RecordAction icon={UI_ICONS.edit} label={c.edit} disabled={busy} onClick={rediger} />}
          <RecordAction icon={NAV_ICONS.dashboard} label={tpl(c.open_incident, { id: f.incidentId })} href={incidentHref(f.incidentId)} />
          {board.canDelete && (
            <RecordAction
              tone="danger"
              icon={UI_ICONS.trash}
              label={c.remove}
              disabled={busy}
              onClick={() => {
                setErreur(null);
                setMode("remove");
              }}
            />
          )}
        </>
      }
    >
      <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">
        {tpl(c.opened_by, { name: f.byName || f.by, when: fmt.dayTime(f.createdAt) })}
        {f.approved && (
          <>
            <span aria-hidden className="mx-1.5 text-fg-3">·</span>
            <span className="font-medium text-fg">{tpl(c.approved_by, { name: f.approved.byName || f.approved.by, when: fmt.dayTime(f.approved.at) })}</span>
          </>
        )}
      </p>
      {board.canEdit && !editable && <RecordNote>{c.locked_approved}</RecordNote>}
      <Sections form={f} />
      <RecordSection title={c.history}>
        <ol className="flex flex-col">
          {lignes.map((row, i) => (
            <li key={`${row.event.at}-${row.event.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
              <Event row={row} kind={f.kind} />
            </li>
          ))}
        </ol>
      </RecordSection>
    </RecordModal>
  );
}

type IcsDict = ReturnType<typeof useModules>["conduite"]["ics"];

/** Le libellé d'une rubrique, ou son nom technique si la langue ne la connaît pas. */
function sectionLabel(c: IcsDict, kind: IcsForm["kind"], key: string): string {
  return (c.sections[kind] as Record<string, string>)[key] ?? key;
}

/** Les rubriques, dans l'ordre du formulaire papier. */
function Sections({ form }: { form: IcsForm }) {
  const c = useModules().conduite.ics;
  return (
    <dl className="flex flex-col gap-4">
      {ICS_SECTIONS[form.kind].map((k) => {
        const v = form.sections[k] ?? "";
        return (
          <div key={k} className="min-w-0">
            <dt className="surtitre">{sectionLabel(c, form.kind, k)}</dt>
            <dd
              dir="auto"
              className={`mt-1 whitespace-pre-line break-words text-sm leading-relaxed [text-align:match-parent] ${v ? "text-fg" : "italic text-fg-3"}`}
            >
              {v || c.empty_section}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Un geste de l'historique : ce qui s'est passé, qui, quand. */
function Event({ row, kind }: { row: IcsHistoryRow; kind: IcsForm["kind"] }) {
  const c = useModules().conduite.ics;
  const fmt = useFormat();
  const e = row.event;
  const champs = (e.fields ?? []).map((k) => (k === "period" ? c.f_period : sectionLabel(c, kind, k).toLocaleLowerCase())).join(c.list_sep);
  const quoi =
    row.what === "created"
      ? c.ev_created
      : row.what === "edited"
        ? tpl(c.ev_edited, { fields: champs })
        : row.what === "reopened"
          ? c.ev_reopened
          : c.ev_status[row.what];
  return (
    <div className="flex flex-col gap-0.5">
      <p dir="auto" className={`text-sm leading-snug text-fg [text-align:match-parent] ${row.what === "approved" ? "font-semibold" : ""}`}>{quoi}</p>
      <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{tpl(c.by_at, { name: e.byName || e.by, when: fmt.dayTime(e.at) })}</p>
    </div>
  );
}
