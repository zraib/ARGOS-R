"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Switch } from "@/components/map/parts/Switch";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { closeShare, openShare, resumeShare, useShare, type ShareState } from "@/lib/tracking/share";

/** Pourquoi rien ne part, dans la langue de l'écran. */
export function useShareError(): (e: ShareState["error"]) => string | null {
  const t = useDict();
  return (e) => (e === null ? null : { unsupported: t.trk_share_unsupported, geo: t.trk_share_err_geo, send: t.trk_share_err_send, archived: t.trk_share_archived }[e]);
}

/** Partager ou arrêter, en un geste. Le refus se lit dans `useShare().error`. */
export function useShareToggle() {
  const d = useModules().suivi.share;
  const account = useArgos((s) => s.sessionUser?.matricule);
  const showToast = useArgos((s) => s.showToast);
  const { active } = useShare();
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (busy || !account) return;
    setBusy(true);
    if (active) showToast((await closeShare()) ? d.stopped : d.stop_failed);
    else await openShare(account);
    setBusy(false);
  };
  return { active, busy, toggle };
}

/** « Partager ma position », dans le menu du compte : pour tous, et d'abord pour qui est sur le terrain (ADR 0067). */
export function ShareMenuItem({ className }: { className: string }) {
  const d = useModules().suivi.share;
  const { time } = useFormat();
  const role = useArgos((s) => s.role);
  const share = useShare();
  const why = useShareError()(share.error);
  const { active, busy, toggle } = useShareToggle();
  return (
    <button role="menuitemcheckbox" aria-checked={active} disabled={busy} className={className} onClick={() => void toggle()}>
      <Icon path={UI_ICONS.tracker} size={15} className={`shrink-0 self-start ${active ? "text-emerald-700 dark:text-emerald-400" : "text-fg-3"}`} />
      <span className="min-w-0 flex-1 text-start">
        <span className="block">{d.start}</span>
        {why ? (
          <span role="alert" className="block text-[11px] font-medium text-red-700 dark:text-danger-400">{why}</span>
        ) : (
          <span className="block text-[11px] font-normal leading-snug text-fg-3">
            {active ? (share.lastAt ? tpl(d.sent, { time: time(share.lastAt) }) : d.waiting) : role === "resp_unit" ? d.hint_unit : d.hint}
          </span>
        )}
      </span>
      <Switch on={active} />
    </button>
  );
}

/** Le témoin sur l'avatar : tant que la position part, la personne le voit sans ouvrir le menu. */
export function ShareMark() {
  const d = useModules().suivi.share;
  const account = useArgos((s) => s.sessionUser?.matricule);
  const { active } = useShare();
  useEffect(() => {
    if (account) resumeShare(account);
  }, [account]);
  if (!active) return null;
  return (
    <span className="absolute -bottom-0.5 -end-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-surface" title={d.on}>
      <Icon path={UI_ICONS.tracker} size={10} strokeWidth={2.4} />
      <span className="sr-only">{d.on}</span>
    </span>
  );
}
