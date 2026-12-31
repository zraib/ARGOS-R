"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Attachment } from "@/components/comms/Attachment";
import { ChannelGlyph, PresenceDot } from "@/components/comms/marks";
import { MessageComposer } from "@/components/comms/MessageComposer";
import { Receipt } from "@/components/comms/Receipt";
import { TypingIndicator } from "@/components/comms/TypingIndicator";
import { DeployedShortcut } from "@/components/comms/DeployedShortcut";
import { useIsMe, useRoleLabel } from "@/components/comms/useComms";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { CHAT_WINDOW_WIDTH } from "@/lib/chat";
import { channelName, threadLines } from "@/lib/comms/channels";
import { receiptState } from "@/lib/comms/receipts";
import type { Channel } from "@/lib/types";
import { channelHref } from "@/lib/nav";
import { EventTime } from "@/components/ui/EventTime";

/**
 * Une fenêtre de conversation, posée juste au-dessus de la rangée des têtes :
 * une personne, ou un canal privé. Le fil est en bulles, la saisie est celle
 * du centre de communication. Ce n'est qu'une autre vue du même canal.
 */
export function ChatWindow({
  channel: c, online, leaving, offset, bottom, mobile,
}: {
  channel: Channel;
  /** Le correspondant est connecté ; sans objet pour un canal privé. */
  online?: boolean;
  leaving: boolean;
  /** Décalage depuis le bord de fin (px) — ignoré sur téléphone, où la fenêtre prend la largeur. */
  offset: number;
  /** Hauteur de la rangée des boutons, sous la fenêtre (px). */
  bottom: number;
  mobile: boolean;
}) {
  const t = useDict();
  const m = useModules();
  const router = useRouter();
  const { time } = useFormat();
  const isMe = useIsMe();
  const roleLabel = useRoleLabel();
  const thread = useArgos((s) => s.comThreads[c.id]);
  const frappe = useArgos((s) => s.rtTyping[c.id]);
  const me = useArgos((s) => s.sessionUser?.matricule);
  const closeChat = useArgos((s) => s.closeChat);
  const closeAll = useArgos((s) => s.closeAllChats);
  const fil = useRef<HTMLDivElement>(null);
  const nom = channelName(c, m);
  const lignes = useMemo(() => threadLines(thread?.messages ?? [], me, 0), [thread?.messages, me]);

  // Le fil suit le dernier message, et « il écrit… ».
  useEffect(() => {
    const el = fil.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lignes.length, frappe]);

  const ouvrirCentre = () => {
    closeAll();
    router.push(channelHref(c.id));
  };
  const iconBtn =
    "cible-tactile flex shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg lg:min-h-0 lg:min-w-0 lg:p-1.5";

  return (
    <section
      role="dialog"
      aria-label={nom}
      className={`fixed z-40 flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-overlay ${
        leaving ? "anim-fenetre-out" : "anim-fenetre-in"
      } ${mobile ? "inset-x-2" : ""}`}
      style={{
        bottom,
        width: mobile ? undefined : CHAT_WINDOW_WIDTH,
        insetInlineEnd: mobile ? undefined : offset,
        height: mobile ? "min(520px, 70dvh)" : "min(440px, calc(100dvh - 140px))",
      }}
    >
      {/* En-tête : le correspondant, son état — ÉCRIT, pas seulement coloré —,
          et son poste sur la carte s'il est déployé. */}
      <div className="flex shrink-0 items-center gap-2.5 border-b border-line px-3 py-2">
        <span className="relative shrink-0">
          <ChannelGlyph channel={c} size={32} />
          {online !== undefined && <PresenceDot online={online} className="absolute -bottom-0.5 -end-0.5" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            {c.person && <DeployedShortcut matricule={c.person.matricule} />}
            <h2 className="min-w-0 truncate text-[13px] font-semibold text-fg">{nom}</h2>
          </div>
          <div className="truncate text-[11px] text-fg-3">
            {c.person ? (
              <>
                <span className={`font-medium ${online ? "text-emerald-700 dark:text-emerald-400" : ""}`}>{online ? t.ch_online : t.ch_offline}</span>
                {" · "}
                {roleLabel(c.person.role)}
              </>
            ) : (
              m.comms.audience[c.audience]
            )}
          </div>
        </div>
        <button type="button" onClick={ouvrirCentre} title={t.ch_open_center} aria-label={t.ch_open_center} className={iconBtn}>
          <Icon path={NAV_ICONS.comms} size={16} />
        </button>
        <button type="button" onClick={() => closeChat(c.id)} title={t.ch_close} aria-label={`${t.ch_close} — ${nom}`} className={iconBtn}>
          <Icon path={UI_ICONS.close} size={16} strokeWidth={2.2} />
        </button>
      </div>

      {/* Fil en bulles : les miens à la fin de ligne, à la couleur de l'accent ; les autres au début. */}
      <div ref={fil} className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain bg-surface-2 p-3">
        {thread && lignes.length === 0 && !frappe && <p className="m-auto px-4 text-center text-xs leading-snug text-fg-3">{tpl(t.ch_start, { nom })}</p>}
        {lignes.map(({ message: x, head }) => {
          if (x.event) return <p key={x.id} className="self-center px-4 text-center text-[11px] text-fg-3">{tpl(m.comms.thread.events[x.event], { name: x.who, txt: x.txt })}</p>;
          const mine = isMe(x.author);
          return (
            <div key={x.id} className={`flex max-w-[85%] flex-col ${mine ? "items-end self-end" : "items-start self-start"}`}>
              {!mine && head && c.kind === "private" && <span className="mb-0.5 px-1 text-[11px] font-semibold text-fg-2">{x.who}</span>}
              <div
                dir="auto"
                className={`min-w-0 max-w-full whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-[13px] leading-snug ${
                  x.deletedAt
                    ? "border border-dashed border-line-strong italic text-fg-3"
                    : mine
                      ? "rounded-ee-md bg-accent-fill text-accent-on"
                      : "rounded-es-md border border-line bg-surface text-fg"
                }`}
              >
                {x.deletedAt ? m.comms.thread.deleted : x.txt}
                {!x.deletedAt && x.attachment && <Attachment att={x.attachment} compact />}
              </div>
              <span className="mt-0.5 flex items-center gap-1 px-1 font-mono text-[10px] text-fg-3">
                <EventTime at={x.at} time={time(x.at)} />
                {mine && !x.deletedAt && c.person && <Receipt state={receiptState(x.id, c.person.matricule, thread!)} tone="list" />}
              </span>
            </div>
          );
        })}
        {frappe && <TypingIndicator nom={frappe.nom} />}
      </div>

      {!leaving && <MessageComposer channel={c} compact />}
    </section>
  );
}
