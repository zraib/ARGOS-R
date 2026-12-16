"use client";

// ============================================================================
// IRIS — la fiche d'une personne de la liste nominative (ADR 0026, 0032)
//
// Sans personne : l'inscription. Avec : ses champs (catégorie, compétences,
// téléphone compris), sa disponibilité, son entité (une autre entité de même
// nature la mute), le retrait, son engagement en cours et l'historique de ses
// gestes. Une personne engagée garde sa disponibilité, son entité et sa place
// dans la liste jusqu'à la libération. Un compte qui ne peut pas modifier voit
// la fiche en lecture seule. Le serveur vérifie tout de nouveau.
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
  PERSON_CATEGORIES,
  ROSTER_LIMITS,
  memberChangeBody,
  memberDraftOf,
  memberProblem,
  newMemberBody,
  type MemberDraft,
  type MemberView,
  type MembersView,
} from "@/lib/roster";
import { EngagementNote, HistoryList, MemberStatusPill, failureText } from "@/components/roster/RosterParts";
import { SkillsInput } from "@/components/roster/SkillsInput";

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

  const [draft, setDraft] = useState<MemberDraft>(() => memberDraftOf(view.holderKind, view.holderId, member));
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
  const engaged = member?.engagement ?? null;
  const known = [...new Set(view.members.flatMap((m) => m.skills))].sort((a, b) => a.localeCompare(b));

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
      setErreur(failureText(res.reason, r, "members", res.message));
      return;
    }
    const qui = [draft.grade.trim(), draft.nom.trim()].filter(Boolean).join(" ");
    const entite = view.holders.find((h) => h.id === draft.holderId)?.name ?? draft.holderId;
    showToast(nouveau ? tpl(r.added_member, { nom: qui }) : change?.holderId ? tpl(r.moved_member, { nom: qui, unit: entite }) : tpl(r.saved_member, { nom: qui }));
    onClose();
  };

  const retirer = async () => {
    if (!member || busy) return;
    setBusy(true);
    setErreur(null);
    const res = await remove(member.id);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res.reason, r, "members", res.message));
      return;
    }
    showToast(r.removed_member);
    onClose();
  };

  const indice =
    problem === "required" ? r.required_member
    : problem === "duplicate" ? r.duplicate_member
    : problem === "phone" ? r.phone_problem
    : !nouveau && editable && change === null ? r.unchanged
    : null;

  return (
    <Modal open title={nouveau ? r.add_member : nom || member.matricule} onClose={fermer} size="md">
      <div className="flex flex-col gap-5">
        {engaged && <EngagementNote engagement={engaged} locked={editable} />}

        {!editable && member && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Champ label={r.col_matricule} value={member.matricule} mono />
            <div className="min-w-0">
              <dt className="surtitre">{r.col_status}</dt>
              <dd className="mt-1"><MemberStatusPill status={member.status} /></dd>
            </div>
            <Champ label={r.col_category} value={r.category[member.category]} />
            <Champ label={r.f_holder[view.holderKind]} value={view.holders.find((h) => h.id === member.holderId)?.name ?? view.holderName} />
            <Champ label={r.col_fonction} value={member.fonction || "—"} />
            <Champ label={r.col_spec} value={member.spec || "—"} />
            {member.phone && <Champ label={r.col_phone} value={member.phone} mono />}
            {member.skills.length > 0 && <div className="col-span-2"><Champ label={r.col_skills} value={member.skills.join(" · ")} /></div>}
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
                <label htmlFor={`${uid}-category`} className={LABEL}>{r.col_category}</label>
                <select id={`${uid}-category`} className={FIELD} value={draft.category} onChange={(e) => edit({ category: e.target.value as MemberDraft["category"] })}>
                  {PERSON_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{r.category[c]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${uid}-status`} className={LABEL}>{r.col_status}</label>
                <select
                  id={`${uid}-status`}
                  className={FIELD}
                  value={draft.status}
                  disabled={!!engaged}
                  onChange={(e) => edit({ status: e.target.value as MemberDraft["status"] })}
                >
                  {MEMBER_STATUSES.map((s) => (
                    <option key={s} value={s}>{r.member_status[s]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${uid}-phone`} className={LABEL}>{r.col_phone}</label>
                <input
                  id={`${uid}-phone`}
                  dir="ltr"
                  type="tel"
                  inputMode="tel"
                  className={`${FIELD} font-mono tabular-nums placeholder:font-sans`}
                  value={draft.phone}
                  maxLength={ROSTER_LIMITS.phone}
                  autoComplete="off"
                  aria-invalid={problem === "phone"}
                  onChange={(e) => edit({ phone: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <SkillsInput label={r.col_skills} value={draft.skills} known={known} onChange={(skills) => edit({ skills })} />
              </div>
              {!nouveau && (
                <div className="sm:col-span-2">
                  <label htmlFor={`${uid}-holder`} className={LABEL}>{r.f_holder[view.holderKind]}</label>
                  <select id={`${uid}-holder`} className={FIELD} value={draft.holderId} disabled={!!engaged} onChange={(e) => edit({ holderId: e.target.value })}>
                    {view.holders.map((h) => (
                      <option key={h.id} value={h.id}>{h.city ? `${h.name} — ${h.city}` : h.name}</option>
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
              {!nouveau && view.canRemove && !retrait && !engaged && (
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
