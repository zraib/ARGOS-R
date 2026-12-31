"use client";

import { useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT } from "@/components/console";
import { CHANNEL_NAME_MAX } from "@/components/comms/NewChannelModal";
import { PeoplePicker } from "@/components/comms/PeoplePicker";
import { useIsMe, useLastLine } from "@/components/comms/useComms";
import { nomAvecGrade } from "@/lib/data/users";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import type { CommsOutcome } from "@/lib/store/slices/comms";
import type { Channel, ChannelMember } from "@/lib/types";

interface Props {
  channel: Channel;
  members: readonly ChannelMember[];
  onClose: () => void;
}

/** Un geste sur le canal : en cours, refusé, ou fait. */
function useGesture(onDone: () => void) {
  const failed = useModules().comms.manage.failed;
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (act: Promise<CommsOutcome>, said: string) => {
    setBusy(true);
    setError(null);
    const res = await act;
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? failed);
      return;
    }
    showToast(said);
    onDone();
  };
  return { busy, error, run };
}

export function InviteModal({ channel: c, members, onClose }: Props) {
  const m = useModules().comms;
  const contacts = useArgos((s) => s.comContacts);
  const inviteTo = useArgos((s) => s.inviteTo);
  const [picked, setPicked] = useState<string[]>([]);
  const g = useGesture(onClose);
  const names = picked.flatMap((x) => contacts.find((p) => p.matricule === x) ?? []).map(nomAvecGrade);
  return (
    <ComposerModal
      title={tpl(m.manage.invite_title, { name: c.name ?? "" })}
      eyebrow={m.manage.invite_eyebrow}
      onClose={onClose}
      onSubmit={() => void g.run(inviteTo(c.id, picked), m.manage.invited)}
      submitLabel={m.manage.invite_submit}
      submitIcon={UI_ICONS.send}
      busy={g.busy}
      error={g.error}
      checks={[{ key: "invitees", label: m.create.check_invitees, ok: picked.length > 0 }]}
      preview={<ComposerSummary title={c.name} facts={[{ label: m.create.f_audience, value: m.audience[c.audience] }, { label: m.create.f_invited, value: names.join(", ") || "—" }]} />}
    >
      <ComposerStep index={1} title={m.create.invitees} hint={m.create.invitees_hint} done={picked.length > 0} last>
        <PeoplePicker label={m.create.invitees} value={picked} onChange={setPicked} multiple audience={c.audience} exclude={members.map((p) => p.matricule)} />
      </ComposerStep>
    </ComposerModal>
  );
}

export function RenameModal({ channel: c, onClose }: Omit<Props, "members">) {
  const m = useModules().comms;
  const rename = useArgos((s) => s.renameChannel);
  const [name, setName] = useState(c.name ?? "");
  const g = useGesture(onClose);
  const next = name.trim();
  return (
    <ComposerModal
      size="lg"
      title={tpl(m.manage.rename_title, { name: c.name ?? "" })}
      eyebrow={m.manage.invite_eyebrow}
      onClose={onClose}
      onSubmit={() => void g.run(rename(c.id, next), m.manage.renamed)}
      submitLabel={m.manage.rename_submit}
      busy={g.busy}
      error={g.error}
      checks={[
        { key: "name", label: m.create.check_name, ok: next.length > 0 },
        { key: "changed", label: m.manage.check_changed, ok: next !== c.name },
      ]}
      preview={<ComposerSummary title={next || "—"} facts={[{ label: m.manage.f_before, value: c.name }]} />}
    >
      <ComposerStep index={1} title={m.create.name} hint={m.create.name_hint} done={next.length > 0 && next !== c.name} last>
        <input autoFocus dir="auto" className={COMPOSE_INPUT} aria-label={m.manage.f_after} maxLength={CHANNEL_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} />
      </ComposerStep>
    </ComposerModal>
  );
}

/** Quitter un canal, ou le fermer pour tous : la fenêtre dit d'abord ce qui se passe. */
export function EndModal({ channel: c, members, act, onClose, onDone }: Props & { act: "leave" | "close"; onDone: () => void }) {
  const m = useModules().comms;
  const { n } = useFormat();
  const isMe = useIsMe();
  const lastLine = useLastLine();
  const leave = useArgos((s) => s.leaveChannel);
  const close = useArgos((s) => s.closeChannel);
  const g = useGesture(onDone);
  const inside = members.filter((p) => p.basis === "member");
  const name = c.name ?? "";
  const leaving = act === "leave";
  const what = !leaving ? m.manage.close_txt : inside.length <= 1 ? m.manage.leave_last : isMe(c.owner) ? m.manage.leave_owner : m.manage.leave_member;
  return (
    <ComposerModal
      size="lg"
      danger
      title={tpl(leaving ? m.manage.leave_title : m.manage.close_title, { name })}
      eyebrow={m.manage.invite_eyebrow}
      onClose={onClose}
      onSubmit={() => void g.run(leaving ? leave(c.id) : close(c.id), leaving ? tpl(m.manage.left, { name }) : m.manage.closed)}
      submitLabel={leaving ? m.manage.leave_submit : m.manage.close_submit}
      submitIcon={leaving ? UI_ICONS.logout : UI_ICONS.archive}
      busy={g.busy}
      error={g.error}
      previewHint={m.dossier.title}
      preview={
        <ComposerSummary
          title={name}
          facts={[
            { label: m.manage.f_members, value: n(inside.length) },
            { label: m.manage.f_messages, value: lastLine(c) },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={m.manage.leave_step} done last>
        <p className="text-[13px] leading-relaxed text-fg">{what}</p>
      </ComposerStep>
    </ComposerModal>
  );
}
