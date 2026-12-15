"use client";

// ============================================================================
// Salle vocale (ADR 0029) : qui y est, qui parle, et les gestes de l'onglet —
// rejoindre, couper son micro, quitter. La liste vient du serveur ; « parle »
// se mesure sur la voix reçue, sur ce poste seulement, et n'apparaît donc que
// lorsqu'on est soi-même dans la salle.
// ============================================================================

import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { peerKey, type VoiceParticipant } from "@/lib/voice";
import { voiceCall } from "@/lib/voice-call";
import { useVoiceCall } from "@/components/voice/useVoiceCall";
import type { Channel } from "@/lib/types";

const PORTRAIT = "border border-line bg-surface-3 text-fg-2";

export function VoiceRoomPanel({ channel }: { channel: Channel }) {
  const v = useModules().conduite.voice;
  const rooms = useArgos((s) => s.voiceRooms);
  const max = useArgos((s) => s.voiceMaxPerRoom);
  const comCats = useArgos((s) => s.comCats);
  const sessionUser = useArgos((s) => s.sessionUser);
  const joinVoiceRoom = useArgos((s) => s.joinVoiceRoom);
  const leaveVoiceRoom = useArgos((s) => s.leaveVoiceRoom);
  const call = useVoiceCall();

  const participants = rooms[channel.id] ?? [];
  const here = call.channelId === channel.id;
  const inHere = here && call.status === "in_call";
  const joining = here && call.status === "joining";
  const me = sessionUser?.matricule.toLowerCase();
  const isMe = (p: VoiceParticipant) => (inHere && call.me ? p.session === call.me.session : p.matricule.toLowerCase() === me);
  // Dans une autre salle : y entrer ici m'en fera sortir.
  const ailleurs = call.status !== "idle" && call.channelId && call.channelId !== channel.id ? roomName(comCats, call.channelId) : null;
  const restreinte = !!channel.members && !channel.members.some((m) => m.toLowerCase() === me);
  const pleine = !inHere && participants.filter((p) => !isMe(p)).length >= max;
  const probleme = call.problem && call.problemChannel === channel.id ? v.problems[call.problem] : null;

  const tuiles = useMemo(
    () =>
      participants.map((p) => {
        const mine = isMe(p);
        const key = peerKey(p);
        return {
          p,
          mine,
          speaking: inHere && !p.muted && (mine ? !!call.speaking.me : !!call.speaking[key]),
          link: inHere && !mine ? call.links[key] : undefined,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [participants, inHere, call.speaking, call.links, call.me, me],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-y-auto p-4 sm:gap-6 sm:p-6">
      {participants.length === 0 ? (
        <EmptyState label={v.empty} />
      ) : (
        <>
          <h3 className="surtitre">{tpl(v.in_room, { n: participants.length, max })}</h3>
          <ul className="flex flex-wrap justify-center gap-4 sm:gap-6">
            {tuiles.map(({ p, mine, speaking, link }) => (
              <li key={peerKey(p)} className="flex w-24 flex-col items-center gap-1.5 text-center">
                <span
                  className={`relative flex h-14 w-14 items-center justify-center rounded-full text-sm font-semibold ${PORTRAIT} ${
                    speaking ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-surface" : ""
                  } ${link === "failed" ? "opacity-60" : ""}`}
                >
                  {p.initials}
                  {p.muted && (
                    <span className="absolute -bottom-1 -end-1 flex h-5 w-5 items-center justify-center rounded-full border border-line bg-surface text-fg-2">
                      <Icon path={UI_ICONS.micOff} size={11} />
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate text-xs text-fg">
                  <bdi>{p.name}</bdi>
                </span>
                {/* L'état s'écrit sous le nom : la couleur de l'anneau ne suffit pas à le dire. */}
                <span className="min-h-[1rem] text-[11px] font-medium">
                  {speaking ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <Icon path={UI_ICONS.voice} size={11} />
                      {v.speaking}
                    </span>
                  ) : p.muted ? (
                    <span className="text-fg-3">{v.muted}</span>
                  ) : link === "failed" ? (
                    <span className="text-red-700 dark:text-danger-400">{v.link_failed}</span>
                  ) : link === "connecting" ? (
                    <span className="text-fg-3">{v.link_connecting}</span>
                  ) : mine ? (
                    <span className="text-fg-3">{v.you}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {probleme && (
        <div role="alert" className="flex max-w-md items-start gap-2 rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-xs text-fg">
          <Icon path={UI_ICONS.alert} size={14} className="mt-0.5 shrink-0 text-red-700 dark:text-danger-400" />
          <span className="min-w-0 flex-1">{probleme}</span>
          <button className="shrink-0 text-fg-3 hover:text-fg" onClick={() => voiceCall.clearProblem()} aria-label={v.dismiss} title={v.dismiss}>
            <Icon path={UI_ICONS.close} size={14} />
          </button>
        </div>
      )}

      {inHere ? (
        <div className="flex flex-wrap justify-center gap-2">
          <button
            className="btn-discret text-sm max-lg:min-h-[44px]"
            aria-pressed={call.muted}
            onClick={() => voiceCall.setMuted(!call.muted)}
          >
            <Icon path={call.muted ? UI_ICONS.micOff : UI_ICONS.mic} size={15} />
            {call.muted ? v.unmute : v.mute}
          </button>
          <button className="btn-danger text-sm max-lg:min-h-[44px]" onClick={() => void leaveVoiceRoom()}>
            <Icon path={UI_ICONS.hangUp} size={15} />
            {v.leave}
          </button>
        </div>
      ) : (
        <div className="flex max-w-sm flex-col items-center gap-2 text-center">
          <button
            className="btn-primaire text-sm max-lg:min-h-[44px]"
            disabled={joining || restreinte || pleine}
            aria-describedby="salle-vocale-note"
            onClick={() => void joinVoiceRoom(channel.id)}
          >
            <Icon path={UI_ICONS.mic} size={15} />
            {joining ? v.joining : v.join}
          </button>
          <p id="salle-vocale-note" className="text-xs text-fg-3">
            {restreinte ? v.restricted : pleine ? tpl(v.full_hint, { max }) : ailleurs ? tpl(v.elsewhere_hint, { room: ailleurs }) : v.hint}
          </p>
        </div>
      )}
      {inHere && <p className="max-w-sm text-center text-xs text-fg-3">{v.hint}</p>}
    </div>
  );
}

/** Le nom d'une salle, lu dans la structure du centre. */
export function roomName(cats: { chans: { id: string; name: string }[] }[], channelId: string): string {
  for (const c of cats) for (const ch of c.chans) if (ch.id === channelId) return ch.name;
  return channelId;
}
