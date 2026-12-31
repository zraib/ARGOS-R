"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { FlashModal } from "@/components/comms/FlashModal";
import { Icon } from "@/components/ui/Icon";
import { SIDE_ICONS } from "@/components/console";
import { ATTACHMENT_ACCEPT, formatBytes, uploadAttachment } from "@/lib/comms/attachments";
import { channelName } from "@/lib/comms/channels";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { useAccountSide } from "@/lib/useAccountSide";
import { useCan } from "@/lib/usePermissions";
import type { Channel, UploadedAttachment } from "@/lib/types";

/** Longueur admise par le serveur. */
const MAX = 4_000;
/** Le compteur n'apparaît qu'en approchant de la limite. */
const COUNT_FROM = 3_500;
const MAX_HEIGHT_PX = 180;

/** Ce qu'on était en train d'écrire dans chaque canal : passer d'un canal à l'autre ne l'efface pas. */
const drafts = new Map<string, string>();

/**
 * La saisie d'un canal. Le texte ne quitte le champ qu'une fois le message
 * reçu par le serveur : un envoi raté le laisse là, avec la raison. Au-dessus,
 * qui lira ce qu'on écrit.
 */
export function MessageComposer({ channel: c, onSent, compact = false, covered = true }: {
  channel: Channel;
  onSent?: () => void;
  /** Dans une fenêtre flottante. */
  compact?: boolean;
  /** Le bouton flottant de l'assistant tombe sur la saisie, même sur grand écran. */
  covered?: boolean;
}) {
  const m = useModules();
  const t = useDict();
  const w = m.comms.write;
  const { n } = useFormat();
  const side = useAccountSide();
  const sendMessage = useArgos((s) => s.sendMessage);
  const sendTyping = useArgos((s) => s.rtSendTyping);
  // Le bouton de l'assistant occupe le coin bas de fin : l'envoi s'en écarte.
  const assistant = useArgos((s) => s.flags["assistant"] !== false);
  const [txt, setTxt] = useState(() => drafts.get(c.id) ?? "");
  const [file, setFile] = useState<UploadedAttachment | null>(null);
  const [busy, setBusy] = useState<"upload" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mayFlash = useCan("flash:create") && !compact;
  const [flash, setFlash] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const change = (v: string) => {
    setTxt(v);
    if (v) drafts.set(c.id, v);
    else drafts.delete(c.id);
  };
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [txt]);
  useEffect(() => {
    // Au doigt, le clavier surgirait sur la moitié de l'écran.
    if (window.matchMedia("(pointer: fine)").matches) field.current?.focus();
  }, []);

  if (!c.canWrite) {
    if (compact) return null;
    return (
      <p className="flex shrink-0 items-center justify-center gap-2 border-t border-line bg-surface px-4 py-3 text-xs text-fg-3">
        <Icon path={c.closed ? UI_ICONS.archive : UI_ICONS.eye} size={14} />
        {c.closed ? m.comms.thread.closed : m.comms.thread.observer}
      </p>
    );
  }

  const tooLong = txt.trim().length > MAX;
  const ready = (!!txt.trim() || !!file) && !tooLong && !busy;
  const attach = async (f: File) => {
    setError(null);
    setBusy("upload");
    const res = await uploadAttachment(f);
    setBusy(null);
    if (picker.current) picker.current.value = "";
    if (!res.ok) setError(res.reason === "too_big" ? t.cm_attach_too_big : res.reason === "refused" ? t.cm_attach_refused : t.cm_attach_failed);
    else setFile(res.attachment);
    field.current?.focus();
  };
  const send = async () => {
    if (!ready) return;
    setError(null);
    setBusy("send");
    const res = await sendMessage(c.id, txt.trim(), file?.id);
    setBusy(null);
    if (!res.ok) {
      setError(res.message ?? w.failed);
      return;
    }
    change("");
    setFile(null);
    onSent?.();
    field.current?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Une composition en cours (accents, clavier arabe) se termine aussi par Entrée.
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void send();
  };

  const toCivil = c.kind === "direct" && side === "military" && c.person?.side === "civil";
  const reads = c.kind === "direct" ? (toCivil ? m.comms.reads.direct_civil : null) : m.comms.reads[c.audience];
  const label = tpl(w.placeholder, { name: channelName(c, m) });

  return (
    <div className={`shrink-0 border-t border-line bg-surface ${compact ? "p-2" : `pb-3 ps-3 pt-2.5 sm:ps-4 ${assistant ? `pe-[4.75rem] sm:pe-24 ${covered ? "" : "xl:pe-4"}` : "pe-3 sm:pe-4"}`}`}>
      {(reads || error) && !(compact && !error && !toCivil) && (
        <p role={error ? "alert" : undefined} className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-medium ${error ? "text-red-700 dark:text-danger-400" : "text-fg-3"}`}>
          <Icon path={error ? UI_ICONS.alert : c.audience === "military" ? SIDE_ICONS.military : SIDE_ICONS.civil} size={12} className={`shrink-0 ${error ? "" : "text-sec"}`} />
          {error ?? reads}
        </p>
      )}
      {(file || busy === "upload") && (
        <p className="mb-1.5 flex max-w-sm items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-fg">
          <Icon path={UI_ICONS.paperclip} size={13} className="shrink-0 text-fg-3" />
          <span className="min-w-0 flex-1 truncate">{file ? file.name : t.cm_attach_sending}</span>
          {file && (
            <>
              <span className="shrink-0 font-mono text-[11px] text-fg-3">{formatBytes(file.bytes)}</span>
              <button type="button" aria-label={w.detach} title={w.detach} onClick={() => setFile(null)} className="cible-tactile -me-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-fg-3 hover:bg-surface-3 hover:text-fg">
                <Icon path={UI_ICONS.close} size={12} />
              </button>
            </>
          )}
        </p>
      )}
      <div className="flex items-end gap-2">
        <input
          ref={picker}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          accept={ATTACHMENT_ACCEPT}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void attach(f);
          }}
        />
        <button
          type="button"
          onClick={() => picker.current?.click()}
          disabled={busy !== null}
          title={t.cm_attach}
          aria-label={t.cm_attach}
          className="cible-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-40"
        >
          <Icon path={UI_ICONS.paperclip} size={17} />
        </button>
        {mayFlash && (
          <button
            type="button"
            onClick={() => setFlash(true)}
            disabled={busy !== null}
            title={m.comms.flash.send}
            aria-label={m.comms.flash.send}
            className="cible-tactile flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-red-700 transition-colors hover:bg-danger-500/10 disabled:opacity-40 dark:text-danger-400"
          >
            <Icon path={UI_ICONS.flash} size={16} />
            <span className="max-sm:hidden">{m.comms.flash.mark}</span>
          </button>
        )}
        <textarea
          ref={field}
          rows={1}
          dir="auto"
          className="input-champ min-h-10 min-w-0 flex-1 resize-none py-2 text-base leading-snug md:text-sm"
          placeholder={w.short}
          aria-label={label}
          value={txt}
          onChange={(e) => {
            change(e.target.value);
            if (e.target.value) sendTyping(c.id);
          }}
          onKeyDown={onKey}
          onPaste={(e) => {
            const f = e.clipboardData.files[0];
            if (!f) return;
            e.preventDefault();
            void attach(f);
          }}
        />
        <button type="button" onClick={() => void send()} disabled={!ready} aria-busy={busy === "send"} aria-label={t.send} title={t.send} className="btn-primaire cible-tactile h-10 shrink-0 px-3.5 text-sm disabled:opacity-40">
          <Icon path={UI_ICONS.send} size={16} strokeWidth={2} className="rtl:-scale-x-100" />
        </button>
      </div>
      {!compact && (
        <p className={`mt-1 text-[11px] max-sm:hidden ${tooLong ? "font-medium text-red-700 dark:text-danger-400" : "text-fg-3"}`}>
          {txt.length >= COUNT_FROM ? tpl(w.too_long, { n: n(txt.trim().length), max: n(MAX) }) : w.hint}
        </p>
      )}
      {flash && (
        <FlashModal
          channel={c}
          draft={txt}
          onClose={() => setFlash(false)}
          onSent={() => {
            setFlash(false);
            // Le texte est parti avec le Flash : il ne reste pas à envoyer deux fois.
            change("");
            onSent?.();
          }}
        />
      )}
    </div>
  );
}
