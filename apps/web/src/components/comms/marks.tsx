"use client";

// ============================================================================
// IRIS — les marques du centre de communication : la nature d'un canal, le
// portrait d'une personne, sa présence. Le trait plein est militaire, le
// pointillé civil ou commun, comme sur les fiches des moyens.
// ============================================================================

import { Icon } from "@/components/ui/Icon";
import { FLUX_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { SIDE_ICONS } from "@/components/console";
import { initials as initialsOf } from "@/lib/data/users";
import { useDict, useModules } from "@/lib/store";
import type { Channel, ChannelKey } from "@/lib/types";

const LOCK = "M5 11h14v10H5z M8 11V7a4 4 0 018 0v4";

const KEY_ICONS: Record<ChannelKey, string> = {
  command: NAV_ICONS.cmd,
  civil_authorities: SIDE_ICONS.civil,
  pco: SIDE_ICONS.civil,
  resp_military: UI_ICONS.users,
  resp_civil: UI_ICONS.users,
  common: UI_ICONS.globe,
  military: UI_ICONS.shield,
  far: UI_ICONS.flag,
  pct: NAV_ICONS.dispatch,
  liaison_chefs: NAV_ICONS.cmd,
  liaison_operations: FLUX_ICONS.activity,
  liaison_logistique: NAV_ICONS.res,
  liaison_planification: NAV_ICONS.plans,
  liaison_securite: UI_ICONS.key,
};

export function channelIcon(c: Pick<Channel, "key" | "kind">): string {
  if (c.key) return KEY_ICONS[c.key];
  return c.kind === "private" ? LOCK : NAV_ICONS.comms;
}

export function ChannelGlyph({ channel, size = 36 }: { channel: Channel; size?: number }) {
  if (channel.kind === "direct" && channel.person) return <Portrait name={channel.person.nom} initials={channel.person.initials} side={channel.person.side} size={size} />;
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={`flex shrink-0 items-center justify-center rounded-lg border text-sec ${channel.audience === "military" ? "border-line-strong bg-surface-3" : "border-dashed border-line-strong bg-surface-2"}`}
    >
      <Icon path={channelIcon(channel)} size={Math.round(size * 0.45)} />
    </span>
  );
}

/** Les initiales d'une personne, dans le même cadre que l'insigne d'un moyen. */
export function Portrait({ name, initials, side, size = 36, online }: { name: string; initials?: string; side?: "military" | "civil"; size?: number; online?: boolean }) {
  return (
    <span className="relative inline-flex shrink-0">
      <span
        aria-hidden
        style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.33)) }}
        className={`flex items-center justify-center rounded-lg border font-semibold text-fg-2 ${side === "civil" ? "border-dashed border-line-strong bg-surface-2" : "border-line-strong bg-surface-3"}`}
      >
        {initials || initialsOf(name)}
      </span>
      {online !== undefined && <PresenceDot online={online} className="absolute -bottom-0.5 -end-0.5" />}
    </span>
  );
}

/** Pleine : connecté. Creuse : absent. La forme le dit autant que la teinte. */
export function PresenceDot({ online, className = "" }: { online: boolean; className?: string }) {
  const t = useDict();
  return (
    <span className={`inline-flex shrink-0 ${className}`}>
      <span aria-hidden className={`h-2.5 w-2.5 rounded-full ring-2 ring-surface ${online ? "bg-emerald-500" : "border-2 border-fg-3 bg-surface"}`} />
      <span className="sr-only">{online ? t.ch_online : t.ch_offline}</span>
    </span>
  );
}

export function UnreadBadge({ n, label }: { n: number; label: string }) {
  if (n <= 0) return null;
  return (
    <span className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-danger-600 px-1 font-mono text-[10px] font-bold leading-none text-white">
      <span aria-hidden>{n > 99 ? "99+" : n}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** « FLASH », la marque d'un message à accuser. */
export function FlashMark() {
  const { mark } = useModules().comms.flash;
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-danger-600 px-1.5 py-0.5 text-[11px] font-bold uppercase leading-none tracking-wide text-white">
      <Icon path={UI_ICONS.flash} size={11} />
      {mark}
    </span>
  );
}
