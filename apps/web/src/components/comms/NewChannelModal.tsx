"use client";

import { useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, SIDE_ICONS, SideMark } from "@/components/console";
import { PeoplePicker } from "@/components/comms/PeoplePicker";
import { useRoleLabel } from "@/components/comms/useComms";
import { nomAvecGrade } from "@/lib/data/users";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { useAccountSide } from "@/lib/useAccountSide";

/** Longueur admise par le serveur. */
export const CHANNEL_NAME_MAX = 60;

/** Écrire à une personne, ou réunir plusieurs personnes dans un canal privé. */
export function NewChannelModal({ onClose, onOpened }: { onClose: () => void; onOpened: (channelId: string) => void }) {
  const m = useModules();
  const c = m.comms.create;
  const { n } = useFormat();
  const side = useAccountSide();
  const roleLabel = useRoleLabel();
  const contacts = useArgos((s) => s.comContacts);
  const me = useArgos((s) => s.sessionUser?.nom);
  const openDirect = useArgos((s) => s.openDirect);
  const createPrivate = useArgos((s) => s.createPrivate);
  const showToast = useArgos((s) => s.showToast);
  const [kind, setKind] = useState<"direct" | "private">("direct");
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [joint, setJoint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const people = picked.flatMap((x) => contacts.find((p) => p.matricule === x) ?? []);
  const title = name.trim();
  const direct = kind === "direct";
  const audience = joint ? "joint" : side;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = direct ? await openDirect(picked[0]) : await createPrivate({ name: title, joint, invite: picked });
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? c.failed);
      return;
    }
    if (!direct) showToast(tpl(c.created, { name: title }));
    onOpened(res.data);
  };

  return (
    <ComposerModal
      title={c.title}
      eyebrow={c.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={direct ? c.submit_direct : c.submit_private}
      submitIcon={direct ? NAV_ICONS.comms : UI_ICONS.send}
      busy={busy}
      error={error}
      checks={
        direct
          ? [{ key: "person", label: c.check_person, ok: picked.length === 1 }]
          : [
              { key: "name", label: c.check_name, ok: title.length > 0 },
              { key: "invitees", label: c.check_invitees, ok: picked.length > 0 },
            ]
      }
      preview={
        direct ? (
          <ComposerSummary title={people[0] ? nomAvecGrade(people[0]) : c.direct} marks={people[0] && <SideMark side={people[0].side} />} facts={people[0] && [{ label: c.who, value: roleLabel(people[0].role) }]} />
        ) : (
          <ComposerSummary
            title={title || c.private}
            facts={[
              { label: c.f_audience, value: audience === "joint" ? c.joint : audience === "military" ? c.only_military : c.only_civil },
              { label: c.f_owner, value: me ?? m.comms.you },
              { label: c.f_invited, value: people.length > 0 ? people.map(nomAvecGrade).join(", ") : n(0) },
            ]}
          />
        )
      }
    >
      <ComposerStep index={1} title={c.kind} hint={c.kind_hint} done>
        <ChoiceTiles
          label={c.kind}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-2"
          tiles={[
            { value: "direct", icon: NAV_ICONS.comms, title: c.direct, sub: c.direct_sub },
            { value: "private", icon: UI_ICONS.users, title: c.private, sub: c.private_sub },
          ]}
          value={kind}
          onChange={(v) => {
            setKind(v);
            setPicked((x) => (v === "direct" ? x.slice(0, 1) : x));
            setError(null);
          }}
        />
      </ComposerStep>
      {!direct && (
        <>
          <ComposerStep index={2} title={c.name} hint={c.name_hint} done={title.length > 0}>
            <input dir="auto" className={COMPOSE_INPUT} aria-label={c.name} placeholder={c.name_ph} maxLength={CHANNEL_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} />
          </ComposerStep>
          <ComposerStep index={3} title={c.open_to} hint={c.open_to_hint} done>
            <ChoiceTiles
              label={c.open_to}
              hideLabel
              columns="grid-cols-1 sm:grid-cols-2"
              tiles={[
                { value: "side", icon: SIDE_ICONS[side], title: side === "military" ? c.only_military : c.only_civil },
                { value: "joint", icon: UI_ICONS.globe, title: c.joint },
              ]}
              value={joint ? "joint" : "side"}
              onChange={(v) => {
                setJoint(v === "joint");
                // Refermé aux siens, le canal perd les invités de l'autre côté.
                if (v !== "joint") setPicked((x) => x.filter((id) => contacts.find((p) => p.matricule === id)?.side === side));
              }}
            />
          </ComposerStep>
        </>
      )}
      <ComposerStep index={direct ? 2 : 4} title={direct ? c.who : c.invitees} hint={direct ? c.who_hint : c.invitees_hint} done={picked.length > 0} last>
        <PeoplePicker key={kind} label={direct ? c.who : c.invitees} value={picked} onChange={setPicked} multiple={!direct} audience={direct ? "joint" : audience} />
        {!direct && picked.length > 0 && <p className="text-xs text-fg-2">{tpl(c.picked, { n: n(picked.length) })}</p>}
      </ComposerStep>
    </ComposerModal>
  );
}
