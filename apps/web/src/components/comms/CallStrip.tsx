"use client";

// ============================================================================
// IRIS — l'appel d'un canal (ADR 0029)
//
// Chaque canal a son appel : on y entre par le bouton de l'en-tête, le bandeau
// dit qui y est, qui parle, et garde le micro et la sortie à portée. La liste
// vient du serveur ; « parle » se mesure sur la voix reçue, sur ce poste.
// ============================================================================

import { Portrait } from "@/components/comms/marks";
import { useVoiceCall } from "@/components/voice/useVoiceCall";
import { Icon } from "@/components/ui/Icon";
import { channelFullName } from "@/lib/comms/channels";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import type { Channel } from "@/lib/types";
import { peerKey, type VoiceParticipant } from "@/lib/voice";
import { voiceCall } from "@/lib/voice-call";

const NOBODY: VoiceParticipant[] = [];

export function CallButton({ channel: c }: { channel: Channel }) {
  const k = useModules().comms.call;
  const join = useArgos((s) => s.joinVoiceRoom);
  const there = useArgos((s) => s.voiceRooms[c.id]?.length ?? 0);
  const max = useArgos((s) => s.voiceMaxPerRoom);
  const call = useVoiceCall();
  const here = call.channelId === c.id && call.status !== "idle";
  if (!c.canWrite || here) return null;
  const full = there >= max;
  const label = there > 0 ? k.join : k.call;
  return (
    <button type="button" disabled={full} onClick={() => void join(c.id)} title={full ? tpl(k.full, { max }) : k.hint} aria-label={label} className={`${there > 0 ? "btn-primaire" : "btn-secondaire"} cible-tactile text-xs disabled:opacity-40`}>
      <Icon path={UI_ICONS.voice} size={14} />
      <span className="max-sm:hidden">{label}</span>
    </button>
  );
}

export function CallStrip({ channel: c }: { channel: Channel }) {
  const m = useModules();
  const k = m.comms.call;
  const { n } = useFormat();
  const participants = useArgos((s) => s.voiceRooms[c.id]) ?? NOBODY;
  const max = useArgos((s) => s.voiceMaxPerRoom);
  const leave = useArgos((s) => s.leaveVoiceRoom);
  const elsewhere = useArgos((s) => s.comChannels);
  const call = useVoiceCall();
  const mine = call.channelId === c.id;
  const inHere = mine && call.status === "in_call";
  const joining = mine && call.status === "joining";
  const problem = call.problem && call.problemChannel === c.id ? k.problems[call.problem] : null;
  const other = call.status === "in_call" && call.channelId !== c.id ? elsewhere.find((x) => x.id === call.channelId) : undefined;
  if (participants.length === 0 && !joining && !problem) return null;

  return (
    <section aria-label={k.here} className={`shrink-0 border-b border-line px-3 py-2 sm:px-4 ${inHere ? "bg-emerald-500/[0.07]" : "bg-surface"}`}>
      {problem && (
        <div role="alert" className="mb-1 flex items-start gap-2 rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-xs text-fg">
          <Icon path={UI_ICONS.alert} size={14} className="mt-0.5 shrink-0 text-red-700 dark:text-danger-400" />
          <span className="min-w-0 flex-1">{problem}</span>
          <button type="button" onClick={() => voiceCall.clearProblem()} aria-label={k.dismiss} title={k.dismiss} className="shrink-0 text-fg-3 hover:text-fg">
            <Icon path={UI_ICONS.close} size={14} />
          </button>
        </div>
      )}
      {(participants.length > 0 || joining) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-fg">
            <Icon path={UI_ICONS.voice} size={14} className="text-emerald-700 dark:text-emerald-400" />
            {joining ? k.joining : inHere ? k.here : k.others}
            <span className="font-mono text-[11px] tabular-nums text-fg-3">{tpl(k.count, { n: n(participants.length), max: n(max) })}</span>
          </p>
          <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {participants.map((p) => {
              const me = inHere && p.session === call.me?.session;
              const key = peerKey(p);
              const speaking = inHere && !p.muted && !!call.speaking[me ? "me" : key];
              const link = inHere && !me ? call.links[key] : undefined;
              // L'état s'écrit : la couleur de l'anneau ne suffit pas à le dire.
              const state = speaking ? k.speaking : p.muted ? k.muted : link === "failed" ? k.link_failed : link === "connecting" ? k.link_connecting : null;
              return (
                <li key={key} className={`flex items-center gap-1.5 rounded-lg border bg-surface py-1 pe-2 ps-1 ${speaking ? "border-emerald-500" : "border-line"}`}>
                  <Portrait name={p.name} initials={p.initials} size={24} />
                  <span className="max-w-[10rem] truncate text-xs text-fg">
                    <bdi>{me ? m.comms.you : p.name}</bdi>
                  </span>
                  {p.muted && <Icon path={UI_ICONS.micOff} size={12} className="text-fg-3" />}
                  {state && <span className={`text-[11px] ${speaking ? "text-emerald-700 dark:text-emerald-400" : link === "failed" ? "text-red-700 dark:text-danger-400" : "text-fg-3"} ${p.muted ? "sr-only" : ""}`}>{state}</span>}
                </li>
              );
            })}
          </ul>
          {inHere && (
            <div className="flex items-center gap-2">
              <button type="button" aria-pressed={call.muted} onClick={() => voiceCall.setMuted(!call.muted)} className="btn-secondaire cible-tactile text-xs">
                <Icon path={call.muted ? UI_ICONS.micOff : UI_ICONS.mic} size={14} />
                {call.muted ? k.unmute : k.mute}
              </button>
              <button type="button" onClick={() => void leave()} className="btn-danger cible-tactile text-xs">
                <Icon path={UI_ICONS.hangUp} size={14} />
                {k.leave}
              </button>
            </div>
          )}
        </div>
      )}
      {other && participants.length > 0 && <p className="mt-1 text-[11px] text-fg-3">{tpl(k.elsewhere, { name: channelFullName(other, m) })}</p>}
    </section>
  );
}
