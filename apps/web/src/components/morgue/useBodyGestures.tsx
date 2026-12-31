"use client";

import { useState, type ReactNode } from "react";
import { IdentifyModal } from "@/components/morgue/IdentifyModal";
import { ReleaseBodyModal } from "@/components/morgue/ReleaseBodyModal";
import { SamplesModal } from "@/components/morgue/SamplesModal";
import { TransferModal } from "@/components/morgue/TransferModal";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { UI_ICONS } from "@/lib/icons";
import { bodyGestures, levelOf, type BodyGesture } from "@/lib/morgue";
import { useArgos, useModules } from "@/lib/store";
import type { MortuaryRecord } from "@/lib/types";

/** Ce qu'un écran propose sur le dossier d'un corps, et comment le faire. */
export interface BodyGestures {
  of: (record: MortuaryRecord) => BodyGesture[];
  run: (gesture: BodyGesture, record: MortuaryRecord) => void;
  label: (gesture: BodyGesture, record: MortuaryRecord) => string;
}

/**
 * Les gestes sur les corps, les mêmes dans l'espace d'un responsable, dans le
 * registre et dans la fiche d'un corps : ce que ce compte peut faire
 * (`lib/morgue.ts`) et les fenêtres qui le font, à poser à côté de la liste.
 */
export function useBodyGestures({ keeps, records, onChanged }: { keeps: (mid: string) => boolean; records: readonly MortuaryRecord[]; onChanged: () => void }): BodyGestures & { windows: ReactNode } {
  const m = useModules();
  const sites = useArgos((s) => s.morgues);
  const showToast = useArgos((s) => s.showToast);
  const [open, setOpen] = useState<{ gesture: Exclude<BodyGesture, "receive">; record: MortuaryRecord } | null>(null);
  const siteOf = (mid: string) => sites.find((s) => s.id === mid);

  const receive = async (r: MortuaryRecord) => {
    const res = await api.receiveBody(r.mid, r.id).catch(() => null);
    if (!res || res.error || !res.response.ok) {
      const message = (res?.error as { message?: unknown } | undefined)?.message;
      showToast(res?.response?.status === 409 && typeof message === "string" ? message : m.morgue.err_denied);
      return;
    }
    showToast(m.morgue.received);
    onChanged();
  };

  const close = () => setOpen(null);
  const done = () => {
    close();
    onChanged();
  };
  const window = { onClose: close, onDone: done };
  const site = open ? siteOf(open.record.mid) : undefined;
  return {
    of: (r) => bodyGestures(r, siteOf(r.mid), keeps(r.mid)),
    run: (gesture, record) => (gesture === "receive" ? void receive(record) : setOpen({ gesture, record })),
    label: (gesture, record) =>
      ({
        receive: m.morgue.receive,
        // Seul qui valide « identifie » ; les autres complètent le dossier.
        identify: siteOf(record.mid)?.validates && record.status !== "identified" ? m.morgue.identify : m.morgue.edit,
        samples: m.pertes.body.samples,
        release: m.pertes.body.release,
        transfer: m.morgue.transfer,
      })[gesture],
    windows: open && (
      <>
        {open.gesture === "identify" && <IdentifyModal record={open.record} validates={!!site?.validates} {...window} />}
        {open.gesture === "samples" && <SamplesModal record={open.record} mobile={!!site && levelOf(site) === "mobile"} {...window} />}
        {open.gesture === "release" && <ReleaseBodyModal record={open.record} {...window} />}
        {open.gesture === "transfer" && <TransferModal record={open.record} sites={sites} records={records} {...window} />}
      </>
    ),
  };
}

/** Les boutons des gestes : le premier est celui qu'on attend, les autres restent discrets. */
export function GestureButtons({ gestures, record, only, onRun }: { gestures: BodyGestures; record: MortuaryRecord; /** Combien en montrer (la fiche porte les autres). */ only?: number; /** Avant le geste (fermer la fiche qui le propose). */ onRun?: () => void }) {
  const list = gestures.of(record);
  return (
    <>
      {list.slice(0, only).map((g, i) => (
        <button
          key={g}
          type="button"
          className={`${i === 0 ? "btn-secondaire" : "btn-discret"} cible-tactile px-2.5 py-1 text-xs`}
          onClick={() => {
            onRun?.();
            gestures.run(g, record);
          }}
        >
          {g === "receive" && <Icon path={UI_ICONS.check} size={13} />}
          {gestures.label(g, record)}
        </button>
      ))}
    </>
  );
}
