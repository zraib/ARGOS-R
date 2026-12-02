"use client";

import { useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { UI_ICONS } from "@/lib/icons";
import { stBadge } from "@/lib/helpers";
import type { Incident, IncidentStatus } from "@/lib/types";
import { apiOutcome, failureMessage } from "@/components/incidents/apiResult";

/**
 * Confirmation d'un changement de statut par mot de passe (step-up). Si le
 * serveur refuse le changement, la fenêtre reste ouverte et le refus est dit :
 * `onDone` n'est appelé que lorsque le statut a réellement changé.
 */
export function StatusConfirm({ inc, newSt, matricule, onClose, onDone }: { inc: Incident; newSt: IncidentStatus; matricule: string; onClose: () => void; onDone: (inc: Incident, newSt: IncidentStatus) => Promise<void> }) {
  const t = useDict();
  const op = useModules().operations;
  const showToast = useArgos((s) => s.showToast);
  const [pass, setPass] = useState("");
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const passId = useId();
  const from = stBadge(inc.st, t);
  const to = stBadge(newSt, t);

  const confirm = async () => {
    if (!pass || busy) return;
    setBusy(true);
    setErr(false);
    try {
      // Vérification du mot de passe : re-connexion (ne modifie pas la session).
      const res = await api.login({ matricule, password: pass });
      if (res.error || !res.data) { setErr(true); return; }
      const outcome = await apiOutcome(api.updateIncident(inc.id, { st: newSt }));
      if (outcome !== "ok") {
        showToast(failureMessage(op.failure, outcome, op.register.status_action));
        return;
      }
      await onDone(inc, newSt);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={t.st_change_title} onClose={onClose} size="sm">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void confirm();
        }}
      >
        <p className="flex flex-wrap items-center gap-2 text-sm text-fg-2">
          <span className="font-mono text-xs">{inc.id}</span>
          <Badge type={from.type} label={from.label} />
          <Icon path={UI_ICONS.chevronRight} size={14} className="text-fg-3 rtl:rotate-180" />
          <Badge type={to.type} label={to.label} />
        </p>
        <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-xs text-fg-2">
          <Icon path={UI_ICONS.shield} size={14} className="mt-px shrink-0 text-fg-3" />
          {t.st_change_hint}
        </p>
        <div>
          <label htmlFor={passId} className="mb-1 block text-xs font-semibold text-fg-2">{t.st_change_pass}</label>
          <input
            id={passId}
            type="password"
            autoComplete="current-password"
            className="input-champ text-base md:text-sm"
            value={pass}
            autoFocus
            aria-invalid={err}
            aria-describedby={err ? `${passId}-err` : undefined}
            onChange={(e) => { setPass(e.target.value); setErr(false); }}
          />
          {err && <p id={`${passId}-err`} role="alert" className="mt-1 text-xs font-semibold text-red-700 dark:text-danger-400">{t.lg_badpass}</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose}>{t.cancel}</button>
          <button type="submit" className="btn-primaire cible-tactile text-sm" disabled={!pass || busy} aria-busy={busy}>{busy ? "…" : t.confirm}</button>
        </div>
      </form>
    </Modal>
  );
}
