"use client";

// ============================================================================
// IRIS — le message Flash à l'écran (ADR 0053)
//
// Il s'ouvre par-dessus tout, où que l'on soit, et ne se ferme que par un
// accusé : la croix, le voile et Échap ne l'écartent pas. Une seule issue sans
// accuser, quand la liaison est coupée ; il revient alors avec elle.
// ============================================================================

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FlashMark, Portrait } from "@/components/comms/marks";
import { useRoleLabel } from "@/components/comms/useComms";
import { SideMark } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { channelFullName } from "@/lib/comms/channels";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { channelHref } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import type { FlashAlert } from "@/lib/types";

export function FlashGate() {
  const flashes = useArgos((s) => s.comFlashes);
  const held = useArgos((s) => s.comFlashHeld);
  const waiting = flashes.filter((f) => !held.includes(f.message.id));
  if (waiting.length === 0) return null;
  return <FlashWindow key={waiting[0].message.id} alert={waiting[0]} next={waiting.length - 1} />;
}

function FlashWindow({ alert: { channel: c, message: x, from }, next }: { alert: FlashAlert; next: number }) {
  const m = useModules();
  const f = m.comms.flash;
  const { n, when } = useFormat();
  const router = useRouter();
  const roleLabel = useRoleLabel();
  const ackFlash = useArgos((s) => s.ackFlash);
  const holdFlash = useArgos((s) => s.holdFlash);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Un clic parti juste avant que le Flash ne s'ouvre ne l'accuse pas.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 700);
    return () => clearTimeout(timer);
  }, []);

  const ack = async (reply: boolean) => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const res = await ackFlash(c.id, x.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? f.ack_failed);
      return;
    }
    showToast(f.acked);
    if (reply) router.push(channelHref(c.id));
  };

  return (
    <Modal open held title={f.title} size="md" onClose={() => undefined}>
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border border-danger-500/40 bg-danger-500/[0.07] p-4">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-2">
            <FlashMark />
            <span className="font-medium text-fg">{channelFullName(c, m)}</span>
            {c.audience !== "joint" && <SideMark side={c.audience} />}
            {next > 0 && <span className="ms-auto tabular-nums">{next === 1 ? f.next_one : tpl(f.next_many, { n: n(next) })}</span>}
          </p>
          <p dir="auto" className="mt-3 max-h-[40dvh] overflow-y-auto whitespace-pre-wrap break-words text-lg font-semibold leading-snug text-fg [text-align:match-parent] sm:text-xl">
            {x.txt}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Portrait name={x.who} initials={x.initials} side={from?.side} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-fg">{x.who}</p>
            <p className="text-xs text-fg-3">
              {from && `${roleLabel(from.role)} · `}
              <time dateTime={x.at}>{when(x.at)}</time>
            </p>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-fg-2">{f.ack_effect}</p>
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium text-red-700 dark:text-danger-400">
            <Icon path={UI_ICONS.alert} size={15} className="shrink-0" />
            <span className="min-w-0 flex-1 basis-48">{error}</span>
            <button type="button" className="btn-discret cible-tactile ms-auto text-xs" onClick={() => holdFlash(x.id)}>{f.ack_later}</button>
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
          <button type="button" className="btn-primaire cible-tactile justify-center px-6 text-sm" disabled={busy} aria-disabled={!ready} aria-busy={busy} onClick={() => void ack(false)}>
            <Icon path={UI_ICONS.check} size={15} />
            {f.ack}
          </button>
          <button type="button" className="btn-secondaire cible-tactile justify-center text-sm" disabled={busy} aria-disabled={!ready} onClick={() => void ack(true)}>
            <Icon path={UI_ICONS.send} size={15} className="rtl:-scale-x-100" />
            {f.ack_reply}
          </button>
        </div>
      </div>
    </Modal>
  );
}
