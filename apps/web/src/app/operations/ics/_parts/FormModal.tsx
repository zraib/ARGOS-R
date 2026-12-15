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

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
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
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { failureText } from "./failure";
import { STATUS } from "./tones";

type Mode = "view" | "edit" | "remove";

/** Lignes d'une zone de texte : de quoi voir le texte, sans envahir la fiche. */
const rowsOf = (v: string) => Math.min(12, Math.max(3, v.split("\n").length + 1));

export function FormModal({ id, onClose, startEditing = false }: { id: string; onClose: () => void; startEditing?: boolean }) {
  const m = useModules();
  const c = m.conduite.ics;
  const fmt = useFormat();
  const uid = useId();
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

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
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

  return (
    <Modal open title={`${f.id} · ${tpl(c.code, { kind: f.kind })} ${m.ics[`f${f.kind}`]}`} onClose={busy ? () => {} : onClose} size="lg">
      <div className="flex flex-col gap-5">
        {/* En-tête : l'état, l'opération documentée, la période, qui a ouvert et approuvé. */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={st.tone} label={m.ics[st.key]} />
            <Link
              href={incidentHref(f.incidentId)}
              aria-label={tpl(c.open_incident, { id: f.incidentId })}
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-fg-2 transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg max-lg:min-h-11"
            >
              <span className="shrink-0 font-mono font-semibold text-accent">{f.incidentId}</span>
              {incident && <span dir="auto" className="min-w-0 truncate">{incident.titre}</span>}
            </Link>
          </div>
          <p dir="auto" className={`text-sm [text-align:match-parent] ${f.period ? "text-fg" : "text-fg-3"}`}>
            <span className="surtitre me-2">{c.period_label}</span>
            <bdi>{f.period || c.no_period}</bdi>
          </p>
          <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">
            {tpl(c.opened_by, { name: f.byName || f.by, when: fmt.dayTime(f.createdAt) })}
            {f.approved && (
              <>
                <span aria-hidden className="mx-1.5 text-fg-3">·</span>
                <span className="font-medium text-fg">{tpl(c.approved_by, { name: f.approved.byName || f.approved.by, when: fmt.dayTime(f.approved.at) })}</span>
              </>
            )}
          </p>
        </div>

        {mode === "edit" && draft ? (
          <form className="flex flex-col gap-4" onSubmit={(e) => void enregistrer(e)} noValidate>
            <div>
              <label htmlFor={`${uid}-period`} className={LABEL}>{c.period_label}</label>
              <input
                id={`${uid}-period`}
                className={FIELD}
                value={draft.period}
                maxLength={ICS_LIMITS.period}
                placeholder={c.period_ph}
                onChange={(e) => setDraft({ ...draft, period: e.target.value })}
              />
            </div>
            {ICS_SECTIONS[f.kind].map((k, i) => {
              const v = draft.sections[k] ?? "";
              const proche = v.length > ICS_LIMITS.section * 0.8;
              return (
                <div key={k}>
                  <label htmlFor={`${uid}-${k}`} className={LABEL}>{sectionLabel(c, f.kind, k)}</label>
                  <textarea
                    id={`${uid}-${k}`}
                    dir="auto"
                    className={`${FIELD} resize-y leading-relaxed`}
                    rows={rowsOf(v)}
                    value={v}
                    maxLength={ICS_LIMITS.section}
                    autoFocus={i === 0 && startEditing}
                    onChange={(e) => setDraft({ ...draft, sections: { ...draft.sections, [k]: e.target.value } })}
                    aria-describedby={proche ? `${uid}-${k}-n` : undefined}
                  />
                  {proche && <p id={`${uid}-${k}-n`} className={HINT}>{tpl(c.chars, { n: fmt.n(v.length), max: fmt.n(ICS_LIMITS.section) })}</p>}
                </div>
              );
            })}
            {erreur && <FieldError>{erreur}</FieldError>}
            {/* Les boutons restent sous la main pendant la rédaction : collés au bas de
                la fenêtre (marge du corps comprise) tant que le formulaire défile. */}
            <div className="sticky -bottom-4 z-10 -mx-1 flex flex-wrap justify-end gap-2 border-t border-line bg-surface px-1 pb-4 pt-3 sm:-bottom-6 sm:pb-6">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={annuler} disabled={busy}>
                {c.cancel}
              </button>
              <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={busy || !draftReady(draft)} aria-busy={busy}>
                <Icon path={UI_ICONS.check} size={14} />
                {c.save}
              </button>
            </div>
          </form>
        ) : (
          <Sections form={f} />
        )}

        {mode === "remove" && (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-danger-500/40 p-3">
            <p className="text-sm leading-relaxed text-fg">{tpl(c.remove_confirm, { id: f.id })}</p>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={annuler} disabled={busy}>
                {c.cancel}
              </button>
              <button type="button" className="btn-danger text-sm max-lg:min-h-[44px]" onClick={() => void retirer()} disabled={busy} aria-busy={busy}>
                <Icon path={UI_ICONS.trash} size={14} />
                {c.remove_yes}
              </button>
            </div>
          </div>
        )}

        {mode === "view" && (board.canEdit || board.canDelete) && (
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            {board.canEdit && (
              <>
                {!editable && <p className={`${HINT} mt-0`}>{c.locked_approved}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  {editable && (
                    <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={rediger} disabled={busy}>
                      <Icon path={UI_ICONS.edit} size={14} />
                      {c.edit}
                    </button>
                  )}
                  {NEXT_STATUSES[f.status].map((to, i) => (
                    <button
                      key={to}
                      type="button"
                      // Le geste attendu (soumettre, approuver) en premier plan ; les retours en arrière en second.
                      className={`${i === 0 && f.status !== "approved" ? "btn-primaire ms-auto" : "btn-secondaire"} text-sm max-lg:min-h-[44px]`}
                      onClick={() => passer(to)}
                      disabled={busy}
                    >
                      {to === "approved" && <Icon path={UI_ICONS.check} size={14} />}
                      {label(to)}
                    </button>
                  ))}
                </div>
              </>
            )}
            {erreur && <FieldError>{erreur}</FieldError>}
            {board.canDelete && (
              <div>
                <button type="button" className="btn-discret text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px]" onClick={() => { setErreur(null); setMode("remove"); }} disabled={busy}>
                  <Icon path={UI_ICONS.trash} size={14} />
                  {c.remove}
                </button>
              </div>
            )}
          </div>
        )}

        <section aria-labelledby={`${uid}-history`} className="flex flex-col gap-2">
          <h3 id={`${uid}-history`} className="surtitre">{c.history}</h3>
          <ol className="flex flex-col">
            {lignes.map((row, i) => (
              <li key={`${row.event.at}-${row.event.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
                <Event row={row} kind={f.kind} />
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Modal>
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
