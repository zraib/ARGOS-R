"use client";

// ============================================================================
// Bandeau de l'appel en cours (ADR 0029). On reste en appel en ouvrant un
// autre écran : ce bandeau le rappelle, dit si l'on parle, et garde à portée
// le micro et la sortie. Il se tait sur le canal de l'appel lui-même.
// Placé DANS la colonne du contenu, pas en surimpression : il ne masque ni le
// rail de navigation ni les boutons flottants, à aucune largeur.
// ============================================================================

import Link from "next/link";
import { usePathname } from "next/navigation";
import { channelFullName } from "@/lib/comms/channels";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { HREF, channelHref } from "@/lib/nav";
import { tpl } from "@/lib/i18n/format";
import { voiceCall } from "@/lib/voice-call";
import { useVoiceCall } from "@/components/voice/useVoiceCall";

export function CallBar() {
  const m = useModules();
  const v = m.comms.call;
  const call = useVoiceCall();
  const pathname = usePathname();
  const active = useArgos((s) => s.rtActiveChannel);
  const channels = useArgos((s) => s.comChannels);
  const max = useArgos((s) => s.voiceMaxPerRoom);
  const rooms = useArgos((s) => s.voiceRooms);
  const leaveVoiceRoom = useArgos((s) => s.leaveVoiceRoom);

  if (call.status !== "in_call" || !call.channelId) return null;
  if (pathname === HREF.comms && active === call.channelId) return null;

  const channel = channels.find((c) => c.id === call.channelId);
  const nom = channel ? channelFullName(channel, m) : v.bar;
  const n = rooms[call.channelId]?.length ?? 1;
  const quelquunParle = Object.entries(call.speaking).some(([k, on]) => on && k !== "me");

  return (
    <div role="region" aria-label={v.bar} className="flex items-center gap-2 border-b border-line bg-surface px-3 py-1.5 text-xs sm:px-4">
      <span
        aria-hidden
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${quelquunParle ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-surface-3 text-fg-2"}`}
      >
        <Icon path={UI_ICONS.voice} size={13} />
      </span>
      <Link
        href={channelHref(call.channelId)}
        className="min-w-0 truncate font-semibold text-fg hover:underline"
        title={tpl(v.bar_open, { name: nom })}
      >
        <bdi>{nom}</bdi>
      </Link>
      <span className="shrink-0 tabular-nums text-fg-3">{tpl(v.count, { n, max })}</span>
      <span className="flex-1" />
      <button
        className="cible-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-surface-3 hover:text-fg"
        aria-pressed={call.muted}
        aria-label={call.muted ? v.unmute : v.mute}
        title={call.muted ? v.unmute : v.mute}
        onClick={() => voiceCall.setMuted(!call.muted)}
      >
        <Icon path={call.muted ? UI_ICONS.micOff : UI_ICONS.mic} size={15} />
      </button>
      <button
        className="cible-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-red-700 hover:bg-danger-500/10 dark:text-danger-400"
        aria-label={v.leave}
        title={v.leave}
        onClick={() => void leaveVoiceRoom()}
      >
        <Icon path={UI_ICONS.hangUp} size={15} />
      </button>
    </div>
  );
}
