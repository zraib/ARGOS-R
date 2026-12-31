"use client";

import { useEffect, useMemo, useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, SideMark } from "@/components/console";
import { useOnline } from "@/components/comms/useComms";
import { channelFullName, channelName, groupChannels } from "@/lib/comms/channels";
import { FLASH_MAX, flashRecipients } from "@/lib/comms/flash";
import { nomAvecGrade } from "@/lib/data/users";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import type { Channel } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";

/** Au-delà, la liste se compte : on n'y lirait plus personne. */
const NAMES_MAX = 12;

/** Envoyer un message que chacun, dans le canal, doit accuser. */
export function FlashModal({ channel, draft = "", onClose, onSent }: {
  /** Depuis un canal ouvert ; sinon, on le choisit. */
  channel?: Channel;
  draft?: string;
  onClose: () => void;
  onSent: (channelId: string) => void;
}) {
  const m = useModules();
  const f = m.comms.flash;
  const { n } = useFormat();
  const side = useAccountSide();
  const online = useOnline();
  const channels = useArgos((s) => s.comChannels);
  const me = useArgos((s) => s.sessionUser?.matricule);
  const openThread = useArgos((s) => s.openThread);
  const sendFlash = useArgos((s) => s.sendFlash);
  const showToast = useArgos((s) => s.showToast);
  const [id, setId] = useState(channel?.id ?? "");
  const [txt, setTxt] = useState(draft.slice(0, FLASH_MAX));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const members = useArgos((s) => (id ? s.comThreads[id]?.members : undefined));
  const chosen = channel ?? channels.find((c) => c.id === id);

  useEffect(() => {
    if (id) void openThread(id);
  }, [id, openThread]);

  const recipients = useMemo(() => (chosen && members ? flashRecipients(chosen, members, me) : []), [chosen, members, me]);
  const connected = recipients.filter((p) => online(p.matricule)).length;
  // Un moyen militaire dans un canal commun : un civil lui parle sans savoir qui le tient.
  const unseen = side === "civil" && chosen?.audience === "joint" && chosen.kind !== "private" && chosen.kind !== "direct";
  const text = txt.trim();

  const submit = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    const res = await sendFlash(chosen.id, text);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? f.failed);
      return;
    }
    showToast(f.sent);
    onSent(chosen.id);
  };

  return (
    <ComposerModal
      title={f.send}
      eyebrow={f.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={f.submit}
      submitIcon={UI_ICONS.flash}
      busy={busy}
      error={error}
      checks={[
        { key: "channel", label: f.check_channel, ok: !!chosen },
        { key: "text", label: f.check_text, ok: text.length > 0 },
        { key: "who", label: f.check_who, ok: recipients.length > 0 || unseen },
      ]}
      preview={
        <ComposerSummary
          title={text || f.title}
          marks={chosen && chosen.audience !== "joint" && <SideMark side={chosen.audience} />}
          facts={[
            { label: f.where, value: chosen ? channelFullName(chosen, m) : "—" },
            { label: f.who, value: members ? tpl(f.count, { n: n(recipients.length), online: n(connected) }) : "—" },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={f.where} hint={f.where_hint} done={!!chosen}>
        {channel ? <p className="text-sm font-medium text-fg">{channelFullName(channel, m)}</p> : <ChannelSelect value={id} onChange={setId} />}
      </ComposerStep>
      <ComposerStep index={2} title={f.text} hint={f.text_hint} done={text.length > 0}>
        <textarea dir="auto" rows={3} className={`${COMPOSE_INPUT} resize-y`} aria-label={f.text} placeholder={f.text_ph} maxLength={FLASH_MAX} value={txt} onChange={(e) => setTxt(e.target.value)} />
        <p className="mt-1 text-[11px] tabular-nums text-fg-3">{tpl(f.left, { n: n(FLASH_MAX - txt.length) })}</p>
      </ComposerStep>
      <ComposerStep index={3} title={f.who} hint={f.who_hint} done={recipients.length > 0} last>
        {members && recipients.length === 0 && !unseen && <p className="text-[13px] text-fg-2">{f.who_none}</p>}
        {recipients.length > 0 && (
          <p className="text-[13px] leading-relaxed text-fg">
            {recipients.slice(0, NAMES_MAX).map(nomAvecGrade).join(", ")}
            {recipients.length > NAMES_MAX && ` +${n(recipients.length - NAMES_MAX)}`}
          </p>
        )}
        {unseen && <p className="mt-1.5 text-xs text-fg-3">{f.who_civil}</p>}
      </ComposerStep>
    </ComposerModal>
  );
}

/** Les canaux où ce compte écrit, rangés comme dans la liste. */
function ChannelSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const m = useModules();
  const l = m.comms.list;
  const channels = useArgos((s) => s.comChannels);
  const groups = useMemo(() => {
    const g = groupChannels(channels.filter((c) => c.canWrite));
    return [
      ...g.operations.map((o) => ({ key: o.incidentId, label: o.title ? `${o.incidentId} · ${o.title}` : o.incidentId, channels: o.channels })),
      { key: "networks", label: l.networks, channels: g.networks },
      { key: "private", label: l.private, channels: g.privates },
      { key: "direct", label: l.direct, channels: g.directs },
    ].filter((x) => x.channels.length > 0);
  }, [channels, l]);
  return (
    <select aria-label={m.comms.flash.where} className={COMPOSE_INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{m.comms.flash.where_none}</option>
      {groups.map((g) => (
        <optgroup key={g.key} label={g.label}>
          {g.channels.map((c) => (
            <option key={c.id} value={c.id}>{c.region ? `${channelName(c, m)} · ${c.region}` : channelName(c, m)}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
