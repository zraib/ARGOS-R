"use client";

// ============================================================================
// IRIS — la fiche d'une personne de la liste nominative (ADR 0026)
//
// Sans personne : l'inscription. Avec : ses champs, sa disponibilité, son
// unité (une autre unité la mute), le retrait, et l'historique de ses gestes.
// Un compte qui ne peut pas modifier voit la fiche en lecture seule. Le
// serveur vérifie tout de nouveau ; l'auteur et l'heure sont les siens.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import {
  MEMBER_STATUSES,
  ROSTER_LIMITS,
  memberChangeBody,
  memberDraftOf,
  memberProblem,
  newMemberBody,
  type MemberDraft,
  type MemberView,
  type MembersView,
} from "@/lib/roster";
import { HistoryList, MemberStatusPill, failureText } from "@/components/roster/RosterParts";

const TEXTS = [
  ["grade", ROSTER_LIMITS.grade],
  ["fonction", ROSTER_LIMITS.text],
  ["spec", ROSTER_LIMITS.text],
] as const;

export function MemberModal({ view, member, onClose }: { view: MembersView; member: MemberView | null; onClose: () => void }) {
  const r = useModules().capacite.roster;
  const t = useDict();
  const uid = useId();
  const add = useArgos((s) => s.addMember);
  const update = useArgos((s) => s.updateMember);
  const remove = useArgos((s) => s.removeMember);
  const showToast = useArgos((s) => s.showToast);

  const [draft, setDraft] = useState<MemberDraft>(() => memberDraftOf(view.unitId, member ?? undefined));
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [retrait, setRetrait] = useState(false);

  const nouveau = member === null;
  const editable = nouveau ? view.canAdd : view.canEdit;
  const autres = view.members.filter((m) => m.id !== member?.id).map((m) => m.matricule);
  const problem = memberProblem(draft, autres);
  const change = member ? memberChangeBody(member, draft) : null;
  const pret = problem === null && (nouveau || change !== null);
  const nom = member ? [member.grade, member.nom].filter(Boolean).join(" ") : "";

  const edit = (patch: Partial<MemberDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErreur(null);
  };
  const fermer = () => {
    if (!busy) onClose();
  };

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!pret || busy) return;
    setBusy(true);
    setErreur(null);
    const res = nouveau ? await add(newMemberBody(draft)) : await update(member.id, change!);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res.reason, r, "members"));
      return;
    }
    const qui = [draft.grade.trim(), draft.nom.trim()].filter(Boolean).join(" ");
    const unite = view.units.find((u) => u.unitId === draft.unitId)?.name ?? draft.unitId;
    showToast(nouveau ? tpl(r.added_member, { nom: qui }) : change?.unitId ? tpl(r.moved_member, { nom: qui, unit: unite }) : tpl(r.saved_member, { nom: qui }));
    onClose();
  };

  const retirer = async () => {
    if (!member || busy) return;
    setBusy(true);
    setErreur(null);
    const res = await remove(member.id);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res.reason, r, "members"));
      return;
    }
    showToast(r.removed_member);
    onClose();
  };

  const indice = problem === "required" ? r.required_member : problem === "duplicate" ? r.duplicate_member : !nouveau && editable && change === null ? r.unchanged : null;

  return (
    <Modal open title={nouveau ? r.add_member : nom || member.matricule} onClose={fermer} size="md">
      <div className="flex flex-col gap-5">
        {!editable && member && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Champ label={r.col_matricule} value={member.matricule} mono />
            <div className="min-w-0">
              <dt className="surtitre">{r.col_status}</dt>
              <dd className="mt-1"><MemberStatusPill status={member.status} /></dd>
            </div>
            <Champ label={r.col_fonction} value={member.fonction || "—"} />
            <Champ label={r.col_spec} value={member.spec || "—"} />
            {member.note && <div className="col-span-2"><Champ label={r.col_note} value={member.note} /></div>}
          </dl>
        )}

        {editable && (
          <form className="flex flex-col gap-4" onSubmit={(e) => void enregistrer(e)} noValidate>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`${uid}-matricule`} className={LABEL}>{r.col_matricule}</label>
                <input
                  id={`${uid}-matricule`}
                  dir="ltr"
                  className={`${FIELD} font-mono uppercase placeholder:font-sans`}
                  value={draft.matricule}
                  maxLength={ROSTER_LIMITS.id}
                  autoComplete="off"
                  required
                  onChange={(e) => edit({ matricule: e.target.value })}
                />
                <p className={HINT}>{r.hint_unique}</p>
              </div>
              <div>
                <label htmlFor={`${uid}-nom`} className={LABEL}>{r.col_nom}</label>
                <input id={`${uid}-nom`} dir="auto" className={FIELD} value={draft.nom} maxLength={ROSTER_LIMITS.text} autoComplete="off" required onChange={(e) => edit({ nom: e.target.value })} />
              </div>
              {TEXTS.map(([k, max]) => (
                <div key={k}>
                  <label htmlFor={`${uid}-${k}`} className={LABEL}>{k === "grade" ? r.col_grade : k === "fonction" ? r.col_fonction : r.col_spec}</label>
                  <input id={`${uid}-${k}`} dir="auto" className={FIELD} value={draft[k]} maxLength={max} autoComplete="off" onChange={(e) => edit({ [k]: e.target.value })} />
                </div>
              ))}
              <div>
                <label htmlFor={`${uid}-status`} className={LABEL}>{r.col_status}</label>
                <select id={`${uid}-status`} className={FIELD} value={draft.status} onChange={(e) => edit({ status: e.target.value as MemberDraft["status"] })}>
                  {MEMBER_STATUSES.map((s) => (
                    <option key={s} value={s}>{r.member_status[s]}</option>
                  ))}
                </select>
              </div>
              {!nouveau && (
                <div className="sm:col-span-2">
                  <label htmlFor={`${uid}-unit`} className={LABEL}>{r.f_unit_member}</label>
                  <select id={`${uid}-unit`} className={FIELD} value={draft.unitId} onChange={(e) => edit({ unitId: e.target.value })}>
                    {view.units.map((u) => (
                      <option key={u.unitId} value={u.unitId}>{u.name}</option>
                    ))}
                  </select>
                  <p className={HINT}>{r.hint_transfer_member}</p>
                </div>
              )}
              <div className="sm:col-span-2">
                <label htmlFor={`${uid}-note`} className={LABEL}>{r.col_note}</label>
                <textarea id={`${uid}-note`} dir="auto" rows={2} className={`${FIELD} resize-y`} value={draft.note} maxLength={ROSTER_LIMITS.note} onChange={(e) => edit({ note: e.target.value })} />
              </div>
            </div>

            {indice && <p className={`${HINT} mt-0`}>{indice}</p>}
            {erreur && !retrait && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {!nouveau && view.canRemove && !retrait && (
                <button
                  type="button"
                  className="btn-discret me-auto text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px]"
                  onClick={() => { setErreur(null); setRetrait(true); }}
                  disabled={busy}
                >
                  <Icon path={UI_ICONS.trash} size={14} />
                  {r.remove_member}
                </button>
              )}
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
                {t.cancel}
              </button>
              <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!pret || busy} aria-busy={busy}>
                <Icon path={nouveau ? UI_ICONS.plus : UI_ICONS.check} size={14} />
                {nouveau ? r.add : r.save}
              </button>
            </div>
          </form>
        )}

        {retrait && member && (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-danger-500/40 p-3">
            <p className="text-sm leading-relaxed text-fg">{tpl(r.remove_member_confirm, { nom: nom || member.matricule })}</p>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => { setErreur(null); setRetrait(false); }} disabled={busy}>
                {t.cancel}
              </button>
              <button type="button" className="btn-danger text-sm max-lg:min-h-[44px]" onClick={() => void retirer()} disabled={busy} aria-busy={busy}>
                <Icon path={UI_ICONS.trash} size={14} />
                {r.remove_yes}
              </button>
            </div>
          </div>
        )}

        {member && <HistoryList card={member} register="members" headingId={`${uid}-history`} />}
      </div>
    </Modal>
  );
}

export function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="surtitre">{label}</dt>
      <dd dir="auto" className={`mt-0.5 break-words text-sm text-fg [text-align:match-parent] ${mono ? "font-mono tabular-nums" : ""}`}>
        <bdi>{value}</bdi>
      </dd>
    </div>
  );
}
