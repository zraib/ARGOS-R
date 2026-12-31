"use client";

import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { channelIcon } from "@/components/comms/marks";
import type { Channel } from "@/lib/types";
import { useDict } from "@/lib/store";

/**
 * Une tête de conversation : l'avatar du correspondant (ou l'insigne d'un canal privé), sa présence (la
 * pastille verte est la CONNEXION, pas un drapeau), ses non-lus. L'entrée et
 * la sortie sont animées ; `delayMs` échelonne le déroulé depuis le bouton.
 */
export function ChatHead({
  channel, name, online, active, leaving, delayMs, onClick,
}: {
  channel: Channel;
  name: string;
  /** Le correspondant est connecté ; sans objet pour un canal privé. */
  online?: boolean;
  /** Sa fenêtre est ouverte : anneau d'accent. */
  active: boolean;
  leaving: boolean;
  delayMs: number;
  onClick: () => void;
}) {
  const t = useDict();
  const { unread } = channel;
  const etat = online === undefined ? "" : ` — ${online ? t.ch_online : t.ch_offline}`;
  const nonLus = unread > 0 ? ` — ${unread} ${unread > 1 ? t.notif_unread_many : t.notif_unread_one}` : "";
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${name}${etat}`}
      aria-label={`${name}${etat}${nonLus}`}
      aria-pressed={active}
      // Le survol passe par l'anneau : l'animation d'entrée garde la main sur
      // `transform`, un agrandissement n'aurait aucun effet.
      className={`relative shrink-0 rounded-full shadow-raised ring-2 transition-shadow duration-150 ${
        active ? "ring-accent" : "ring-app hover:ring-fg-3"
      } ${leaving ? "anim-tete-out" : "anim-tete-in"}`}
      style={{ animationDelay: `${delayMs}ms` }}
    >
      {channel.person ? (
        <Avatar nom={channel.person.nom} size={44} />
      ) : (
        <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full border border-line-strong bg-surface text-sec">
          <Icon path={channelIcon(channel)} size={18} />
        </span>
      )}
      {/* Présence : propriété logique, la pastille reste du bon côté en RTL.
          Pleine = connecté, creuse = absent : la forme le dit sans la teinte. */}
      {online !== undefined && (
        <span
          aria-hidden="true"
          className={`absolute bottom-0 end-0 h-3 w-3 rounded-full ring-2 ring-app ${online ? "bg-emerald-500" : "border-2 border-fg-3 bg-surface"}`}
        />
      )}
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute -end-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger-600 px-1 font-mono text-[10px] font-bold leading-none text-white ring-2 ring-app"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </button>
  );
}
