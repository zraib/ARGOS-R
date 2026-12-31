"use client";

import { ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Tracker } from "@/lib/tracking/tracker";
import { useState } from "react";

/**
 * La suppression ne se rattrape pas : elle se confirme, le traceur nommé dans
 * le titre et la conséquence écrite. Un refus du serveur est dit et laisse la
 * fenêtre ouverte — le traceur est toujours au registre.
 */
export function DeleteTrackerModal({ tracker, onClose, onDone }: { tracker: Tracker; onClose: () => void; onDone: () => Promise<void> }) {
  const t = useDict();
  const m = useModules();
  const c = m.capacite.trackers;
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supprimer = async () => {
    setBusy(true);
    setError(null);
    const res = await api.deleteTracker(tracker.id).catch(() => ({ error: true }));
    if (res.error) {
      setError(c.delete_failed);
      setBusy(false);
      return;
    }
    showToast(c.deleted);
    await onDone();
  };

  return (
    <ComposerModal
      danger
      size="lg"
      title={tpl(c.delete_title, { nom: tracker.label })}
      eyebrow={m.fenetres.eb.tracker}
      onClose={onClose}
      onSubmit={() => void supprimer()}
      submitLabel={busy ? c.deleting : t.act_delete}
      submitIcon={UI_ICONS.trash}
      busy={busy}
      error={error}
      preview={<ComposerSummary code={tracker.source === "app" ? tracker.account : tracker.imei} title={tracker.label} />}
    >
      <ComposerStep index={1} last title={t.act_delete} done>
        <p className="text-[13px] leading-relaxed text-fg-2">{c.delete_text}</p>
      </ComposerStep>
    </ComposerModal>
  );
}
