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

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import {
  MEMBER_STATUSES,
  PERSON_CATEGORIES,
  ROSTER_LIMITS,
  memberChangeBody,
  memberDraftOf,
  memberProblem,
  newMemberBody,
  type MemberDraft,
  type MemberStatus,
  type MemberView,
  type MembersView,
} from "@/lib/roster";
import { EngagementNote, HistoryList, MemberStatusPill, failureText } from "@/components/roster/RosterParts";
import { SkillsInput } from "@/components/roster/SkillsInput";
import { AreaField, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, FactList, SelectField, TextField, type Signal } from "@/components/console";

const STATUS_SIGNAL: Record<MemberStatus, Signal> = { available: "ok", deployed: "info", rest: "warn", unavailable: "idle" };

export function MemberModal({ view, member, onClose }: { view: MembersView; member: MemberView | null; onClose: () => void }) {
  const m = useModules();
  const r = m.capacite.roster;
  const k = m.console.compose;
  const f = m.fenetres;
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
  const autres = view.members.filter((x) => x.id !== member?.id).map((x) => x.matricule);
  const problem = memberProblem(draft, autres);
  const change = member ? memberChangeBody(member, draft) : null;
  const nom = member ? [member.grade, member.nom].filter(Boolean).join(" ") : "";
  const engaged = member?.engagement ?? null;
  const known = [...new Set(view.members.flatMap((x) => x.skills))].sort((a, b) => a.localeCompare(b));
  const holderName = (id: string) => view.holders.find((h) => h.id === id)?.name ?? view.holderName;

  const edit = (patch: Partial<MemberDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErreur(null);
  };
  const enregistrer = async () => {
    if (problem !== null || busy || (!nouveau && !change)) return;
    setBusy(true);
    setErreur(null);
    const res = nouveau ? await add(newMemberBody(draft)) : await update(member.id, change!);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res.reason, r, "members", res.message));
      return;
    }
    const qui = [draft.grade.trim(), draft.nom.trim()].filter(Boolean).join(" ");
    showToast(nouveau ? tpl(r.added_member, { nom: qui }) : change?.holderId ? tpl(r.moved_member, { nom: qui, unit: holderName(draft.holderId) }) : tpl(r.saved_member, { nom: qui }));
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

  const eyebrow = tpl(f.eb.people, { name: view.holderName });
  const history = member && <HistoryList card={member} register="members" headingId={`histoire-${member.id}`} />;

  if (retrait && member) {
    return (
      <ComposerModal
        danger
        size="lg"
        title={r.remove_member}
        eyebrow={eyebrow}
        onClose={() => { setErreur(null); setRetrait(false); }}
        onSubmit={() => void retirer()}
        submitLabel={r.remove_yes}
        submitIcon={UI_ICONS.trash}
        busy={busy}
        error={erreur}
        preview={<ComposerSummary code={member.matricule} title={nom || member.matricule} facts={[{ label: r.col_fonction, value: member.fonction || "—" }]} />}
      >
        <ComposerStep index={1} last title={nom || member.matricule} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{tpl(r.remove_member_confirm, { nom: nom || member.matricule })}</p>
        </ComposerStep>
      </ComposerModal>
    );
  }

  // Sans le droit de modifier, la même fenêtre se lit.
  if (!editable && member) {
    return (
      <ComposerModal
        size="lg"
        title={nom || member.matricule}
        eyebrow={eyebrow}
        onClose={onClose}
        preview={<ComposerSummary code={member.matricule} title={nom || member.matricule} marks={<MemberStatusPill status={member.status} />} />}
        footer={history}
      >
        <ComposerStep index={1} last title={k.s_identity} done>
          {engaged && <EngagementNote engagement={engaged} />}
          <FactList
            facts={[
              { label: r.f_holder[view.holderKind], value: holderName(member.holderId) },
              { label: r.col_category, value: r.category[member.category] },
              { label: r.col_fonction, value: member.fonction || "—" },
              { label: r.col_spec, value: member.spec || "—" },
              ...(member.phone ? [{ label: r.col_phone, value: <span dir="ltr">{member.phone}</span> }] : []),
              ...(member.skills.length > 0 ? [{ label: r.col_skills, value: member.skills.join(" · ") }] : []),
              ...(member.note ? [{ label: r.col_note, value: <span dir="auto">{member.note}</span> }] : []),
            ]}
          />
        </ComposerStep>
      </ComposerModal>
    );
  }

  const last = nouveau ? 4 : 5;
  return (
    <ComposerModal
      size="2xl"
      title={nouveau ? r.add_member : nom || member!.matricule}
      eyebrow={eyebrow}
      onClose={onClose}
      onSubmit={() => void enregistrer()}
      submitLabel={nouveau ? r.add : r.save}
      submitIcon={nouveau ? UI_ICONS.plus : UI_ICONS.check}
      busy={busy}
      error={erreur}
      checks={[
        { key: "required", label: f.ck.person, ok: problem !== "required" },
        { key: "unique", label: f.ck.matricule_free, ok: problem !== "duplicate" },
        { key: "phone", label: f.ck.phone, ok: problem !== "phone", optional: draft.phone.trim() === "" },
        ...(nouveau ? [] : [{ key: "change", label: k.check_change, ok: change !== null }]),
      ]}
      preview={
        <ComposerSummary
          code={draft.matricule.trim().toUpperCase() || k.new_id}
          title={[draft.grade.trim(), draft.nom.trim()].filter(Boolean).join(" ") || f.unnamed_person}
          marks={<MemberStatusPill status={draft.status} />}
          facts={[
            { label: r.col_category, value: r.category[draft.category] },
            { label: r.col_fonction, value: <span dir="auto">{draft.fonction.trim() || "—"}</span> },
            { label: r.f_holder[view.holderKind], value: holderName(draft.holderId), signal: member && draft.holderId !== member.holderId ? "warn" : undefined },
          ]}
        />
      }
      extra={
        !nouveau && view.canRemove && !engaged ? (
          <button type="button" className="btn-discret cible-tactile w-full justify-center text-sm text-red-700 dark:text-danger-400" onClick={() => { setErreur(null); setRetrait(true); }} disabled={busy}>
            <Icon path={UI_ICONS.trash} size={14} />
            {r.remove_member}
          </button>
        ) : undefined
      }
      footer={history}
    >
      <ComposerStep index={1} title={k.s_identity} hint={f.hint.person_identity} done={problem !== "required" && problem !== "duplicate"}>
        {engaged && <EngagementNote engagement={engaged} locked />}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField code required label={r.col_matricule} value={draft.matricule} maxLength={ROSTER_LIMITS.id} hint={r.hint_unique} error={problem === "duplicate" ? r.duplicate_member : null} onChange={(matricule) => edit({ matricule: matricule.toUpperCase() })} />
          <TextField required label={r.col_nom} value={draft.nom} maxLength={ROSTER_LIMITS.text} onChange={(v) => edit({ nom: v })} />
          <TextField label={r.col_grade} value={draft.grade} maxLength={ROSTER_LIMITS.grade} onChange={(grade) => edit({ grade })} />
          <SelectField label={r.col_category} value={draft.category} onChange={(v) => edit({ category: v as MemberDraft["category"] })} options={PERSON_CATEGORIES.map((c) => ({ value: c, label: r.category[c] }))} />
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={f.step.job} hint={f.hint.job} optional={k.optional} done={!!draft.fonction.trim() || draft.skills.length > 0}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label={r.col_fonction} value={draft.fonction} maxLength={ROSTER_LIMITS.text} onChange={(fonction) => edit({ fonction })} />
          <TextField label={r.col_spec} value={draft.spec} maxLength={ROSTER_LIMITS.text} onChange={(spec) => edit({ spec })} />
        </div>
        <SkillsInput label={r.col_skills} value={draft.skills} known={known} onChange={(skills) => edit({ skills })} />
      </ComposerStep>
      <ComposerStep index={3} title={r.col_status} hint={engaged ? r.engaged_lock : undefined} done>
        {engaged ? (
          <MemberStatusPill status={draft.status} />
        ) : (
          <ChoiceTiles
            label={r.col_status}
            hideLabel
            compact
            columns="grid-cols-1 min-[420px]:grid-cols-2"
            tiles={MEMBER_STATUSES.map((v) => ({ value: v, title: r.member_status[v], signal: STATUS_SIGNAL[v] }))}
            value={draft.status}
            onChange={(status) => edit({ status })}
          />
        )}
      </ComposerStep>
      {!nouveau && (
        <ComposerStep index={4} title={r.f_holder[view.holderKind]} hint={r.hint_transfer_member} done>
          <SelectField hideLabel label={r.f_holder[view.holderKind]} value={draft.holderId} disabled={!!engaged} onChange={(holderId) => edit({ holderId })} options={view.holders.map((h) => ({ value: h.id, label: h.city ? `${h.name} — ${h.city}` : h.name }))} />
        </ComposerStep>
      )}
      <ComposerStep index={last} last title={f.step.contact} optional={k.optional} done={!!draft.phone.trim() || !!draft.note.trim()}>
        <TextField code type="tel" inputMode="tel" label={r.col_phone} value={draft.phone} maxLength={ROSTER_LIMITS.phone} error={problem === "phone" ? r.phone_problem : null} onChange={(phone) => edit({ phone })} />
        <AreaField label={r.col_note} value={draft.note} rows={2} maxLength={ROSTER_LIMITS.note} onChange={(note) => edit({ note })} />
      </ComposerStep>
    </ComposerModal>
  );
}
