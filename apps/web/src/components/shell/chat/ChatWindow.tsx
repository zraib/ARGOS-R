"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useDict } from "@/lib/store";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { Attachment } from "@/components/comms/Attachment";
import { Receipt } from "@/components/comms/Receipt";
import { TypingIndicator } from "@/components/comms/TypingIndicator";
import { DeployedShortcut } from "@/components/comms/DeployedShortcut";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { CHAT_WINDOW_WIDTH, correspondentOf, isOnline } from "@/lib/chat";
import { ATTACHMENT_ACCEPT, uploadAttachment } from "@/lib/comms/attachments";
import { receiptState } from "@/lib/comms/receipts";
import type { Channel, CommMessage } from "@/lib/types";
import { HREF } from "@/lib/nav";
import { EventTime } from "@/components/ui/EventTime";

const AUCUN: CommMessage[] = [];

/**
 * Une fenêtre de conversation directe, posée juste au-dessus de la rangée des
 * têtes. Elle porte le nom du correspondant et son état de connexion, le fil
 * en bulles — avec les pièces jointes en place, et les deux coches de mes
 * messages —, « il écrit… », une saisie qui envoie texte et fichiers. Ce n'est
 * qu'une autre vue du canal : le centre de communication montre la même chose.
 */
export function ChatWindow({
  channel, leaving, offset, bottom, mobile,
}: {
  channel: Channel;
  leaving: boolean;
  /** Décalage depuis le bord de fin (px) — ignoré sur téléphone, où la fenêtre prend la largeur. */
  offset: number;
  /** Hauteur de la rangée des boutons, sous la fenêtre (px). */
  bottom: number;
  mobile: boolean;
}) {
  const t = useDict();
  const router = useRouter();
  const messages = useArgos((s) => s.comMsgs[channel.id]) ?? AUCUN;
  const rtOnline = useArgos((s) => s.rtOnline);
  const frappe = useArgos((s) => s.rtTyping[channel.id]);
  const sessionUser = useArgos((s) => s.sessionUser);
  const sendMessage = useArgos((s) => s.sendMessage);
  const rtSendTyping = useArgos((s) => s.rtSendTyping);
  const closeChat = useArgos((s) => s.closeChat);
  const selectChannel = useArgos((s) => s.selectChannel);
  const closeAll = useArgos((s) => s.closeAllChats);
  const [txt, setTxt] = useState("");
  const [envoiPJ, setEnvoiPJ] = useState(false);
  const [erreurPJ, setErreurPJ] = useState<string | null>(null);
  const fil = useRef<HTMLDivElement>(null);
  const saisie = useRef<HTMLInputElement>(null);
  const fichier = useRef<HTMLInputElement>(null);

  const autre = correspondentOf(channel, sessionUser?.matricule);
  const online = isOnline(autre, rtOnline);

  // Le fil suit le dernier message (et « il écrit… ») ; le curseur va dans la
  // saisie à l'ouverture — sauf sur téléphone, où le clavier surgirait sur la
  // moitié de l'écran.
  useEffect(() => {
    const el = fil.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, frappe]);
  useEffect(() => {
    if (!mobile && !leaving) saisie.current?.focus();
  }, [mobile, leaving]);

  const envoyer = () => {
    if (!txt.trim()) return;
    sendMessage(txt, channel.id);
    setTxt("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") envoyer();
  };
  /** Le fichier part dès qu'il est choisi, le texte tapé pour légende (voir `lib/comms/attachments`). */
  const joindre = async (f: File) => {
    setErreurPJ(null);
    setEnvoiPJ(true);
    try {
      const res = await uploadAttachment(f);
      if (!res.ok) {
        setErreurPJ(res.reason === "too_big" ? t.cm_attach_too_big : res.reason === "refused" ? t.cm_attach_refused : t.cm_attach_failed);
        return;
      }
      sendMessage(txt, channel.id, res.attachment);
      setTxt("");
    } finally {
      setEnvoiPJ(false);
      if (fichier.current) fichier.current.value = "";
    }
  };
  const ouvrirCentre = () => {
    selectChannel(channel.id);
    closeAll();
    router.push(HREF.comms);
  };

  const iconBtn =
    "cible-tactile flex shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg lg:min-h-0 lg:min-w-0 lg:p-1.5";

  return (
    <section
      role="dialog"
      aria-label={channel.name}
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
        <div className="relative shrink-0">
          <Avatar nom={channel.name} size={32} />
          <span
            aria-hidden="true"
            className={`absolute -bottom-px -end-px h-2.5 w-2.5 rounded-full ring-2 ring-surface ${online ? "bg-emerald-500" : "border-2 border-fg-3 bg-surface"}`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            {autre && <DeployedShortcut matricule={autre} />}
            <h2 className="min-w-0 truncate text-[13px] font-semibold text-fg">{channel.name}</h2>
          </div>
          <div className={`truncate text-[11px] font-medium ${online ? "text-emerald-700 dark:text-emerald-400" : "text-fg-3"}`}>
            {online ? t.ch_online : t.ch_offline}
          </div>
        </div>
        <button type="button" onClick={ouvrirCentre} title={t.ch_open_center} aria-label={t.ch_open_center} className={iconBtn}>
          <Icon path={NAV_ICONS.comms} size={16} />
        </button>
        <button
          type="button"
          onClick={() => closeChat(channel.id)}
          title={t.ch_close}
          aria-label={`${t.ch_close} — ${channel.name}`}
          className={iconBtn}
        >
          <Icon path={UI_ICONS.close} size={16} strokeWidth={2.2} />
        </button>
      </div>

      {/* Fil en bulles : les miens à la fin de ligne, à la couleur de l'accent, avec leurs coches ; les siens au début. */}
      <div ref={fil} className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain bg-surface-2 p-3">
        {messages.length === 0 && !frappe && (
          <p className="m-auto px-4 text-center text-xs leading-snug text-fg-3">
            {tpl(t.ch_start, { nom: channel.name })}
          </p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex max-w-[85%] flex-col ${m.mine ? "items-end self-end" : "items-start self-start"}`}>
            <div
              className={`min-w-0 max-w-full break-words rounded-2xl px-3 py-1.5 text-[13px] leading-snug ${
                m.mine
                  ? "rounded-ee-md bg-accent-fill text-accent-on"
                  : "rounded-es-md border border-line bg-surface text-fg"
              }`}
            >
              {m.txt && <span>{m.txt}</span>}
              {m.attachment && <Attachment att={m.attachment} compact />}
            </div>
            <span className="mt-0.5 flex items-center gap-1 px-1 font-mono text-[10px] text-fg-3">
              <EventTime at={m.at} time={m.time} />
              {m.mine && m.id > 0 && <Receipt state={receiptState(m, autre)} tone="list" />}
            </span>
          </div>
        ))}
        {frappe && <TypingIndicator nom={frappe.nom} />}
      </div>

      {/* Saisie : 16 px sous md (iOS zoome en dessous), boutons de 44 px au doigt.
          Le fichier part dès qu'il est choisi : demander un second geste ferait
          perdre la pièce à qui presse Entrée par réflexe. */}
      <div className="flex shrink-0 items-center gap-1 border-t border-line p-2">
        <input
          ref={fichier}
          type="file"
          className="sr-only"
          accept={ATTACHMENT_ACCEPT}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void joindre(f);
          }}
        />
        <button
          type="button"
          onClick={() => fichier.current?.click()}
          disabled={envoiPJ}
          title={t.cm_attach}
          aria-label={t.cm_attach}
          className="cible-tactile flex shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-40 lg:min-h-0 lg:min-w-0 lg:p-2"
        >
          <Icon path={UI_ICONS.paperclip} size={16} />
        </button>
        <input
          ref={saisie}
          className="input-champ min-w-0 flex-1 text-base md:text-sm"
          placeholder={tpl(t.ch_write, { nom: channel.name })}
          value={txt}
          onChange={(e) => {
            setTxt(e.target.value);
            // Le correspondant voit qu'on écrit — au plus un signal toutes les deux secondes.
            if (e.target.value) rtSendTyping(channel.id);
          }}
          onKeyDown={onKey}
          aria-label={tpl(t.ch_write, { nom: channel.name })}
        />
        <button
          type="button"
          onClick={envoyer}
          disabled={!txt.trim() || envoiPJ}
          aria-label={t.send}
          title={t.send}
          className="btn-primaire cible-tactile shrink-0 px-3 text-sm disabled:opacity-40 lg:min-h-0"
        >
          <Icon path={UI_ICONS.send} size={16} strokeWidth={2} />
        </button>
      </div>
      {(envoiPJ || erreurPJ) && (
        <p
          role={erreurPJ ? "alert" : undefined}
          className={`px-3 pb-2 text-[11px] font-medium ${erreurPJ ? "text-red-700 dark:text-danger-400" : "text-fg-2"}`}
        >
          {erreurPJ ?? t.cm_attach_sending}
        </p>
      )}
    </section>
  );
}
